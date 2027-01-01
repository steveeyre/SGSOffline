/**
 * 技能实现：费诗（攒和 / 按祚）。
 *
 * buildMatch 的第一个参数落在 3–5 号位；本片把费诗放在 3 号位。
 *
 * 攒和已迁到「需要使用基本牌」的用牌/响应链：出牌阶段使用基本牌时被用牌拦截接管，
 * 链式整手交换走完三次后才视为使用该基本牌。
 *
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-feishi.ts
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, EquipmentCardName, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { card, check, buildMatch as build, finishChecks, findPending } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { notifyHpChanged } from '../../src/engine/game-actions/base'
import { runCardLostHooks } from '../../src/engine/game-actions/card-loss-hooks'
import { ANZUO, ZANHE } from '../../src/engine/game-actions/feishi-skills'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'

const dodge = (id: string, suit: CardSuit = CardSuit.CLUB, value = 2) =>
    card(id, BasicCardName.DODGE, suit, value)
const slash = (id: string, suit: CardSuit = CardSuit.SPADE, value = 7) =>
    card(id, BasicCardName.ATTACK, suit, value)

console.log('[费诗]')

// ── ①：定义与池成员 ────────────────────────────────────────
{
    const def = getGeneralById('feishi')
    check('费诗：3 血、蜀势力、男性', def?.maxHp === 3 && def?.kingdom === 'shu' && def?.gender === 'male',
        `${def?.maxHp}/${def?.kingdom}/${def?.gender}`)
    check('费诗：技能为攒和 / 按祚',
        !!def?.skills.some(s => s.id === 'feishi_zanhe') && !!def?.skills.some(s => s.id === 'feishi_anzuo'),
        def?.skills.map(s => s.id))
    check('费诗在乱斗池', BRAWL_POOL_IDS.includes('feishi'))
}

// ── ②：攒和三次交换 → 视为使用基本牌，手牌没减少则本轮失效 ─────
{
    const s = build(['feishi', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4101)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.turnSerial = 3
    const fs = s.generals[3]
    fs.hp = 3
    fs.hand = [slash('fs-slash'), dodge('fs2')]
    fs.equip.weapon = card('fs-bow', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    const a = s.generals[0]
    const b = s.generals[1]
    const c = s.generals[2]
    a.hand = [dodge('a1'), dodge('a2'), dodge('a3')]                       // 差值 1
    b.hand = [dodge('b1'), dodge('b2'), dodge('b3'), dodge('b4'), dodge('b5')] // 差值 2（换完 3 → 5）
    c.hand = Array.from({ length: 8 }, (_, i) => dodge(`c${i}`))           // 差值 3（换完 5 → 8）
    // 出牌阶段点出一张【杀】，攒和在「需要使用基本牌」的用牌链上拦截
    const use = handleUseCard(s, fs.playerId, { cardId: 'fs-slash', targetIndices: [0] })
    check('攒和：使用基本牌时被拦截进入链式交换',
        !use && findPending(s, `${ZANHE}_target`) !== undefined,
        use ?? findPending(s, `${ZANHE}_target`)?.type)
    handleRespond(s, fs.playerId, { targetIndices: [0] } as any)
    check('攒和：第一次交换后进入第二跳', findPending(s, `${ZANHE}_target`) !== undefined, fs.hand.length)
    handleRespond(s, fs.playerId, { targetIndices: [1] } as any)
    check('攒和：第二次交换后进入第三跳', findPending(s, `${ZANHE}_target`) !== undefined, fs.hand.length)
    handleRespond(s, fs.playerId, { targetIndices: [2] } as any)
    check('攒和：三次交换都生效（手牌数为交换后的 8 张）', fs.hand.length === 8, fs.hand.length)
    check('攒和：交换过的三人都拿到了费诗原来的牌',
        a.hand.length === 2 && b.hand.length === 3 && c.hand.length === 5,
        `${a.hand.length}/${b.hand.length}/${c.hand.length}`)
    check('攒和：链式状态已清空', fs.feishiZanheStage === undefined && fs.feishiZanheSwaps === undefined,
        `${fs.feishiZanheStage}/${fs.feishiZanheSwaps}`)
    check('攒和：手牌没有减少 → 本轮失效', fs.feishiZanheRound !== undefined, fs.feishiZanheRound)
    check('攒和：三次凑满后视为使用【杀】，目标进入响应',
        s.pendingResponseQueue.some((p) => p.targetGeneralIndex === 0),
        s.pendingResponseQueue.map((p) => p.targetGeneralIndex).join(','))
}

// ── ③：攒和不足三次 → 只交换，不视为使用 ─────────────────────
{
    const s = build(['feishi', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4102)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const fs = s.generals[3]
    fs.hand = [slash('g-slash'), dodge('g2')]
    s.generals[0].hand = [dodge('h1'), dodge('h2'), dodge('h3')]
    for (const i of [1, 2, 4, 5]) {
        s.generals[i].hand = Array.from({ length: 4 }, (_, k) => dodge(`z${i}-${k}`))  // 差值 2 不存在
    }
    const use = handleUseCard(s, fs.playerId, { cardId: 'g-slash', targetIndices: [0] })
    check('攒和：不足三次时先进入第一跳', !use && findPending(s, `${ZANHE}_target`) !== undefined, use)
    handleRespond(s, fs.playerId, { targetIndices: [0] } as any)
    check('攒和：只交换一次就结束', fs.hand.length === 3 && s.generals[0].hand.length === 2,
        `${fs.hand.length}/${s.generals[0].hand.length}`)
    check('攒和：未凑满三次，原基本牌不视为使用（无目标响应询问）',
        s.pendingResponseQueue.filter((p) => p.targetGeneralIndex === 0).length === 0,
        s.pendingResponseQueue.map((p) => p.targetGeneralIndex).join(','))
    check('攒和：链式状态已清空', fs.feishiZanheStage === undefined && fs.feishiZanheSwaps === undefined,
        `${fs.feishiZanheStage}/${fs.feishiZanheSwaps}`)
}

// ── ③b：响应链（被求【闪】）：攒和满三次后视为打出【闪】 ──
{
    const s = build(['feishi', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4105)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    s.turnSerial = 5
    const fs = s.generals[3]
    fs.hp = 3
    fs.hand = [slash('r-slash'), dodge('r2')]
    const a = s.generals[0]
    const b = s.generals[1]
    const c = s.generals[2]
    a.hand = [dodge('ra1'), dodge('ra2'), dodge('ra3')]
    b.hand = [dodge('rb1'), dodge('rb2'), dodge('rb3'), dodge('rb4'), dodge('rb5')]
    c.hand = Array.from({ length: 8 }, (_, i) => dodge(`rc${i}`))
    s.pendingResponseQueue.push({
        type: ResponseType.DODGE,
        targetGeneralIndex: 3,
        context: { attackerGeneralIndex: 0, attackCard: slash('r-atk'), requiredDodges: 1, dodgesReceived: 0 },
    } as any)
    const resp = handleRespond(s, fs.playerId, { action: 'zanhe' } as any)
    check('攒和：响应链进入链式交换', !resp && findPending(s, `${ZANHE}_target`) !== undefined,
        resp ?? s.pendingResponseQueue.map(p => `${p.type}/${p.context?.skillId}`).join(','))
    handleRespond(s, fs.playerId, { targetIndices: [0] } as any)
    handleRespond(s, fs.playerId, { targetIndices: [1] } as any)
    handleRespond(s, fs.playerId, { targetIndices: [2] } as any)
    check('攒和：响应链三次交换后手牌为交换后的 8 张', fs.hand.length === 8, fs.hand.length)
    check('攒和：视为打出【闪】后求闪询问已结算',
        !s.pendingResponseQueue.some((p) => p.targetGeneralIndex === 3),
        s.pendingResponseQueue.map((p) => p.type).join(','))
    check('攒和：响应链链式状态已清空', fs.feishiZanheStage === undefined && fs.feishiZanheSwaps === undefined,
        `${fs.feishiZanheStage}/${fs.feishiZanheSwaps}`)
}

// ── ④：按祚 → 加体力上限 + 两条后续 ─────────────────────────
{
    const s = build(['feishi', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4103)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const fs = s.generals[3]
    fs.hp = 3
    const target = s.generals[5]
    target.hp = 2
    target.maxHp = 3
    const use = handleUseSkill(s, fs.playerId, { skillId: ANZUO } as any)
    check('按祚：出牌阶段弹选人框', !use && s.pendingResponseQueue[0]?.type === ResponseType.SKILL_CHOOSE_TARGET,
        use)
    handleRespond(s, fs.playerId, { targetIndices: [5] } as any)
    check('按祚：目标加 1 点体力上限', target.maxHp === 4, target.maxHp)
    check('按祚：限定技记入已用', fs.usedLimitedSkills.includes(ANZUO), fs.usedLimitedSkills)
    // ① 失去所有手牌 → 回复 1 点体力
    target.hp = 2
    target.hand = []
    runCardLostHooks(s, target, [dodge('lost-1')])
    check('按祚：失去所有手牌后回复 1 点体力', target.hp === 3, target.hp)
    check('按祚：①只触发一次', target.feishiAnzuoDrained === true, target.feishiAnzuoDrained)
    // ② 回满体力 → 减 1 点上限
    const maxBefore = target.maxHp
    target.hp = target.maxHp
    notifyHpChanged(s, target, target.maxHp - 1)
    check('按祚：回满体力后减 1 点体力上限', target.maxHp === maxBefore - 1, `${maxBefore}→${target.maxHp}`)
}

// ── ⑤：按祚用过后不能再发 ─────────────────────────────────
{
    const s = build(['feishi', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4104)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const fs = s.generals[3]
    fs.usedLimitedSkills.push(ANZUO)
    const use = handleUseSkill(s, fs.playerId, { skillId: ANZUO } as any)
    check('按祚：限定技用过后再发动被拒', !!use, use)
}

finishChecks('费诗检查')
