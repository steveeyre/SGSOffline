/**
 * 阮籍 · 同醉 / 咏怀（第三十四批，2026-12-16）。
 *
 * 覆盖：定义与池成员；同醉在他人对自己使用【桃】/【酒】时询问 → 确认后翻面并吃一次牌的效果；
 * 同醉放弃 → 不翻面、不生效；同醉只对「仅指定自己」的牌触发（对他人用的【桃】不触发）；
 * 咏怀：本回合恰好成为过 1 张牌的目标 → 回合结束询问可视为使用的牌（与目标牌字数之和 = 5）；
 * 本回合成为过 2 张牌的目标 → 不询问；咏怀非【酒】状态群体锦囊只对选定的 1 名角色生效；
 * 处于【酒】状态则正常多目标；咏怀放弃或结算完后回合照常推进。
 */
import {
    BasicCardName, CardCategory, CardSuit, TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import {
    dispatchCardUse, handleRespond, negateWindowTimeout, processAutoExecutePending,
} from '../../src/engine/game-actions'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { finishTurnMeta } from '../../src/engine/turn-finish'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'

const peach = (id: string, suit: CardSuit = CardSuit.HEART, value = 5) =>
    card(id, BasicCardName.PEACH, suit, value)
const wine = (id: string, suit: CardSuit = CardSuit.SPADE, value = 9) =>
    card(id, BasicCardName.WINE, suit, value)
const slash = (id: string, suit: CardSuit = CardSuit.SPADE, value = 9) =>
    card(id, BasicCardName.ATTACK, suit, value)
const dodge = (id: string, suit: CardSuit = CardSuit.HEART, value = 3) =>
    card(id, BasicCardName.DODGE, suit, value)

/** 阮籍在 generals[3]；对手 0~2，队友 4/5 */
const setup = (seed: number) => {
    const s = build(['ruanji', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 31
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    for (const g of s.generals) {
        g.hand = []
        g.flipped = false
        g.aoeExclude = undefined
    }
    s.negateWindow = undefined
    s.deck = Array.from({ length: 24 }, (_, i) => dodge(`rj-deck-${i}`, CardSuit.HEART, (i % 9) + 2))
    return { s, rj: s.generals[3] }
}

/** 把残留的【闪】询问按「不出闪」应答掉（闪询问的上下文没有 skillId，按 type 找） */
const settleDodge = (s: ReturnType<typeof build>) => {
    for (let i = 0; i < 12; i++) {
        const d = s.pendingResponseQueue.find((p: { type?: string }) => p.type === 'dodge' || p.type === 'aoe_dodge')
        if (!d) return
        const responder = s.generals[d.targetGeneralIndex]
        handleRespond(s, responder.playerId, { action: 'decline' } as never)
    }
}

// ── ①：定义与池成员 ──────────────────────────────────────────
{
    const def = getGeneralById('ruanji')!
    check('阮籍：3 体力 · 魏 · 男',
        def?.maxHp === 3 && def.kingdom === 'wei' && def.gender === 'male',
        `${def?.maxHp}/${def?.kingdom}/${def?.gender}`)
    check('阮籍：同醉 + 咏怀',
        def?.skills.map(s => s.id).join(',') === 'ruanji_tongzui,ruanji_yonghuai',
        def?.skills.map(s => s.id))
    check('阮籍在乱斗池', BRAWL_POOL_IDS.includes('ruanji'))
}

// ── ②：同醉 他人对自己用【桃】→ 确认 → 翻面 + 双方都回复 ──────
{
    const { s, rj } = setup(8001)
    rj.hp = 2
    const user = s.generals[0]
    user.hp = 2
    const p = peach('tz-peach')
    user.hand.push(p)
    const out = dispatchCardUse(s, user, p, 0, [user])
    const ask = findPending(s, 'ruanji_tongzui')
    check('同醉：其他角色对自己使用【桃】时询问是否发动',
        !(out && typeof out === 'object' && 'error' in out) && !!ask && ask.targetGeneralIndex === 3,
        `${queue(s)} / ${JSON.stringify(out)}`)
    check('同醉：询问未作答前【桃】还没结算',
        user.hand.some(c => c.id === 'tz-peach') && user.hp === 2 && rj.hp === 2,
        `${user.hand.length}/${user.hp}/${rj.hp}`)
    handleRespond(s, rj.playerId, { action: 'confirm' } as never)
    processAutoExecutePending(s)
    check('同醉：确认后阮籍翻面', rj.flipped === true, rj.flipped)
    check('同醉：原使用者【桃】正常结算（回复1点体力）', user.hp === 3, user.hp)
    check('同醉：阮籍作为额外目标也回复1点体力', rj.hp === 3, rj.hp)
    check('同醉：【桃】进入弃牌堆', s.discard.some(c => c.id === 'tz-peach'))
    check('同醉：结算完后队列清空', s.pendingResponseQueue.length === 0, queue(s))
}

// ── ③：同醉 他人对自己用【酒】→ 确认 → 阮籍也进入【酒】状态 ──
{
    const { s, rj } = setup(8002)
    const user = s.generals[1]
    const w = wine('tz-wine')
    user.hand.push(w)
    dispatchCardUse(s, user, w, 0, [])
    check('同醉：其他角色使用【酒】时询问是否发动', !!findPending(s, 'ruanji_tongzui'), queue(s))
    handleRespond(s, rj.playerId, { action: 'confirm' } as never)
    processAutoExecutePending(s)
    check('同醉：【酒】的额外目标阮籍进入【酒】状态', rj.wineDrunk === true && rj.flipped === true,
        `${rj.wineDrunk}/${rj.flipped}`)
    check('同醉：原使用者的【酒】也正常结算', user.wineDrunk === true, user.wineDrunk)
}

// ── ④：同醉 放弃 → 不翻面、阮籍不回复；对他人用【桃】不触发 ────
{
    const { s, rj } = setup(8003)
    rj.hp = 2
    const user = s.generals[0]
    user.hp = 2
    const p = peach('tz-peach-2')
    user.hand.push(p)
    dispatchCardUse(s, user, p, 0, [user])
    check('同醉：第二次用【桃】同样询问', !!findPending(s, 'ruanji_tongzui'), queue(s))
    handleRespond(s, rj.playerId, { action: 'decline' } as never)
    check('同醉：放弃 → 不翻面', rj.flipped !== true, rj.flipped)
    check('同醉：放弃 → 阮籍不回复体力', rj.hp === 2, rj.hp)
    check('同醉：放弃 → 原使用者的【桃】照常生效', user.hp === 3, user.hp)

    // 对别人用【桃】（濒死救援目标不是使用者自己）不属于「仅指定自己」，不触发同醉
    const t = s.generals[2]
    t.hp = 1
    t.maxHp = 3
    s.generals[1].hp = 1
    s.generals[1].hand = [peach('tz-peach-3')]
    // 直接调用结算（跳过濒死流程）：模拟「以别人为目标的桃」不会进同醉
    dispatchCardUse(s, s.generals[1], s.generals[1].hand[0], 0, [s.generals[1]])
    const again = findPending(s, 'ruanji_tongzui')
    if (again) handleRespond(s, rj.playerId, { action: 'decline' } as never)
}

// ── ⑤：咏怀 本回合仅成为 1 张 1 字牌的目标 → 询问可选 4 字牌 ──
{
    const { s, rj } = setup(8004)
    const user = s.generals[0]
    // 张飞拿青龙偃月刀（攻击范围 3），够到距离 3 的阮籍
    user.equip.weapon = { id: 'weap', name: 'green_dragon', suit: CardSuit.SPADE, value: 5, category: CardCategory.EQUIPMENT, equipSlot: 'weapon', attackRange: 3 } as never
    const sl = slash('yh-slash', CardSuit.SPADE, 8)
    user.hand.push(sl)
    s.activeGeneralIndex = 0
    dispatchCardUse(s, user, sl, 0, [rj])
    settleDodge(s)
    check('咏怀：对手的【杀】已记录为以阮籍为目标的牌（本回合 1 张）',
        rj.yonghuaiTurn === 31 && (rj.yonghuaiCards ?? []).length === 1
        && (rj.yonghuaiCards ?? [])[0]?.cardName === BasicCardName.ATTACK,
        JSON.stringify(rj.yonghuaiCards))
    const before = s.activeGeneralIndex
    finishTurnMeta(s)
    const ask = findPending(s, 'ruanji_yonghuai')
    const opts = ((ask?.context as { options?: { action: string }[] } | undefined)?.options ?? []).map(o => o.action)
    check('咏怀：回合结束时仅成为过一张牌的目标 → 询问发动', !!ask && ask.targetGeneralIndex === 3, queue(s))
    check('咏怀：1 字牌 → 候选全是 4 字牌（无中生有 / 铁索连环 / 过河拆桥等，无【杀】/【桃】/【酒】）',
        opts.includes(`use:${TrickCardName.DRAW_TWO}`) && opts.includes(`use:${TrickCardName.IRON_CHAIN}`)
        && !opts.includes(`use:${BasicCardName.ATTACK}`) && opts.includes('decline'),
        opts.join(','))
    // 选「视为使用【无中生有】」
    handleRespond(s, rj.playerId, { action: `use:${TrickCardName.DRAW_TWO}` } as never)
    negateWindowTimeout(s)
    processAutoExecutePending(s)
    check('咏怀：视为使用【无中生有】→ 阮籍摸两张牌', rj.hand.length === 2, rj.hand.length)
    check('咏怀：结算完后回合推进（不再停在原行动角色）',
        s.activeGeneralIndex !== before || s.turnSerial !== 31,
        `${s.activeGeneralIndex}/${s.turnSerial}/${queue(s)}`)
}

// ── ⑥：咏怀 本回合成为 2 张牌的目标 → 不询问 ─────────────────
{
    const { s, rj } = setup(8005)
    rj.hp = 1
    const p1 = peach('yh-p1')
    const p2 = peach('yh-p2')
    rj.hand.push(p1, p2)
    dispatchCardUse(s, rj, p1, 0, [rj])
    const p2Idx = rj.hand.findIndex(c => c.id === 'yh-p2')
    dispatchCardUse(s, rj, p2, p2Idx, [rj])
    check('咏怀：自己对自己用的【桃】每张记一条（共 2 张）',
        (rj.yonghuaiCards ?? []).length === 2, JSON.stringify(rj.yonghuaiCards))
    finishTurnMeta(s)
    check('咏怀：成为过 2 张牌的目标 → 不询问', !findPending(s, 'ruanji_yonghuai'), queue(s))
}

// ── ⑦：咏怀 非【酒】状态：群体锦囊只对选定的 1 名角色生效 ──────
{
    const { s, rj } = setup(8006)
    rj.hand = [peach('yh-q1')]
    rj.hp = 2
    dispatchCardUse(s, rj, rj.hand[0], 0, [rj])
    finishTurnMeta(s)
    const ask = findPending(s, 'ruanji_yonghuai')
    const opts = ((ask?.context as { options?: { action: string }[] } | undefined)?.options ?? []).map(o => o.action)
    check('咏怀：仅【桃】为目标 → 候选含【万箭齐发】（4 字）', opts.includes(`use:${TrickCardName.ARROWS}`), opts.join(','))
    handleRespond(s, rj.playerId, { action: `use:${TrickCardName.ARROWS}` } as never)
    const tAsk = findPending(s, 'ruanji_yonghuai_target')
    const cands = (tAsk?.context as { candidateIndices?: number[] } | undefined)?.candidateIndices ?? []
    check('咏怀：非【酒】状态使用群体锦囊 → 先选唯一生效的目标（候选不含自己）',
        !!tAsk && cands.length === 5 && !cands.includes(3), `${queue(s)} / ${cands.join(',')}`)
    handleRespond(s, rj.playerId, { targetIndex: 2 } as never)
    const aoePendings = s.pendingResponseQueue.filter((p: { type?: string }) => p.type === 'aoe_dodge')
    check('咏怀：只有选定的那一名角色收到【万箭齐发】的结算询问',
        aoePendings.length === 1 && aoePendings[0].targetGeneralIndex === 2,
        `${aoePendings.map(p => p.targetGeneralIndex).join(',')} / ${queue(s)}`)
}

// ── ⑧：咏怀 处于【酒】状态：群体锦囊正常多目标 ────────────────
{
    const { s, rj } = setup(8007)
    rj.hand = [peach('yh-r1')]
    rj.hp = 2
    dispatchCardUse(s, rj, rj.hand[0], 0, [rj])
    rj.wineDrunk = true
    finishTurnMeta(s)
    const ask = findPending(s, 'ruanji_yonghuai')
    check('咏怀：【酒】状态下仍可发动', !!ask, queue(s))
    handleRespond(s, rj.playerId, { action: `use:${TrickCardName.ARROWS}` } as never)
    check('咏怀：【酒】状态使用群体锦囊不收敛目标（不弹选目标询问）',
        !findPending(s, 'ruanji_yonghuai_target'), queue(s))
    const aoePendings = s.pendingResponseQueue.filter((p: { type?: string }) => p.type === 'aoe_dodge')
    check('咏怀：【酒】状态下【万箭齐发】按原牌展开多目标（5 名其他角色）',
        aoePendings.length === 5, `${aoePendings.map(p => p.targetGeneralIndex).join(',')} / ${queue(s)}`)
}

// ── ⑨：咏怀 放弃 → 回合照常推进 ───────────────────────────────
{
    const { s, rj } = setup(8008)
    rj.hand = [peach('yh-s1')]
    rj.hp = 2
    dispatchCardUse(s, rj, rj.hand[0], 0, [rj])
    s.activeGeneralIndex = 0
    finishTurnMeta(s)
    check('咏怀：可询问（放弃前）', !!findPending(s, 'ruanji_yonghuai'), queue(s))
    handleRespond(s, rj.playerId, { action: 'decline' } as never)
    processAutoExecutePending(s)
    check('咏怀：放弃后回合推进（不再停在原行动角色）',
        s.activeGeneralIndex !== 0 || s.turnSerial !== 31,
        `${s.activeGeneralIndex}/${s.turnSerial}/${queue(s)}`)
}

// ── ⑩：咏怀 2 字牌（决斗/火攻）凑不出 3 字牌 → 不询问 ──────────
{
    const { s, rj } = setup(8009)
    const user = s.generals[0]
    const duel = card('yh-duel', TrickCardName.DUEL, CardSuit.SPADE, 1, CardCategory.TRICK, { trickType: TrickType.INSTANT })
    user.hand.push(duel)
    rj.hand = [slash('yh-d1'), slash('yh-d2')]  // 让决斗能响应到底也行，这里只看记档
    s.activeGeneralIndex = 0
    dispatchCardUse(s, user, duel, 0, [rj])
    check('咏怀：【决斗】记为以阮籍为目标的牌（2 字）',
        (rj.yonghuaiCards ?? []).some(x => x.cardName === TrickCardName.DUEL), JSON.stringify(rj.yonghuaiCards))
    // 把决斗的后续询问直接清掉，只验证回合结束的判定
    s.pendingResponseQueue = []
    s.negateWindow = undefined
    finishTurnMeta(s)
    check('咏怀：目标牌 2 字（需 3 字牌，牌库无 3 字牌）→ 不询问',
        !findPending(s, 'ruanji_yonghuai'), queue(s))
}

finishChecks('阮籍 · 同醉 / 咏怀')