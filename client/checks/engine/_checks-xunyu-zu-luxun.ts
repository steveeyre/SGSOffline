/**
 * 乱斗池武将：SP荀彧（迴策 / 异合 / 赍志）、族荀彧（定安 / 抚宁 / 蹈节）、
 * SP陆逊（谄谀 / 从风）。
 *
 * 覆盖：定义与池成员、迴策的两次拼点与双向伤害、异合的两个分支与每回合各限一次、
 * 赍志的濒死自救与【桃】封锁、定安的牌名第二次被使用 / 濒死封锁 / 每名角色限一次 / 后续二选一、
 * 抚宁的体力变化触发 / 同色回血 / 手牌调整 / 每轮限一次、谄谀的摸牌拼点与换牌、从风的转换技。
 */
import { BasicCardName, CardCategory, CardSuit, ResponseType, TrickCardName, TrickType } from 'sgsoffline-shared'
import { handleUseCard, handleRespond, handleUseSkill, negateWindowTimeout } from '../../src/engine/game-actions'
import { BRAWL_POOL_IDS, GENERALS, getGeneralById } from '../../src/engine/generals'
import { dealDamage, loseHp } from '../../src/engine/game-actions/damage'
import { enterDyingState } from '../../src/engine/game-actions/dying'
import { clanOf } from '../../src/engine/game-actions/base'
import { maybeCongfeng, maybeDinganNameUsed } from '../../src/engine/game-actions/xunyu-zu-luxun-skills'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { pendingCtx } from '../../src/engine/pending-context'
import { pickFuningCards, pickFuningPlan } from '../../src/engine/general-playbook'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

const dodge = (id: string, suit: CardSuit = CardSuit.CLUB, value = 2) =>
    card(id, BasicCardName.DODGE, suit, value)
const slash = (id: string, suit: CardSuit = CardSuit.SPADE, value = 13) =>
    card(id, BasicCardName.ATTACK, suit, value)

// ── ①：定义与池成员 ────────────────────────────────────────
{
    const xys = getGeneralById('xunyu_sp')!
    check('SP荀彧：体力上限3、势力群', xys?.maxHp === 3 && xys?.kingdom === 'qun', `${xys?.maxHp}/${xys?.kingdom}`)
    check('SP荀彧：三个技能', xys?.skills.map(s => s.id).join(',') === 'xunyu_sp_huice,xunyu_sp_yihe,xunyu_sp_jizhi',
        xys?.skills.map(s => s.id))
    const xyz = getGeneralById('xunyu_zu')!
    check('族荀彧：体力上限3、势力魏', xyz?.maxHp === 3 && xyz?.kingdom === 'wei', `${xyz?.maxHp}/${xyz?.kingdom}`)
    check('族荀彧：含蹈节（宗族技，与族荀攸共用实现）',
        xyz?.skills.some(s => s.id === 'xunyu_zu_daojie'), xyz?.skills.map(s => s.id))
    const lxs = getGeneralById('luxun_sp')!
    check('SP陆逊：体力上限3、势力吴', lxs?.maxHp === 3 && lxs?.kingdom === 'wu', `${lxs?.maxHp}/${lxs?.kingdom}`)
    check('族荀彧与族荀攸同族（【蹈节】可交接）',
        clanOf({ generalId: 'xunyu_zu' } as any) === clanOf({ generalId: 'xunyou_zu' } as any),
        clanOf({ generalId: 'xunyu_zu' } as any))
    check('三名武将都在乱斗池',
        ['xunyu_sp', 'xunyu_zu', 'luxun_sp'].every(id => BRAWL_POOL_IDS.includes(id)),
        BRAWL_POOL_IDS.length)

    // 蹈节四形态靠 `maybeDaojie` 按技能 id 开 pending，结算却走选项表：
    // 只登记三个族荀× 的 id 时，族荀彧一旦触发就会卡在待响应队列里（没有 handler）。
    // 这里静态核对「每个 *_daojie 都在 options.ts 里有键」，比逐个跑对局便宜且不会漏。
    const optionSrc = readFileSync(join(process.cwd(), 'src', 'engine', 'game-actions', 'options.ts'), 'utf8')
    const daoJieIds = [...new Set(GENERALS.flatMap(g => g.skills.map(s => s.id)).filter(id => id.endsWith('_daojie')))]
    const noHandler = daoJieIds.filter(id => !new RegExp(`'${id}'\\s*:`).test(optionSrc))
    check('蹈节每个形态都有结算入口', noHandler.length === 0,
        `${daoJieIds.length} 个形态，缺 ${noHandler.join(',')}`)
}

