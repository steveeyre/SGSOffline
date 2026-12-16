/**
 * 「否则」分支：文本里「若…则 A，否则 B」的技能，真正容易漏的是 B 这条路——
 * 条件不满足时什么都不做，或者做了错的事，对局里几乎看不出来。
 *
 * 已覆盖：
 *   - 精舟（蔡瑁）：受伤后对至多体力值名角色，已横置则重置，否则横置
 *   - 从谏（张绣）：交给的牌是装备牌则摸两张，否则摸一张
 *
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-otherwise.ts
 */
import { BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, Faction, GamePhase, ResponseType, TrickCardName } from 'sgsoffline-shared'
import { dealDamage, handleRespond, handleUseCard, handleUseSkill } from '../../src/engine/game-actions'
import { pendingCtx } from '../../src/engine/pending-context'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID, createLocalMatch, localDeployGenerals } from '../../src/engine/local-match'
import { getGeneralById } from '../../src/engine/generals'
import { generalHasSkill } from '../../src/engine/skill-state'
import { applySlashDodgedHooks } from '../../src/engine/rule-hooks'
import { handleEndTurn, beginActionPhase } from '../../src/engine/turn-manager'
import { triggerDamagePassiveSkills } from '../../src/engine/game-actions/damage-triggers'
import { maybeCongjian } from '../../src/engine/game-actions/skill-core'
import { pindianStart, resolvePindian } from '../../src/engine/game-actions/pindian'
import { resolveYonglueAttack } from '../../src/engine/game-actions/respond-tail'
import { resumeSheyanUse } from '../../src/engine/game-actions/card-play'
import { getAttackRange } from '../../src/engine/game-state'
import { runEndPhaseSkills } from '../../src/engine/turn-end-phase'
import { finishTurnTail } from '../../src/engine/turn-finish'
import { buildMatch as build, card, check, finishChecks, findPending, queue } from '../harness'
import { maybeMifangHuoeEnd } from '../../src/engine/game-actions/mifang-skills'
import { maybeKuangbiUse } from '../../src/engine/game-actions/wangyun-zu-skills'
import { runCardLostHooks } from '../../src/engine/game-actions/card-loss-hooks'

console.log('[精舟：已横置则重置，否则横置]')
{
    const s = build(['caimao', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 7701)
    s.pendingResponseQueue = []
    const cm = s.generals[3]
    cm.hp = 3
    const alreadyChained = s.generals[0]
    const fresh = s.generals[1]
    alreadyChained.chained = true
    fresh.chained = false
    dealDamage(s, s.generals[4], cm, 1)
    triggerDamagePassiveSkills(s, s.generals[4], cm)
    const ask = findPending(s, 'caimao_jingzhou')
    check('精舟：受伤后询问', !!ask, queue(s))
    handleRespond(s, cm.playerId, { action: 'confirm', targetIndices: [0, 1] } as any)
    check('精舟：已横置的角色被重置（不是再横置一次）',
        (alreadyChained as any).chained === false, alreadyChained.chained)
    check('精舟：未横置的角色被横置',
        (fresh as any).chained === true, fresh.chained)
}

console.log('[从谏：交给装备牌摸两张，否则摸一张]')
{
    const s = build(['zhangxiu', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 7702)
    s.pendingResponseQueue = []
    const zx = s.generals[3]
    const equipCard = card('cj-eq', EquipmentCardName.KYLIN_BOW, CardSuit.SPADE, 7,
        CardCategory.EQUIPMENT)
    zx.hand = [equipCard]
    s.deck = Array.from({ length: 8 }, (_, i) => card('cj-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const humanCount = s.generals.length
    maybeCongjian(s, s.generals[4], [zx, s.generals[4], s.generals[5]])
    const ask = findPending(s, 'zhangxiu_congjian')
    check('从谏：成为多目标锦囊目标后询问', !!ask && humanCount > 0, queue(s))
    if (ask) {
        handleRespond(s, zx.playerId, { action: 'confirm' } as any)
        const chooseTarget = findPending(s, 'zhangxiu_congjian')
        check('从谏：确认后先选交给谁', !!chooseTarget, queue(s))
        if (chooseTarget) handleRespond(s, zx.playerId, { targetIndex: 4 } as any)
        const pick = findPending(s, 'zhangxiu_congjian_give')
        const before = zx.hand.length
        if (pick) handleRespond(s, zx.playerId, { cardIds: ['cj-eq'] } as any)
        check('从谏：交出装备牌摸两张', zx.hand.length === before - 1 + 2,
            { before, after: zx.hand.length, category: equipCard.category,
              eqv: CardCategory.EQUIPMENT, queue: queue(s), log: (s as any).log?.slice(-4) })
    }
}

console.log('[从谏：交出非装备牌只摸一张]')
{
    const s = build(['zhangxiu', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 7703)
    s.pendingResponseQueue = []
    const zx = s.generals[3]
    zx.hand = [card('cj-basic', BasicCardName.DODGE, CardSuit.HEART, 6)]
    s.deck = Array.from({ length: 8 }, (_, i) => card('cj2-d' + i, BasicCardName.ATTACK, CardSuit.SPADE, (i % 9) + 1))
    maybeCongjian(s, s.generals[4], [zx, s.generals[4], s.generals[5]])
    const ask = findPending(s, 'zhangxiu_congjian')
    if (ask) {
        handleRespond(s, zx.playerId, { action: 'confirm' } as any)
        const chooseTarget = findPending(s, 'zhangxiu_congjian')
        if (chooseTarget) handleRespond(s, zx.playerId, { targetIndex: 4 } as any)
        const pick = findPending(s, 'zhangxiu_congjian_give')
        const before = zx.hand.length
        if (pick) handleRespond(s, zx.playerId, { cardIds: ['cj-basic'] } as any)
        check('从谏：交出非装备牌只摸一张', zx.hand.length === before - 1 + 1,
            { before, after: zx.hand.length, queue: queue(s) })
    }
}

console.log('[天义：拼点赢则杀加强，否则不能用杀]')
{
    const s = build(['taishici_jie', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 7704)
    s.pendingResponseQueue = []
    const ty = s.generals[3]
    const foe = s.generals[0]
    ty.hand = [card('ty-a', BasicCardName.ATTACK, CardSuit.SPADE, 10)]
    foe.hand = [card('ty-b', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    pindianStart(s, ty, foe, 'taishici_tianyi', '天义')
    check('天义：发动后建立拼点', s.pindian?.skillId === 'taishici_tianyi', s.pindian)
    resolvePindian(s, ty.hand[0] ?? card('ty-x', BasicCardName.ATTACK, CardSuit.SPADE, 10),
        foe.hand[0] ?? card('ty-y', BasicCardName.ATTACK, CardSuit.SPADE, 5))
    check('天义：赢 ⇒ 杀次数上限+1', (ty as any).extraSlashCount === 1, (ty as any).extraSlashCount)
    check('天义：赢 ⇒ 杀目标数上限+1 且无距离限制',
        (ty as any).extraSlashTargets === 1 && (ty as any).slashNoRangeTurn === true,
        { extraSlashTargets: (ty as any).extraSlashTargets, slashNoRangeTurn: (ty as any).slashNoRangeTurn })
    check('天义：赢 ⇒ 不被封杀', !(ty as any).cannotSlashTurn, (ty as any).cannotSlashTurn)
}

{
    const s = build(['taishici_jie', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 7705)
    s.pendingResponseQueue = []
    const ty = s.generals[3]
    const foe = s.generals[0]
    ty.hand = [card('ty2-a', BasicCardName.ATTACK, CardSuit.SPADE, 4)]
    foe.hand = [card('ty2-b', BasicCardName.ATTACK, CardSuit.SPADE, 12)]
    pindianStart(s, ty, foe, 'taishici_tianyi', '天义')
    resolvePindian(s, ty.hand[0] ?? card('ty2-x', BasicCardName.ATTACK, CardSuit.SPADE, 4),
        foe.hand[0] ?? card('ty2-y', BasicCardName.ATTACK, CardSuit.SPADE, 12))
    check('天义：没赢 ⇒ 本回合不能用杀', (ty as any).cannotSlashTurn === true, (ty as any).cannotSlashTurn)
    check('天义：没赢 ⇒ 不白送杀次数/目标数/距离',
        !(ty as any).extraSlashCount && !(ty as any).extraSlashTargets && !(ty as any).slashNoRangeTurn,
        { extraSlashCount: (ty as any).extraSlashCount,
          extraSlashTargets: (ty as any).extraSlashTargets,
          slashNoRangeTurn: (ty as any).slashNoRangeTurn })
}

console.log('[勇略：目标在攻击范围内摸一张，否则视为对其使用杀]')
{
    const s = build(['hanhaoshihuan', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 7706)
    s.pendingResponseQueue = []
    const owner = s.generals[3]
    const near = s.generals[4]
    near.judgeZone = [card('yl-j1', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 3, CardCategory.TRICK)]
    s.deck = Array.from({ length: 8 }, (_, i) => card('yl-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const before = owner.hand.length
    resolveYonglueAttack(s, 3, 4)
    check('勇略：目标在攻击范围内 ⇒ 摸一张牌', owner.hand.length === before + 1, { before, after: owner.hand.length })
    check('勇略：判定区的牌被弃置', near.judgeZone.length === 0, near.judgeZone.length)
    check('勇略：范围内不额外产生【杀】',
        !s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE && p.targetGeneralIndex === 4),
        queue(s))
}

{
    const s = build(['hanhaoshihuan', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 7707)
    s.pendingResponseQueue = []
    const owner = s.generals[3]
    const far = s.generals[0]
    far.judgeZone = [card('yl-j2', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK)]
    const before = owner.hand.length
    resolveYonglueAttack(s, 3, 0)
    check('勇略：目标不在攻击范围内 ⇒ 不摸牌', owner.hand.length === before, { before, after: owner.hand.length })
    check('勇略：判定区的牌照样被弃置', far.judgeZone.length === 0, far.judgeZone.length)
    check('勇略：不在范围内 ⇒ 视为对其使用【杀】',
        s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE && p.targetGeneralIndex === 0),
        queue(s))
}

console.log('[舍宴：选中的已是目标则无效，不是目标则成为目标]')
{
    const s = build(['dongyun', 'sunquan', 'huatuo'], ['guojia', 'caocao', 'zhenji'], 7708)
    s.pendingResponseQueue = []
    const caster = s.generals[0]
    const chosen = s.generals[4]
    caster.hand = [card('sy-c1', TrickCardName.DISMANTLE, CardSuit.SPADE, 5, CardCategory.TRICK)]
    chosen.hand = [card('sy-h1', BasicCardName.DODGE, CardSuit.HEART, 4)]
    resumeSheyanUse(s, {
        skillId: 'dongyun_sheyan', dongyun_sheyan_ownerIndex: 3, dongyun_sheyan_casterIndex: 0,
        dongyun_sheyan_cardId: 'sy-c1', dongyun_sheyan_baseTargets: [3, 4],
        dongyun_sheyan_extra: {},
    } as any, 4)
    check('舍宴：选中的已是目标 ⇒ 此牌对其无效（打 sheyanTrick 标记）',
        (chosen as any).sheyanTrick?.name === TrickCardName.DISMANTLE, (chosen as any).sheyanTrick)
}

{
    const s = build(['dongyun', 'sunquan', 'huatuo'], ['guojia', 'caocao', 'zhenji'], 7709)
    s.pendingResponseQueue = []
    const caster = s.generals[0]
    const chosen = s.generals[4]
    caster.hand = [card('sy-c2', TrickCardName.DISMANTLE, CardSuit.SPADE, 7, CardCategory.TRICK)]
    chosen.hand = [card('sy-h2', BasicCardName.DODGE, CardSuit.HEART, 6)]
    resumeSheyanUse(s, {
        skillId: 'dongyun_sheyan', dongyun_sheyan_ownerIndex: 3, dongyun_sheyan_casterIndex: 0,
        dongyun_sheyan_cardId: 'sy-c2', dongyun_sheyan_baseTargets: [3],
        dongyun_sheyan_extra: {},
    } as any, 4)
    const extra = s.pendingResponseQueue.find(p =>
        (p.context as any)?.skillId === 'dongyun_sheyan_extra')
    check('舍宴：选中的不是目标 ⇒ 其成为此牌的额外目标',
        !!extra && extra.targetGeneralIndex === 4, queue(s))
    check('舍宴：成为额外目标时不再打无效标记', !(chosen as any).sheyanTrick, (chosen as any).sheyanTrick)
}

console.log('[惴恐：赢则对方只能指定自己，没赢则拿牌并视为对其使用杀]')
{
    const s = build(['fuhuanghou_jie', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 7710)
    s.pendingResponseQueue = []
    const fh = s.generals[3]
    const foe = s.generals[0]
    fh.hand = [card('zk-a', BasicCardName.ATTACK, CardSuit.SPADE, 11)]
    foe.hand = [card('zk-b', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
    pindianStart(s, fh, foe, 'fuhuanghou_zhuikong', '惴恐')
    resolvePindian(s, fh.hand[0] ?? card('zk-x', BasicCardName.ATTACK, CardSuit.SPADE, 11),
        foe.hand[0] ?? card('zk-y', BasicCardName.ATTACK, CardSuit.SPADE, 6))
    check('惴恐：赢 ⇒ 对方本回合使用牌只能指定自己',
        (foe as any).useOnlySelfTurn === s.turnSerial,
        { useOnlySelfTurn: (foe as any).useOnlySelfTurn, turnSerial: s.turnSerial })
    check('惴恐：赢 ⇒ 不额外产生【杀】',
        !s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE), queue(s))
}

{
    const s = build(['fuhuanghou_jie', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 7711)
    s.pendingResponseQueue = []
    const fh = s.generals[3]
    const foe = s.generals[0]
    fh.hand = [card('zk2-a', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    foe.hand = [card('zk2-b', BasicCardName.ATTACK, CardSuit.SPADE, 13)]
    pindianStart(s, fh, foe, 'fuhuanghou_zhuikong', '惴恐')
    const foeCard = foe.hand[0] ?? card('zk2-y', BasicCardName.ATTACK, CardSuit.SPADE, 13)
    resolvePindian(s, fh.hand[0] ?? card('zk2-x', BasicCardName.ATTACK, CardSuit.SPADE, 3), foeCard)
    check('惴恐：没赢 ⇒ 获得对方拼点的牌',
        fh.hand.some(c => c.id === 'zk2-b'), fh.hand.map(c => c.id))
    check('惴恐：没赢 ⇒ 对方视为对伏皇后使用【杀】',
        s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE && p.targetGeneralIndex === 3),
        queue(s))
    check('惴恐：没赢 ⇒ 不写「只能指定自己」',
        (foe as any).useOnlySelfTurn === undefined, (foe as any).useOnlySelfTurn)
}

console.log('[驱虎：赢则令对手打一名角色，没赢则对手打荀彧]')
{
    const s = build(['xunyu', 'zhenji', 'huatuo'], ['sunquan', 'caocao', 'guojia'], 7712)
    s.pendingResponseQueue = []
    const xy = s.generals[3]
    const foe = s.generals[0]
    xy.hand = [card('qh-a', BasicCardName.ATTACK, CardSuit.SPADE, 12)]
    foe.hand = [card('qh-b', BasicCardName.ATTACK, CardSuit.SPADE, 4)]
    pindianStart(s, xy, foe, 'xunyu_quhu_skill', '驱虎')
    resolvePindian(s, xy.hand[0] ?? card('qh-x', BasicCardName.ATTACK, CardSuit.SPADE, 12),
        foe.hand[0] ?? card('qh-y', BasicCardName.ATTACK, CardSuit.SPADE, 4))
    const ask = findPending(s, 'xunyu_quhu_damage')
    check('驱虎：赢 ⇒ 由对手的攻击范围里选一名角色承受伤害', !!ask, queue(s))
    const cands = ((ask?.context as any)?.candidateIndices as number[]) ?? []
    check('驱虎：候选里没有对手自己', !cands.includes(0), cands)
    check('驱虎：候选都在对手攻击范围内', cands.length > 0 && cands.every(i =>
        getAttackRange(foe, s.generals[i], s.generals).inRange), cands)
}

{
    const s = build(['xunyu', 'zhenji', 'huatuo'], ['sunquan', 'caocao', 'guojia'], 7713)
    s.pendingResponseQueue = []
    const xy = s.generals[3]
    const foe = s.generals[0]
    const hpBefore = xy.hp
    xy.hand = [card('qh2-a', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    foe.hand = [card('qh2-b', BasicCardName.ATTACK, CardSuit.SPADE, 11)]
    pindianStart(s, xy, foe, 'xunyu_quhu_skill', '驱虎')
    resolvePindian(s, xy.hand[0] ?? card('qh2-x', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        foe.hand[0] ?? card('qh2-y', BasicCardName.ATTACK, CardSuit.SPADE, 11))
    check('驱虎：没赢 ⇒ 对手对荀彧造成 1 点伤害', xy.hp === hpBefore - 1,
        { before: hpBefore, after: xy.hp })
    check('驱虎：没赢 ⇒ 不给荀彧选目标的机会',
        !findPending(s, 'xunyu_quhu_damage'), queue(s))
}

console.log('[兴学：X 取体力上限，除非有未修改的宴诛]')
{
    const s = build(['sunxiu_jie', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 7714)
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 6 }, (_, i) => card('xx-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const sx = s.generals[3]
    sx.hp = 2
    sx.yanzhuModified = true
    runEndPhaseSkills(s, sx)
    const ask = findPending(s, 'sunxiu_xingxue') as any
    check('兴学：宴诛已修改 ⇒ X 取体力上限（3），不是当前体力（2）',
        ask?.context?.maxPicks === sx.maxHp && ask.context.maxPicks !== sx.hp,
        { maxPicks: ask?.context?.maxPicks, hp: sx.hp, maxHp: sx.maxHp })
}

{
    const s = build(['sunxiu_jie', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 7715)
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 6 }, (_, i) => card('xx2-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const sx = s.generals[3]
    sx.hp = 2
    sx.acquiredSkills.push('sunxiu_yanzhu')
    runEndPhaseSkills(s, sx)
    const ask = findPending(s, 'sunxiu_xingxue') as any
    check('兴学：有未修改的宴诛 ⇒ X 取当前体力（2）',
        ask?.context?.maxPicks === sx.hp, { maxPicks: ask?.context?.maxPicks, hp: sx.hp })
}

console.log('[袭爵：回合结束按本回合伤害给爵]')
{
    const s = build(['zhanghuyuechen', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 7717)
    s.pendingResponseQueue = []
    const zh = s.generals[3]
    s.activeGeneralIndex = 3
    ;(zh as any).jueMarks = 4
    ;(zh as any).damageDealtThisTurn = 3
    finishTurnTail(s)
    check('袭爵：回合结束按本回合造成的伤害数给「爵」（4+3）',
        (zh as any).jueMarks === 7, (zh as any).jueMarks)
}

{
    const s = build(['zhanghuyuechen', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 7718)
    s.pendingResponseQueue = []
    const zh = s.generals[3]
    s.activeGeneralIndex = 3
    ;(zh as any).jueMarks = 4
    ;(zh as any).damageDealtThisTurn = 0
    finishTurnTail(s)
    check('袭爵：本回合没造成伤害 ⇒ 不给「爵」（不是硬给 4 个）',
        (zh as any).jueMarks === 4, (zh as any).jueMarks)
}

{
    // 文本①：游戏开始时获得 X 个“爵”，否则（不是回合结束时）X=4
    const s = createLocalMatch(Faction.WARM, 7719)
    s.pickState!.warmPicked = ['zhanghuyuechen', 'sunquan', 'zhenji'].map((id) => getGeneralById(id)!)
    s.pickState!.coolPicked = ['huatuo', 'caocao', 'guojia'].map((id) => getGeneralById(id)!)
    s.phase = GamePhase.DEPLOY
    s.deployState = { warmDeployed: false, coolDeployed: false }
    localDeployGenerals(s, Faction.WARM, 'zhanghuyuechen', 'sunquan', 'zhenji')
    localDeployGenerals(s, Faction.COOL, 'huatuo', 'caocao', 'guojia')
    const zh = s.generals.find((g) => g.generalId === 'zhanghuyuechen')
    check('袭爵：游戏开始时（否则分支）获得 4 个「爵」',
        !!zh && (zh as any).jueMarks === 4, zh ? (zh as any).jueMarks : 'missing')
}

console.log('[不屈：点数与已有“创”重复时“创”进弃牌堆]')
{
    const s = build(['zhoutai', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 7720)
    s.pendingResponseQueue = []
    const zt = s.generals[3]
    zt.hp = 1
    zt.generalPile = [card('bq-old', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.deck = [card('bq-dup', BasicCardName.DODGE, CardSuit.HEART, 7)]
    dealDamage(s, s.generals[0], zt, 2)
    check('不屈：点数重复 ⇒ 新「创」进弃牌堆，武将牌上不增加',
        s.discard.some(c => c.id === 'bq-dup') && (zt.generalPile?.length ?? 0) === 1,
        { discard: s.discard.map(c => c.id), pile: zt.generalPile?.length })
    check('不屈：点数重复 ⇒ 不回体力到 1', zt.hp <= 0, zt.hp)
}

console.log('[送丧：未受伤时改为加体力上限]')
{
    const s = build(['pangtong_sp', 'sunquan', 'huatuo'], ['guojia', 'zhenji', 'xiahoudun'], 7721)
    s.pendingResponseQueue = []
    const pt = s.generals[3]
    pt.hp = pt.maxHp
    const maxBefore = pt.maxHp
    const hpBefore = pt.hp
    const victim = s.generals[0]
    victim.hp = 1
    dealDamage(s, s.generals[1], victim, 1)
    for (let i = 0; i < 12 && s.pendingResponseQueue.length > 0; i++) {
        const head = s.pendingResponseQueue[0]
        if (pendingCtx(head).skillId === 'pangtong_sp_songsang') break
        handleRespond(s, head.targetGeneralIndex >= 3 ? HUMAN_PLAYER_ID : AI_PLAYER_ID,
            { action: 'decline' } as any)
    }
    const ask = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'pangtong_sp_songsang')
    check('送丧：未受伤时同样询问', !!ask, queue(s))
    if (ask) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('送丧：未受伤 ⇒ 加 1 点体力上限（不是回血）',
            pt.maxHp === maxBefore + 1 && pt.hp === hpBefore,
            { hp: pt.hp, maxHp: pt.maxHp })
        check('送丧：加体力上限这支也授予展骥',
            generalHasSkill(pt, 'pangtong_sp_zhanji'), pt.acquiredSkills)
    }
}

console.log('[挑衅：目标不出【杀】改为弃其一张牌]')
{
    const s = build(['jiangwei', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 7722)
    s.pendingResponseQueue = []
    s.activeGeneralIndex = 3
    s.turnPhase = 'action' as any
    const victim = s.generals[2]
    const txHp = victim.hp
    victim.hand = [
        card('tx-a', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('tx-b', BasicCardName.ATTACK, CardSuit.SPADE, 6),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'jiangwei_tiaoxin', targetIndices: [2] } as any)
    const prompt = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_TIAOXIN_RESPONSE)
    check('挑衅：先给目标出【杀】的机会', !!prompt, queue(s))
    if (prompt) {
        handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
        const pick = s.pendingResponseQueue.find(p => p.type === ResponseType.TRICK_TARGET_CARD_PICK
            && pendingCtx(p).targetIndex === 2)
        check('挑衅：不出【杀】⇒ 姜维获得弃其一张牌的机会', !!pick, queue(s))
        if (pick) {
            handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand', cardId: 'tx-a' } as any)
            check('挑衅：弃牌落到目标身上（2 张变 1 张）',
                victim.hand.length === 1 && !victim.hand.some(c => c.id === 'tx-a'),
                victim.hand.map(c => c.id))
            check('挑衅：它自己不掉血', victim.hp === txHp, victim.hp)
        }
    }
}

console.log('[鞬出：弃到基本牌改为目标获得此【杀】]')
// 标签必须是字面量：条款表检查是静态扫 `check('...')`，模板拼接会扫不到。
function jianchuBasicCase(gid: string, seed: number) {
    const s = build([gid, 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], seed)
    s.pendingResponseQueue = []
    const pd = s.generals[3]
    const victim = s.generals[2]
    const slashId = 'jc-slash-' + gid
    pd.hand = [card(slashId, BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    victim.hand = [card('jc-basic-' + gid, BasicCardName.PEACH, CardSuit.HEART, 3)]
    victim.hp = 4
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: slashId, targetIndices: [2] } as any)
    const ask = findPending(s, 'pangde_jianchu')
    if (!ask) return { reached: false, got: false, detail: '没询问：' + queue(s) }
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
    const pick = s.pendingResponseQueue.find(p => p.type === ResponseType.TRICK_TARGET_CARD_PICK
        && pendingCtx(p).label === '鞬出')
    if (!pick) return { reached: false, got: false, detail: '没进入弃牌选择：' + queue(s) }
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand', cardId: 'jc-basic-' + gid } as any)
    return {
        reached: true,
        got: victim.hand.some(c => c.id === slashId),
        detail: victim.hand.map(c => c.id),
    }
}
{
    const r = jianchuBasicCase('pangde', 7723)
    check('鞬出（庞德）：弃到基本牌 ⇒ 目标真的拿到这张【杀】（不是进弃牌堆）',
        r.reached && r.got, r.detail)
}
{
    const r = jianchuBasicCase('pangde_jie', 7724)
    check('鞬出（界庞德）：弃到基本牌 ⇒ 目标真的拿到这张【杀】（不是进弃牌堆）',
        r.reached && r.got, r.detail)
}

console.log('[抚蛮：伤害摸2 / 被闪摸1 / 放弃不摸]')
{
    const s = build(['caocao', 'guojia', 'zhenji'], ['mazhong', 'huatuo', 'sunquan'], 7730)
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('fm-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const mz = s.generals[3]
    const attacker = s.generals[0]
    const target = s.generals[1]

    let before = mz.hand.length
    attacker.fumanDamageOwner = 3
    dealDamage(s, attacker, target, 1, undefined, { fromSlash: true } as any)
    check('抚蛮：此【杀】造成过伤害 ⇒ 马忠摸 2 张',
        mz.hand.length === before + 2 && attacker.fumanDamageOwner === undefined,
        { hand: before + '->' + mz.hand.length, mark: attacker.fumanDamageOwner })

    before = mz.hand.length
    attacker.fumanDamageOwner = 3
    applySlashDodgedHooks(s, attacker, target)
    check('抚蛮：此【杀】被【闪】抵消（没造成伤害）⇒ 马忠摸 1 张',
        mz.hand.length === before + 1 && attacker.fumanDamageOwner === undefined,
        { hand: before + '->' + mz.hand.length, mark: attacker.fumanDamageOwner })

    before = mz.hand.length
    const held = card('fm-held', BasicCardName.ATTACK, CardSuit.SPADE, 5)
    attacker.hand = [held]
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: 0,
        context: {
            skillId: 'mazhong_fuman_use',
            skillName: '抚蛮',
            candidateIndices: [1, 2],
            mazhong_fuman_cardId: held.id,
            mazhong_fuman_ownerIndex: 3,
        },
    }]
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    check('抚蛮：放弃使用【杀】不给马忠摸牌（收益只挂在「结算结束后」）',
        mz.hand.length === before, before + '->' + mz.hand.length)
}

console.log('[直言：非装备牌且体力不等 ⇒ 目标失1点血]')
{
    const s = build(['yufan_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 7731)
    s.pendingResponseQueue = []
    s.activeGeneralIndex = 3
    const yf = s.generals[3]
    const chosen = s.generals[0]
    yf.hp = yf.maxHp
    chosen.hp = 2
    s.deck = [card('zy2-d', BasicCardName.PEACH, CardSuit.HEART, 3),
        ...Array.from({ length: 8 }, (_, i) => card('zy2-e' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))]
    handleEndTurn(s, HUMAN_PLAYER_ID)
    const ask = findPending(s, 'yufan_jie_zhiyan')
    check('直言：界虞翻的结束阶段应先询问', !!ask, queue(s))
    if (ask) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        check('直言：非装备牌且体力值不等于虞翻 ⇒ 目标失去 1 点体力',
            chosen.hp === 1, { hp: chosen.hp, yufanHp: yf.hp })
    }
}

console.log('[逐日：没赢则二选一]')
{
    const s = build(['jiangwei_mou', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 7733)
    s.pendingResponseQueue = []
    const jw = s.generals[3]
    const foe = s.generals[0]
    jw.hand = [card('zr-a', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    foe.hand = [card('zr-b', BasicCardName.ATTACK, CardSuit.SPADE, 11)]
    const mine = jw.hand[0]
    const theirs = foe.hand[0]
    pindianStart(s, jw, foe, 'jiangwei_mou_zhuri', '逐日')
    resolvePindian(s, mine, theirs)
    const loseAsk = findPending(s, 'jiangwei_mou_zhuri_lose')
    check('逐日：没赢 ⇒ 弹出「失去1点体力 / 失去此技能」二选一', !!loseAsk, queue(s))
    check('逐日：没赢不给「使用拼点牌」的机会',
        !findPending(s, 'jiangwei_mou_zhuri_use'), queue(s))
    if (loseAsk) {
        s.pendingResponseQueue = [loseAsk]
        const hpBefore = jw.hp
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'loseHp' } as any)
        check('逐日：选「失去1点体力」⇒ 掉 1 点且技能保留',
            jw.hp === hpBefore - 1 && generalHasSkill(jw, 'jiangwei_mou_zhuri'),
            { hp: jw.hp, has: generalHasSkill(jw, 'jiangwei_mou_zhuri') })
    }
}

console.log('[探锋：未造成伤害则目标可反杀]')
{
    const s = build(['lujing_zu', 'caocao', 'huatuo'], ['sunquan', 'guojia', 'zhenji'], 7734)
    s.turnSerial = 780
    s.actionPhaseSerial = 0
    s.turnPhase = 'action' as any
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    s.generals[2].hand = [card('tf-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'lujing_zu_tanfeng' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 2 } as any)
    const dodge = s.pendingResponseQueue.find(p => p.type === ResponseType.DODGE)
    check('探锋：视为使用的【杀】先让目标出【闪】', !!dodge, queue(s))
    if (dodge) {
        handleRespond(s, AI_PLAYER_ID, { cardId: 'tf-dodge' } as any)
        check('探锋：此【杀】未造成伤害 ⇒ 目标可视为对探锋者使用一张【杀】',
            !!findPending(s, 'lujing_zu_tanfeng_miss'), queue(s))
    }
}

console.log('[调度：接受者不使用则其摸一张]')
{
    const s = build(['lvfan', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 7735)
    const lf = s.generals[3]
    s.turnSerial = 501
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 6 }, (_, i) => card('dd5-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    lf.hand = []
    lf.equip.weapon = card('dd5-w', EquipmentCardName.KYLIN_BOW, CardSuit.HEART, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    s.generals[4].equip.armor = card('dd5-a', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    beginActionPhase(s, lf)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['dd5-a'] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 5 } as any)
    const useAsk = findPending(s, 'lvfan_diaodu_use')
    const receiverBefore = s.generals[5].hand.length
    const lfBefore = lf.hand.length
    check('调度：先把牌交到接受者手上再问是否使用', !!useAsk, queue(s))
    if (useAsk) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
        check('调度：接受者不使用此牌 ⇒ 其自己摸一张，吕范不摸',
            s.generals[5].hand.length === receiverBefore + 1 && lf.hand.length === lfBefore,
            { receiver: receiverBefore + '->' + s.generals[5].hand.length, lvfan: lfBefore + '->' + lf.hand.length })
    }
}

console.log('[谏立：不接受就不使用 ⇒ 其对你造成1点伤害]')
{
    const s = build(['huanjie', 'caocao', 'huatuo'], [], 7741)
    const hj = s.generals[0]
    s.turnSerial = 610
    s.activeGeneralIndex = 0
    s.turnPhase = 'action' as any
    s.pendingResponseQueue = []
    hj.hand = [card('jl-a', BasicCardName.DODGE, CardSuit.HEART, 4)]
    s.generals[1].hand = []
    const hpBefore = hj.hp
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'huanjie_jianli', targetIndices: [1], cardIds: ['jl-a'] } as any)
    const ask = findPending(s, 'huanjie_jianli_use')
    check('谏立：先问接受者是否使用一张手牌', !!ask, queue(s))
    if (ask) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'give_up' } as any)
        check('谏立：接受者不使用且未造成伤害 ⇒ 其对你造成1点伤害',
            hj.hp === hpBefore - 1, { hp: hpBefore + '->' + hj.hp })
    }
}

console.log('[火厄：没有同花色可弃 ⇒ 当前目标观看你的手牌]')
{
    const s = build(['mifang', 'caocao', 'huatuo'], [], 7742)
    const mf = s.generals[0]
    s.turnSerial = 611
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = []
    mf.hand = [card('he-spade', BasicCardName.DODGE, CardSuit.SPADE, 5)]
    s.generals[1].hand = [card('he-heart', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const victimHp = s.generals[1].hp
    maybeMifangHuoeEnd(s, mf)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [1] } as any)
    const showAsk = findPending(s, 'mifang_huoe_show')
    check('火厄：目标先展示一张手牌', !!showAsk, queue(s))
    if (showAsk) {
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['he-heart'] } as any)
        check('火厄：你手里没有同花色 ⇒ 不造成伤害、不取消目标，改由当前目标观看你的手牌',
            s.generals[1].hp === victimHp && !!findPending(s, 'mifang_huoe_give'),
            { hp: victimHp + '->' + s.generals[1].hp, q: queue(s) })
    }
}

console.log('[匡弼：有同花色则移去并各摸一张，否则随机移去只自己摸]')
{
    const s = build(['sundeng_jie', 'caocao', 'huatuo'], [], 7743)
    const sd = s.generals[0]
    s.turnSerial = 612
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 6 }, (_, i) => card('kb-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    sd.kuangbiJieCardIds = ['kb-heart']
    sd.generalPile = [card('kb-heart', BasicCardName.DODGE, CardSuit.HEART, 4)]
    sd.kuangbiJieTargetIndex = 1
    const mineBefore = sd.hand.length
    const theirsBefore = s.generals[1].hand.length
    maybeKuangbiUse(s, sd, card('kb-use', BasicCardName.ATTACK, CardSuit.HEART, 9))
    check('匡弼：使用的牌与“匡弼”牌同花色 ⇒ 移去此花色的一张，你与其各摸一张',
        sd.hand.length === mineBefore + 1 && s.generals[1].hand.length === theirsBefore + 1
        && (sd.generalPile ?? []).length === 0,
        { mine: mineBefore + '->' + sd.hand.length, theirs: theirsBefore + '->' + s.generals[1].hand.length,
          pile: (sd.generalPile ?? []).map(c => c.id) })
}

console.log('[镇舷：点数不相邻则失去一个“志”]')
{
    const s = build(['sunquan_zhi', 'caocao', 'huatuo'], [], 7744)
    const sq = s.generals[0]
    s.turnSerial = 613
    s.activeGeneralIndex = 0
    s.turnPhase = 'action' as any
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 6 }, (_, i) => card('zx-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    sq.hand = [
        card('zx-a', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('zx-b', BasicCardName.DODGE, CardSuit.SPADE, 7),
    ]
    sq.zhiMarks = 2
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['zx-a'] } as any)
    const afterFirst = sq.zhiMarks
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_zhi_zhenxian', cardIds: ['zx-b'] } as any)
    check('镇舷：本回合第一次重铸不结算“志”', afterFirst === 2, afterFirst)
    check('镇舷：重铸点数与本回合上次不相邻 ⇒ 失去一个“志”',
        sq.zhiMarks === 1, { marks: '2->' + sq.zhiMarks })
}

console.log('[矢志：体力上限为1时失去最后手牌 ⇒ 结束回合]')
{
    const s = build(['zhangni', 'caocao', 'huatuo'], [], 7745)
    const zn = s.generals[0]
    s.turnSerial = 614
    s.activeGeneralIndex = 0
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 6 }, (_, i) => card('sz-d' + i, BasicCardName.DODGE, CardSuit.CLUB, (i % 9) + 1))
    zn.maxHp = 1
    zn.hp = 1
    zn.hand = [card('sz-last', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const last = zn.hand.pop()!
    runCardLostHooks(s, zn, [last])
    check('矢志：失去最后手牌 ⇒ 摸四张', zn.hand.length === 4, zn.hand.length)
    check('矢志：体力上限已为1 ⇒ 不减上限而是结束回合',
        zn.maxHp === 1 && s.activeGeneralIndex !== 0,
        { maxHp: zn.maxHp, active: s.activeGeneralIndex })
}

finishChecks('否则分支（精舟 / 从谏 / 天义 / 勇略 / 舍宴 / 惴恐 / 驱虎 / 兴学 / 袭爵 / 不屈 / 送丧 / 挑衅 / 鞬出 / 抚蛮 / 直言 / 逐日 / 探锋 / 调度 / 谏立 / 火厄 / 匡弼 / 镇舷 / 矢志）')