// ── ②：迴策（两次拼点，赢家各打另一次的输家）──────────────
{
    const s = build(['xunyu_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4101)
    const xs = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnSerial = 5
    // 隔离异合：本回合两个分支都视为已用过
    xs.yiheDamageTurn = 5
    xs.yiheDrawTurn = 5
    xs.hand = [slash('h1', CardSuit.SPADE, 13), slash('h2', CardSuit.HEART, 13)]
    s.generals[0].hand = [dodge('f1', CardSuit.CLUB, 2)]
    s.generals[1].hand = [dodge('f2', CardSuit.DIAMOND, 3)]
    const hpBefore = [s.generals[0].hp, s.generals[1].hp]

    const use = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xunyu_sp_huice', targetIndices: [0, 1] } as any)
    check('迴策：两名不同角色时可以发动', !use, use)
    const pick1 = findPending(s, 'pindian')
    check('迴策：先由发起者选拼点牌', pick1?.targetGeneralIndex === 3, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['h1'] } as any)
    const pick2 = findPending(s, 'pindian')
    check('迴策：再由第一名角色选拼点牌', pick2?.targetGeneralIndex === 0, queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm', cardIds: ['f1'] } as any)
    const pick3 = findPending(s, 'pindian')
    check('迴策：第一次结算后与第二名角色拼点', pick3?.targetGeneralIndex === 3, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['h2'] } as any)
    const pick4 = findPending(s, 'pindian')
    check('迴策：第二次拼点由第二名角色选牌', pick4?.targetGeneralIndex === 1, queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm', cardIds: ['f2'] } as any)
    check('迴策：两次都赢，各对另一次的输家造成1点伤害',
        s.generals[0].hp === hpBefore[0] - 1 && s.generals[1].hp === hpBefore[1] - 1,
        `${hpBefore} -> ${s.generals[0].hp}/${s.generals[1].hp}`)
    check('迴策：拼点牌进入弃牌堆', s.discard.some(c => c.id === 'h1') && s.discard.some(c => c.id === 'f2'),
        s.discard.map(c => c.id))
}

// ── ③：迴策的发动条件 ─────────────────────────────────────
{
    const s = build(['xunyu_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4102)
    const xs = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnSerial = 6
    xs.hand = [slash('h1')]
    s.generals[0].hand = [dodge('f1')]
    s.generals[1].hand = [dodge('f2')]
    const onlyOne = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xunyu_sp_huice', targetIndices: [0] } as any)
    check('迴策：必须选择两名角色', !!onlyOne && 'error' in onlyOne, onlyOne)
    const notEnough = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xunyu_sp_huice', targetIndices: [0, 1] } as any)
    check('迴策：需要两张手牌才付得起两次拼点', !!notEnough && 'error' in notEnough, notEnough)
}

// ── ④：迴策的平局口径（点数相同视为发起人没赢）─────────────
{
    const s = build(['xunyu_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4114)
    const xs = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnSerial = 25
    xs.yiheDamageTurn = 25
    xs.yiheDrawTurn = 25
    xs.hand = [slash('u1', CardSuit.SPADE, 5), slash('u2', CardSuit.HEART, 13)]
    s.generals[0].hand = [dodge('uf1', CardSuit.CLUB, 5)]
    s.generals[1].hand = [dodge('uf2', CardSuit.DIAMOND, 3)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xunyu_sp_huice', targetIndices: [0, 1] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['u1'] } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm', cardIds: ['uf1'] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['u2'] } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'confirm', cardIds: ['uf2'] } as any)
    // 第一次平局 → 荀彧没赢、曹操赢；第二次荀彧赢、郭嘉没赢
    // → 曹操打郭嘉；荀彧打「第一次没赢的」荀彧自己
    check('迴策：平局视为发起人没赢（对方赢），双方各打一次',
        s.generals[1].hp === 2 && xs.hp === 2 && s.generals[0].hp === 4,
        `caocao=${s.generals[0].hp} guojia=${s.generals[1].hp} xunyu=${xs.hp}`)
}

// ── ⑤：异合（关系不同加伤 / 相同双方各摸两张 / 回合内各限一次）──
{
    // 不同：目标体力低于来源、手牌多于来源 → 伤害+1
    const s = build(['xunyu_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4103)
    s.turnSerial = 7
    const atk = s.generals[0]
    const tgt = s.generals[1]
    atk.hp = 4
    atk.hand = [dodge('a1'), dodge('a2')]
    tgt.hp = 3
    tgt.hand = [dodge('t1'), dodge('t2'), dodge('t3')]
    dealDamage(s, atk, tgt, 1)
    check('异合：大小关系不同时伤害+1', tgt.hp === 1, `hp=${tgt.hp}`)
    // 同一回合第二次：已经用掉加伤，不再加
    tgt.hp = 3
    tgt.hand = [dodge('t1'), dodge('t2'), dodge('t3')]
    dealDamage(s, atk, tgt, 1)
    check('异合：加伤每回合限一次', tgt.hp === 2, `hp=${tgt.hp}`)
}
{
    // 相同：目标体力、手牌都少于来源 → 双方各摸两张
    const s = build(['xunyu_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4104)
    s.turnSerial = 8
    s.deck = [dodge('dk1'), dodge('dk2'), dodge('dk3'), dodge('dk4')]
    const atk = s.generals[0]
    const tgt = s.generals[1]
    atk.hp = 4
    atk.hand = [dodge('a1'), dodge('a2')]
    tgt.hp = 3
    tgt.hand = [dodge('t1')]
    dealDamage(s, atk, tgt, 1)
    check('异合：大小关系相同时不额外加伤', tgt.hp === 2, `hp=${tgt.hp}`)
    check('异合：大小关系相同时双方各摸两张',
        atk.hand.length === 4 && tgt.hand.length === 3, `${atk.hand.length}/${tgt.hand.length}`)
}

// ── ⑥：赍志（首次濒死自救）─────────────────────────────────
{
    const s = build(['huatuo', 'sunquan', 'guojia'], ['caocao', 'xunyu_sp', 'zhenji'], 4105)
    const jz = s.generals[1]
    s.turnSerial = 9
    jz.hp = 0
    enterDyingState(s, null, jz, undefined, 1, true)
    check('赍志：每回合首次进入濒死回复1点体力并脱离濒死',
        jz.hp === 1 && !findPending(s, 'peach_save'), `hp=${jz.hp}/${queue(s)}`)
    // 同一回合第二次濒死：不再回复，进入正常的【桃】询问
    jz.hp = 0
    s.pendingResponseQueue = []
    enterDyingState(s, null, jz, undefined, 1, true)
    const saveAsk = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.PEACH_SAVE_ASK) as any
    check('赍志：同回合第二次濒死不再回复', jz.hp === 0, `hp=${jz.hp}`)
    check('赍志：其他角色不能对荀彧使用【桃】（只问他自己）',
        !!saveAsk && saveAsk.targetGeneralIndex === 1
        && (pendingCtx(saveAsk).remainingAskers as number[] | undefined)?.length === 0,
        saveAsk ? { asker: saveAsk.targetGeneralIndex, rest: pendingCtx(saveAsk).remainingAskers } : queue(s))
}

// ── ⑦：定安（牌名每回合第二次被使用）──────────────────────
{
    const s = build(['xunyu_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4106)
    s.turnSerial = 11
    s.deck = [dodge('dk1'), dodge('dk2'), dodge('dk3'), dodge('dk4')]
    maybeDinganNameUsed(s, slash('n1'), [0])
    check('定安：牌名首次被使用不触发', !findPending(s, 'xunyu_zu_dingan'), queue(s))
    maybeDinganNameUsed(s, slash('n2'), [0])
    const ask = findPending(s, 'xunyu_zu_dingan')
    check('定安：牌名第二次被使用后询问', !!ask, queue(s))
    const cands = (pendingCtx(ask).candidateIndices as number[] | undefined) ?? []
    check('定安：候选排除本次使用牌的目标', !!ask && !cands.includes(0), cands)
    check('定安：候选包含族荀彧自己以外的人选', cands.includes(1), cands)
    if (ask) {
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [1] } as any)
        const follow = findPending(s, 'xunyu_zu_dingan_2')
        check('定安：摸牌后询问造成伤害或弃置同名牌', !!follow, queue(s))
        const victimIdx = follow ? (pendingCtx(follow).xunyu_zu_dingan_targetIndex as number) : -1
        const hpBefore = victimIdx >= 0 ? s.generals[victimIdx].hp : 0
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'damage' } as any)
        check('定安：选择伤害后对目标造成1点伤害',
            victimIdx >= 0 && s.generals[victimIdx].hp === hpBefore - 1,
            `${victimIdx}: ${hpBefore} -> ${victimIdx >= 0 ? s.generals[victimIdx].hp : '-'}`)
    }
}
{
    // 本回合有角色进入过濒死 → 不触发
    const s = build(['xunyu_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4107)
    s.turnSerial = 12
    s.dyingTurnSerial = 12
    maybeDinganNameUsed(s, slash('n1'), [0])
    maybeDinganNameUsed(s, slash('n2'), [0])
    check('定安：本回合有角色进入过濒死则不触发', !findPending(s, 'xunyu_zu_dingan'), queue(s))
}
{
    // 每回合每名角色限一次：自己已经摸过 → 直接进入后续二选一
    const s = build(['xunyu_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4108)
    s.turnSerial = 13
    s.deck = [dodge('dk1'), dodge('dk2'), dodge('dk3'), dodge('dk4')]
    maybeDinganNameUsed(s, slash('m1'), [1])
    maybeDinganNameUsed(s, slash('m2'), [1])
    const first = findPending(s, 'xunyu_zu_dingan')
    check('定安：本回合首次触发询问摸牌对象', !!first, queue(s))
    if (first) handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    const firstFollow = findPending(s, 'xunyu_zu_dingan_2')
    if (firstFollow) handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    maybeDinganNameUsed(s, dodge('m3'), [1])
    maybeDinganNameUsed(s, dodge('m4'), [1])
    check('定安：自己本回合已摸过则跳过摸牌', !findPending(s, 'xunyu_zu_dingan')
        && !!findPending(s, 'xunyu_zu_dingan_2'), queue(s))
}

// ── ⑧：抚宁（每轮体力值首次变化后交牌）────────────────────
{
    const s = build(['xunyu_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4109)
    s.roundSerial = 3
    s.turnSerial = 15
    s.deck = [dodge('dk1'), dodge('dk2'), dodge('dk3'), dodge('dk4')]
    const xz = s.generals[3]
    xz.hp = 2
    xz.hand = [dodge('g1', CardSuit.HEART), dodge('g2', CardSuit.DIAMOND), dodge('g3', CardSuit.SPADE)]
    loseHp(s, xz, 1)
    const ask = findPending(s, 'xunyu_zu_funing')
    check('抚宁：体力值变化后询问', !!ask, queue(s))
    check('抚宁：交给下限为已损失体力值', (pendingCtx(ask).xunyu_zu_funing_min as number) === 2,
        pendingCtx(ask).xunyu_zu_funing_min)
    if (ask) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const targetAsk = findPending(s, 'xunyu_zu_funing_target')
        check('抚宁：确认后选择收牌角色', !!targetAsk, queue(s))
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
        const pick = findPending(s, 'xunyu_zu_funing_pick')
        check('抚宁：选牌询问带下限', !!pick && (pendingCtx(pick).minCount as number) === 2,
            pick ? pendingCtx(pick).minCount : queue(s))
        const hpBefore = xz.hp
        const handBefore = xz.hand.length
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['g1', 'g2'] } as any)
        check('抚宁：两张同色牌交给目标', s.generals[0].hand.some(c => c.id === 'g1')
            && s.generals[0].hand.some(c => c.id === 'g2'), s.generals[0].hand.map(c => c.id))
        check('抚宁：颜色均相同回复1点体力', xz.hp === hpBefore + 1, `${hpBefore} -> ${xz.hp}`)
        check('抚宁：交牌后手牌调整至体力上限', xz.hand.length === xz.maxHp, `${handBefore} -> ${xz.hand.length}`)
    }
    // 同一轮第二次体力变化：不再询问
    s.pendingResponseQueue = []
    loseHp(s, xz, 1)
    check('抚宁：每轮只发动一次', !findPending(s, 'xunyu_zu_funing'), queue(s))
}

{
    // 抚宁门槛：已损失1体力且有1名角色受伤时，交给自己应拿 2 张同色牌，才能同时回血并补至上限
    const s = build(['xunyu_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4111)
    const xz = s.generals[3]
    xz.hp = 2
    xz.maxHp = 3
    xz.hand = [dodge('fn1', CardSuit.HEART), dodge('fn2', CardSuit.HEART)]
    s.generals[0].hp = 3
    s.generals[0].damageTakenThisTurn = 1
    const plan = pickFuningPlan(s, 3)
    check('抚宁 AI：已损失1且有1人受伤时同色牌拿 2 张',
        plan?.targetIndex === 3 && plan.cardIds.length === 2 && plan.willHeal && plan.willRefill,
        JSON.stringify(plan))
    const picked = pickFuningCards(s, 3, 3, 1)
    check('抚宁 AI：选牌同样按 2 张同色门槛', picked.length === 2, picked)
}

// ── ⑨：谄谀（摸体力值张牌后按点数最小手牌拼点，赢家换牌）────
{
    const s = build(['luxun_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4110)
    const lx = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnSerial = 17
    s.deck = [dodge('dk1', CardSuit.HEART, 9), dodge('dk2', CardSuit.CLUB, 8),
        dodge('dk3', CardSuit.SPADE, 7), dodge('dk4', CardSuit.DIAMOND, 6)]
    lx.hand = [slash('x1', CardSuit.SPADE, 12)]
    s.generals[0].hp = 2
    s.generals[0].hand = [dodge('c1', CardSuit.CLUB, 4)]
    const handBefore = s.generals[0].hand.length
    const use = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'luxun_sp_chanju', targetIndices: [0] } as any)
    check('谄谀：可以发动', !use, use)
    check('谄谀：目标先摸其体力值张牌', s.generals[0].hand.length === handBefore + 2 - 1,
        s.generals[0].hand.length)
    const opt = findPending(s, 'luxun_sp_chanju')
    check('谄谀：赢家选择交换的颜色或类别', !!opt, queue(s))
    if (opt) {
        const winnerIdx = pendingCtx(opt).luxun_sp_chanju_winnerIndex as number
        const loserIdx = pendingCtx(opt).luxun_sp_chanju_loserIndex as number
        check('谄谀：点数最大者赢（陆逊12 对 曹操4）', winnerIdx === 3 && loserIdx === 0,
            `${winnerIdx}/${loserIdx}`)
        const wRed = s.generals[3].hand.filter((c: any) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
        const lRed = s.generals[0].hand.filter((c: any) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'red' } as any)
        const wRedAfter = s.generals[3].hand.filter((c: any) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
        const lRedAfter = s.generals[0].hand.filter((c: any) => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
        check('谄谀：交换双方所有红色手牌', wRedAfter === lRed && lRedAfter === wRed,
            `${wRed}/${lRed} -> ${wRedAfter}/${lRedAfter}`)
    }
}

// ── ⑩：谄谀的平局口径（点数相同视为发起人没赢）─────────────
{
    const s = build(['luxun_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4115)
    const lx = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnSerial = 26
    s.deck = [dodge('tk1', CardSuit.HEART, 9)]
    s.generals[0].hp = 1
    s.generals[0].hand = [dodge('tc1', CardSuit.CLUB, 5)]
    lx.hand = [slash('tx1', CardSuit.SPADE, 5), slash('tx2', CardSuit.HEART, 13)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'luxun_sp_chanju', targetIndices: [0] } as any)
    const opt = findPending(s, 'luxun_sp_chanju')
    check('谄谀：平局视为发起人没赢，由目标成为赢家',
        !!opt && (pendingCtx(opt).luxun_sp_chanju_winnerIndex as number) === 0
        && (pendingCtx(opt).luxun_sp_chanju_loserIndex as number) === 3,
        opt ? `${pendingCtx(opt).luxun_sp_chanju_winnerIndex}/${pendingCtx(opt).luxun_sp_chanju_loserIndex}` : queue(s))
}
{
    // AI：赢家按「拿到的牌价值 − 交出的牌价值」挑净收益最大的一类，没有净收益就放弃
    const s = build(['luxun_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4116)
    const lx = s.generals[3]
    lx.hand = [dodge('ai-w1', CardSuit.HEART, 3), dodge('ai-w2', CardSuit.HEART, 4)]
    s.generals[0].hand = [slash('ai-l1', CardSuit.SPADE, 9), slash('ai-l2', CardSuit.CLUB, 8)]
    const opts = [
        { action: 'red', label: '红' }, { action: 'black', label: '黑' },
        { action: 'basic', label: '基本' }, { action: 'trick', label: '锦囊' },
        { action: 'equip', label: '装备' }, { action: 'decline', label: '不交换' },
    ]
    const pick = pickSkillOption(s, lx as any, AI_PLAYER_ID, 'luxun_sp_chanju', opts,
        { luxun_sp_chanju_winnerIndex: 3, luxun_sp_chanju_loserIndex: 0 })
    check('谄谀 AI：交换有净收益就挑收益最大的那一类', pick === 'black', pick)
    // 双方各类牌的价值一致时没有净收益 → 放弃
    s.generals[0].hand = [dodge('ai-l3', CardSuit.HEART, 9), dodge('ai-l4', CardSuit.DIAMOND, 8)]
    const pickTie = pickSkillOption(s, lx as any, AI_PLAYER_ID, 'luxun_sp_chanju', opts,
        { luxun_sp_chanju_winnerIndex: 3, luxun_sp_chanju_loserIndex: 0 })
    check('谄谀 AI：没有净收益就放弃交换', pickTie === 'decline', pickTie)
}

// ── ⑪：从风（转换技①各摸一张 / ②弃置使用者两张）─────────────
{
    const s = build(['luxun_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4111)
    const lx = s.generals[3]
    s.turnSerial = 19
    s.deck = [dodge('dk1'), dodge('dk2'), dodge('dk3'), dodge('dk4'), dodge('dk5')]
    lx.hand = [dodge('l1'), dodge('l2')]
    const user = s.generals[0]
    user.hand = [dodge('u1'), dodge('u2')]
    maybeCongfeng(s, user, slash('used'), [lx])
    const ask = findPending(s, 'luxun_sp_congfeng')
    check('从风：成为牌的目标后询问', !!ask, queue(s))
    check('从风：默认为①（各摸一张）', pendingCtx(ask).luxun_sp_congfeng_yang === true, pendingCtx(ask).luxun_sp_congfeng_yang)
    const lxHand = lx.hand.length
    const userHand = user.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('从风①：陆逊与使用者各摸一张',
        lx.hand.length === lxHand + 1 && user.hand.length === userHand + 1,
        `${lx.hand.length}/${user.hand.length}`)
    check('从风：发动后切换为②', lx.luxun_sp_congfeng_yang === false, lx.luxun_sp_congfeng_yang)
    // ②：弃置使用者两张牌
    maybeCongfeng(s, user, slash('used2'), [lx])
    const ask2 = findPending(s, 'luxun_sp_congfeng')
    check('从风：第二次询问为②', !!ask2 && pendingCtx(ask2).luxun_sp_congfeng_yang === false, queue(s))
    const before2 = user.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const pick2 = findPending(s, 'luxun_sp_congfeng_pick')
    check('从风②：弃哪两张由从风拥有者自己选（不是引擎代选）',
        !!pick2 && ((pendingCtx(pick2).candidateCardIds as string[]) ?? []).length === before2,
        queue(s))
    const drop2 = user.hand.slice(0, 2).map(c => c.id)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: drop2 } as any)
    check('从风②：弃置使用者两张牌', user.hand.length === before2 - 2, `${before2} -> ${user.hand.length}`)
    check('从风：②之后再切回①', lx.luxun_sp_congfeng_yang === true, lx.luxun_sp_congfeng_yang)
    // 不使用牌指定目标时不触发
    s.pendingResponseQueue = []
    maybeCongfeng(s, user, slash('used3'), [])
    check('从风：没有目标时不询问', !findPending(s, 'luxun_sp_congfeng'), queue(s))
}

// ── ⑫：真实用牌流程上的钩子（定安按牌名计数 / 从风按使用与目标）──
{
    const s = build(['xunyu_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4112)
    s.activeGeneralIndex = 3
    s.turnSerial = 21
    s.deck = Array.from({ length: 12 }, (_, i) => dodge(`wz-d${i}`, CardSuit.HEART, (i % 9) + 1))
    const xz = s.generals[3]
    const wuzhong = (id: string) => card(id, TrickCardName.DRAW_TWO, CardSuit.HEART, 7,
        CardCategory.TRICK, { trickType: TrickType.INSTANT })
    xz.hand = [wuzhong('wz1'), wuzhong('wz2')]
    const first = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'wz1', targetIndices: [3] } as any)
    check('定安：真实流程里首张同名牌不触发', !first && !findPending(s, 'xunyu_zu_dingan'),
        `${first}/${queue(s)}`)
    s.pendingResponseQueue = []
    const second = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'wz2', targetIndices: [3] } as any)
    check('定安：真实流程里同名牌第二次被使用后触发', !second && !!findPending(s, 'xunyu_zu_dingan'),
        `${second}/${queue(s)}`)
}
{
    const s = build(['luxun_sp', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4113)
    s.activeGeneralIndex = 3
    s.turnSerial = 22
    s.deck = Array.from({ length: 6 }, (_, i) => dodge(`cf-d${i}`, CardSuit.HEART, (i % 9) + 1))
    const lx = s.generals[3]
    lx.hand = [card('cf1', TrickCardName.DRAW_TWO, CardSuit.HEART, 7,
        CardCategory.TRICK, { trickType: TrickType.INSTANT })]
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'cf1', targetIndices: [3] } as any)
    check('从风：真实用牌（指定目标）后询问', !res && !!findPending(s, 'luxun_sp_congfeng'),
        `${res}/${queue(s)}`)
    // 成为别人的目标：甄姬（座位 2，与座位 3 距离 1）对陆逊使用【杀】
    s.pendingResponseQueue = []
    s.turnSerial = 23
    lx.luxun_sp_congfeng_yang = true
    lx.hand.push(dodge('cfd1'), dodge('cfd2'))
    s.generals[2].hand = [slash('cfs1', CardSuit.SPADE, 9)]
    s.activeGeneralIndex = 2
    const atk = handleUseCard(s, AI_PLAYER_ID, { cardId: 'cfs1', targetIndices: [3] } as any)
    check('从风：成为其他角色牌的目标后询问', !atk && !!findPending(s, 'luxun_sp_congfeng'),
        `${atk}/${queue(s)}`)
}

// ── ⑩：蹈节（每回合首次非伤害普通锦囊结算后二选一 + 同族交牌）────
{
    const s = build(['xunyu_zu', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 4121)
    s.activeGeneralIndex = 3
    s.turnSerial = 21
    const xz = s.generals[3]
    const trick = (id: string) => ({
        id, name: TrickCardName.DRAW_TWO, suit: CardSuit.HEART, value: 7,
        category: CardCategory.TRICK, trickType: TrickType.INSTANT,
    }) as any
    xz.hand = [trick('st1')]
    s.deck = [dodge('dk1'), dodge('dk2'), dodge('dk3'), dodge('dk4')]

    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'st1', targetIndices: [] } as any)
    negateWindowTimeout(s)
    const ask = findPending(s, 'xunyu_zu_daojie')
    check('蹈节：族荀彧的第一次普通锦囊结算后询问', !!ask, queue(s))
    const daojieActions = ((pendingCtx(ask).options as any[]) ?? []).map(o => o.action)
    check('蹈节：选项含「失去1点体力」与「失去锁定技」',
        daojieActions.includes('loseHp') && daojieActions.includes('loseSkill')
        && pendingCtx(ask).daojieLockedSkillId === 'xunyu_zu_daojie',
        daojieActions)
    check('蹈节：待响应里带着刚结算的锦囊牌 id',
        pendingCtx(ask).daojieCardId === 'st1', pendingCtx(ask).daojieCardId)

    const hpBefore = xz.hp
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'loseHp' } as any)
    check('蹈节：选失去体力后体力 -1', xz.hp === hpBefore - 1, `${hpBefore} -> ${xz.hp}`)
    check('蹈节：没有同族时锦囊牌回到自己手里', xz.hand.some(c => c.id === 'st1'),
        xz.hand.map(c => c.id))
    // 失去体力会顺带触发同族荀彧的【抚宁】，这里只确认蹈节自身已经结算完毕
    check('蹈节：结算后离开待响应队列', !findPending(s, 'xunyu_zu_daojie'), queue(s))

    // 同一回合第二次普通锦囊：不再询问
    s.pendingResponseQueue = []
    xz.hand = [trick('st2')]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'st2', targetIndices: [] } as any)
    negateWindowTimeout(s)
    check('蹈节：每回合只触发一次', !findPending(s, 'xunyu_zu_daojie'), queue(s))
}

finishChecks('SP荀彧/族荀彧/SP陆逊')
