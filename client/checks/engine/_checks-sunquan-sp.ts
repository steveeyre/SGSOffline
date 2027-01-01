/**
 * 技能实现：SP孙权（制衡）、SP吕蒙（克己 / 博图 / 揭江）。
 *
 * 断言目标：每条技能至少一条行为断言（而不是只查文本）。
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-sunquan-sp.ts
 *
 * 注意 buildMatch 的第一个参数是人类（下标 3–5），第二个参数是 AI（下标 0–2）；
 * 被测武将统一放在 3 号位。
 */
import { CardSuit, TurnPhase } from 'sgsoffline-shared'
import { card, check, buildMatch as build, finishChecks } from '../harness'
import { getGeneralById } from '../../src/engine/generals'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { AI_PLAYER_ID } from '../../src/engine/local-match'
import { markCentralCard } from '../../src/engine/game-actions/base'
import { listPlayOptions } from '../../src/engine/local-ai'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import {
    LVMENG_SP_BOTU, LVMENG_SP_JIEJIANG, LVMENG_SP_KEJI,
    SUNQUAN_SP_ZHIHENG, maybeLvmengSpBotu, maybeLvmengSpKeji,
} from '../../src/engine/game-actions/sunquan-sp-skills'

const ME = 3
const FOE = 0

const suits = [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]

console.log('[SP孙权 / SP吕蒙]')

{
    const sq = getGeneralById('sunquan_sp')
    check('SP孙权登记为 4 血吴势力男性', !!sq && sq.maxHp === 4 && sq.kingdom === 'wu' && sq.gender === 'male',
        sq && `${sq.maxHp}/${sq.kingdom}/${sq.gender}`)
    check('SP孙权技能为制衡', !!sq && sq.skills.some((s) => s.id === SUNQUAN_SP_ZHIHENG), sq?.skills.map((s) => s.id))

    const lm = getGeneralById('lvmeng_sp')
    check('SP吕蒙登记为 4 血吴势力男性', !!lm && lm.maxHp === 4 && lm.kingdom === 'wu' && lm.gender === 'male',
        lm && `${lm.maxHp}/${lm.kingdom}/${lm.gender}`)
    check('SP吕蒙技能为克己/博图/揭江',
        !!lm && [LVMENG_SP_KEJI, LVMENG_SP_BOTU, LVMENG_SP_JIEJIANG].every((id) => lm.skills.some((s) => s.id === id)),
        lm?.skills.map((s) => s.id))
    check('揭江是限定技', !!lm && lm.skills.find((s) => s.id === LVMENG_SP_JIEJIANG)?.type === 'limited',
        lm?.skills.find((s) => s.id === LVMENG_SP_JIEJIANG)?.type)
}

{
    // 制衡：手牌 3 / 本回合弃牌堆 5 ⇒ 只能「摸至」（+2）
    const s = build(['sunquan_sp', 'caocao', 'guojia'], ['zhenji', 'simayi', 'xiahoudun'], 3801)
    const me = s.generals[ME]
    me.playerId = 'me'
    me.hand = [
        card('h1', 'slash', CardSuit.SPADE, 7),
        card('h2', 'dodge', CardSuit.HEART, 8),
        card('h3', 'peach', CardSuit.DIAMOND, 9),
    ]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = ME
    for (let i = 0; i < 5; i++) {
        const c = card(`d${i}`, 'slash', suits[i % 4], 6 + i)
        c.discardTurn = s.turnSerial
        s.discard.push(c)
        markCentralCard(s, c)
    }
    for (let i = 0; i < 5; i++) s.deck.push(card(`p${i}`, 'dodge', suits[i % 4], 3 + i))
    handleUseSkill(s, 'me', { skillId: SUNQUAN_SP_ZHIHENG })
    const ctx = s.pendingResponseQueue[0]?.context as any
    const opts0 = (ctx?.options ?? []) as any[]
    const up0 = opts0.find((o: any) => o.action === 'zhiheng_up')
    const down0 = opts0.find((o: any) => o.action === 'zhiheng_down')
    check('制衡：手牌少于弃牌堆时「弃至」仍列出但置灰，「摸至」可点',
        !!up0 && !up0.disabled && !!down0?.disabled && !!down0?.disabledReason,
        opts0.map((o: any) => `${o.action}${o.disabled ? '(灰)' : ''}`))
    const r1 = handleRespond(s, 'me', { action: 'zhiheng_up' })
    check('制衡：回应未被拒绝', !r1, r1)
    check('制衡：摸至弃牌堆张数（3 → 5）', me.hand.length === 5, me.hand.length)

    // 手牌已与弃牌堆一致：两项都不再可用
    handleUseSkill(s, 'me', { skillId: SUNQUAN_SP_ZHIHENG })
    check('制衡：手牌数等于弃牌堆时无法再发动', s.pendingResponseQueue.length === 0, s.pendingResponseQueue.length)
}

{
    // 制衡：手牌多于弃牌堆 ⇒「弃至」由玩家点选牌
    const s = build(['sunquan_sp', 'caocao', 'guojia'], ['zhenji', 'simayi', 'xiahoudun'], 3807)
    const me = s.generals[ME]
    me.playerId = 'me'
    me.hand = [
        card('x1', 'slash', CardSuit.SPADE, 7),
        card('x2', 'dodge', CardSuit.HEART, 8),
        card('x3', 'peach', CardSuit.DIAMOND, 9),
        card('x4', 'slash', CardSuit.CLUB, 10),
        card('x5', 'dodge', CardSuit.DIAMOND, 11),
        card('x6', 'peach', CardSuit.HEART, 12),
    ]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = ME
    for (let i = 0; i < 3; i++) {
        const c = card(`e${i}`, 'slash', suits[i], 5 + i)
        c.discardTurn = s.turnSerial
        s.discard.push(c)
        markCentralCard(s, c)
    }
    handleUseSkill(s, 'me', { skillId: SUNQUAN_SP_ZHIHENG })
    const opts = ((s.pendingResponseQueue[0]?.context as any)?.options ?? []).map((o: any) => o.action)
    check('制衡：手牌多于弃牌堆时给出「弃至」选项', opts.includes('zhiheng_down'), opts)
    handleRespond(s, 'me', { action: 'zhiheng_down' })
    const pickCtx = s.pendingResponseQueue[0]?.context as any
    check('制衡：弃牌改为玩家点选（弹出选牌）', pickCtx?.skillId === `${SUNQUAN_SP_ZHIHENG}_pick` && pickCtx?.count === 3,
        `${pickCtx?.skillId}/${pickCtx?.count}`)
    const bad = handleRespond(s, 'me', { cardIds: ['x1', 'x2'] } as any)
    check('制衡：选牌不足时拒绝', !!bad?.error, bad?.error)
    handleRespond(s, 'me', { cardIds: ['x1', 'x2', 'x3'] } as any)
    check('制衡：按玩家所选弃 3 张（6 → 3）', me.hand.length === 3, me.hand.length)
    check('制衡：弃掉的牌进入弃牌堆', ['x1', 'x2', 'x3'].every((id) => s.discard.some((c) => c.id === id)),
        s.discard.map((c) => c.id).slice(-6))
}

{
    // 克己：拒绝 = 正常进入弃牌阶段（收尾）；确认 = 弃 1 摸 2 并结束回合
    const s = build(['lvmeng_sp', 'caocao', 'guojia'], ['zhenji', 'simayi', 'xiahoudun'], 3802)
    const me = s.generals[ME]
    me.playerId = 'me'
    me.hand = [
        card('k1', 'slash', CardSuit.SPADE, 7),
        card('k2', 'dodge', CardSuit.HEART, 8),
        card('k3', 'peach', CardSuit.DIAMOND, 9),
    ]
    s.attackUsedThisTurn = 0
    for (let i = 0; i < 3; i++) s.deck.push(card(`q${i}`, 'dodge', suits[i % 4], 4 + i))
    let finished = 0
    const handled = maybeLvmengSpKeji(s, me, () => { finished++ })
    check('克己：未出【杀】且有牌时在弃牌阶段入口挂起询问', handled && s.pendingResponseQueue.length === 1,
        `${handled}/${s.pendingResponseQueue.length}`)
    handleRespond(s, 'me', { action: 'keji_yes' })
    check('克己：选择弃哪张牌由玩家自己点（不是引擎代选）',
        (s.pendingResponseQueue[0]?.context as any)?.skillId === `${LVMENG_SP_KEJI}_pick`,
        s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    handleRespond(s, 'me', { cardIds: ['k1'] } as any)
    check('克己：弃 1 张并摸 2 张（3 → 4）', me.hand.length === 4 && !me.hand.some(c => c.id === 'k1'), me.hand.map(c => c.id))
    check('克己：把弃牌阶段换成摸牌阶段后结束回合', finished === 1, finished)

    // 出过【杀】时不触发
    const s2 = build(['lvmeng_sp', 'caocao', 'guojia'], ['zhenji', 'simayi', 'xiahoudun'], 3803)
    const me2 = s2.generals[ME]
    me2.playerId = 'me'
    me2.hand = [card('n1', 'slash', CardSuit.SPADE, 7)]
    s2.attackUsedThisTurn = 1
    check('克己：本回合出过【杀】时不触发', maybeLvmengSpKeji(s2, me2, () => undefined) === false, '')
}

{
    // 揭江：减 1 点体力上限，克己/博图的「1」改「2」
    const s = build(['lvmeng_sp', 'caocao', 'guojia'], ['zhenji', 'simayi', 'xiahoudun'], 3804)
    const me = s.generals[ME]
    me.playerId = 'me'
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = ME
    handleUseSkill(s, 'me', { skillId: LVMENG_SP_JIEJIANG })
    handleRespond(s, 'me', { action: 'jiejiang_yes' })
    check('揭江：体力上限 4 → 3', me.maxHp === 3, me.maxHp)
    check('揭江：记下「1 改 2」加成', me.jiejiangBoost === 1, me.jiejiangBoost)
    check('揭江：限定技不可二次发动',
        !!handleUseSkill(s, 'me', { skillId: LVMENG_SP_JIEJIANG })?.error, '未拒绝')
    check('揭江：发动后记入 usedLimitedSkills（与 AI 报价同口径）',
        (me.usedLimitedSkills ?? []).includes(LVMENG_SP_JIEJIANG), (me.usedLimitedSkills ?? []).join(','))
}

{
    // 博图：本回合四种花色齐备 ⇒ 每轮限 1 次；SP吕蒙走独立技能 id
    const s = build(['lvmeng_sp', 'caocao', 'guojia'], ['zhenji', 'simayi', 'xiahoudun'], 3805)
    const me = s.generals[ME]
    me.playerId = 'me'
    me.discardBaseline = []
    for (let i = 0; i < 4; i++) {
        const c = card(`b${i}`, 'slash', suits[i], 7)
        c.discardTurn = s.turnSerial
        s.discard.push(c)
        markCentralCard(s, c)
    }
    const first = maybeLvmengSpBotu(s, me)
    check('博图：四种花色齐备时挂起额外回合询问', first && s.pendingResponseQueue.length === 1, String(first))
    check('博图：SP吕蒙使用独立技能 id（不是界吕蒙的 lvmeng_jie_botu）',
        (s.pendingResponseQueue[0]?.context as any)?.skillId === LVMENG_SP_BOTU,
        (s.pendingResponseQueue[0]?.context as any)?.skillId)
    check('博图：确认前不预先扣减本轮次数', (me.spBotuUses ?? 0) === 0, me.spBotuUses)
    handleRespond(s, 'me', { action: 'confirm' } as any)
    check('博图：确认后才记本轮已发动一次', me.spBotuRound === s.roundSerial && me.spBotuUses === 1,
        `${me.spBotuRound}/${me.spBotuUses} round=${s.roundSerial}`)
    s.pendingResponseQueue.length = 0
    check('博图：同一轮第二次不再触发', maybeLvmengSpBotu(s, me) === false, '')
}

{
    // 博图（SP吕蒙）：点「不发动」不消耗本轮次数，下一回合仍可再问
    const s = build(['lvmeng_sp', 'caocao', 'guojia'], ['zhenji', 'simayi', 'xiahoudun'], 3807)
    const me = s.generals[ME]
    me.playerId = 'me'
    me.discardBaseline = []
    const fillSuits = (tag: string) => {
        for (let i = 0; i < 4; i++) {
            const c = card(`${tag}${i}`, 'slash', suits[i], 7)
            c.discardTurn = s.turnSerial
            s.discard.push(c)
            markCentralCard(s, c)
        }
    }
    fillSuits('bd')
    check('博图：先挂起询问', maybeLvmengSpBotu(s, me) === true, s.pendingResponseQueue.length)
    handleRespond(s, 'me', { action: 'decline' } as any)
    check('博图：放弃不消耗本轮次数', (me.spBotuUses ?? 0) === 0 && (me.spBotuRound ?? -1) !== s.roundSerial,
        `${me.spBotuRound}/${me.spBotuUses}`)
    // 同一轮下一回合重新满足条件 → 仍可询问
    s.turnSerial = (s.turnSerial ?? 0) + 1
    me.skillsUsedThisTurn = []
    fillSuits('be')
    const again = maybeLvmengSpBotu(s, me)
    check('博图：放弃后同一轮下一回合仍可再次询问', again === true, `${again}/${s.pendingResponseQueue.length}`)
}

{
    // 揭江后克己 1→2、博图每轮限 1→2 次
    const s = build(['lvmeng_sp', 'caocao', 'guojia'], ['zhenji', 'simayi', 'xiahoudun'], 3808)
    const me = s.generals[ME]
    me.playerId = 'me'
    me.maxHp = 3; me.hp = 3
    me.jiejiangBoost = 1
    me.hand = [
        card('jj-k1', 'slash', CardSuit.SPADE, 7),
        card('jj-k2', 'dodge', CardSuit.HEART, 8),
        card('jj-k3', 'peach', CardSuit.DIAMOND, 9),
    ]
    s.attackUsedThisTurn = 0
    for (let i = 0; i < 4; i++) s.deck.push(card(`jj-q${i}`, 'dodge', suits[i % 4], 4 + i))
    const handled = maybeLvmengSpKeji(s, me, () => {})
    check('克己（揭江后）：弃牌阶段入口仍询问', handled && s.pendingResponseQueue.length === 1,
        `${handled}/${s.pendingResponseQueue.length}`)
    handleRespond(s, 'me', { action: 'keji_yes' } as any)
    const pickCtx = s.pendingResponseQueue[0]?.context as any
    check('克己（揭江后）：需弃 2 张并交由玩家选牌',
        pickCtx?.skillId === `${LVMENG_SP_KEJI}_pick`
        && (pickCtx?.count === 2 || pickCtx?.lvmeng_sp_keji_pickCount === 2),
        `${pickCtx?.skillId}/${pickCtx?.count}/${pickCtx?.lvmeng_sp_keji_pickCount}`)
    handleRespond(s, 'me', { cardIds: ['jj-k1', 'jj-k2'] } as any)
    check('克己（揭江后）：弃 2 张并摸 2 张（3 → 3）',
        me.hand.length === 3 && !me.hand.some(c => c.id === 'jj-k1' || c.id === 'jj-k2'),
        me.hand.map(c => c.id))

    // 博图：同一轮可发动两次，第三次才被轮限挡住
    me.skillsUsedThisTurn = []
    me.spBotuRound = undefined
    me.spBotuUses = undefined
    s.roundSerial = 5
    s.pendingResponseQueue = []
    const fill = (tag: string) => {
        for (let i = 0; i < 4; i++) {
            const c = card(`${tag}${i}`, 'slash', suits[i], 7 + i)
            c.discardTurn = s.turnSerial
            s.discard.push(c)
            markCentralCard(s, c)
        }
    }
    fill('bg1')
    check('博图（揭江后）：第一回合可发动', maybeLvmengSpBotu(s, me) === true, s.pendingResponseQueue.length)
    handleRespond(s, 'me', { action: 'confirm' } as any)
    check('博图（揭江后）：第一次计数为 1', me.spBotuUses === 1, me.spBotuUses)
    s.turnSerial = (s.turnSerial ?? 0) + 1
    s.roundSerial = 5
    me.skillsUsedThisTurn = []
    fill('bg2')
    check('博图（揭江后）：同一轮第二回合仍可发动（上限 2）',
        maybeLvmengSpBotu(s, me) === true, `${me.spBotuUses}/${s.pendingResponseQueue.length}`)
    handleRespond(s, 'me', { action: 'confirm' } as any)
    check('博图（揭江后）：第二次计数为 2', me.spBotuUses === 2, me.spBotuUses)
    s.turnSerial = (s.turnSerial ?? 0) + 1
    s.roundSerial = 5
    me.skillsUsedThisTurn = []
    fill('bg3')
    check('博图（揭江后）：同一轮第三次被轮限挡住',
        maybeLvmengSpBotu(s, me) === false, `uses=${me.spBotuUses} round=${s.roundSerial}/${me.spBotuRound}`)
}

{
    // 博图条件：只有三种花色时不触发
    const s = build(['lvmeng_sp', 'caocao', 'guojia'], ['zhenji', 'simayi', 'xiahoudun'], 3806)
    const me = s.generals[ME]
    me.discardBaseline = []
    for (let i = 0; i < 3; i++) {
        const c = card(`c${i}`, 'slash', suits[i], 7)
        c.discardTurn = s.turnSerial
        s.discard.push(c)
    }
    check('博图：花色不足四种时不触发', maybeLvmengSpBotu(s, me) === false, '')
}

{
    // AI 侧接线：外报价（候选）+ 内应答（只认「摸」）。两边缺一，探针就是零触发。
    // 修复前 SP孙权 在逐将探针 2 局里【制衡】×0：分数表给了 16 分，但没人为它报价。
    const s = build(['caocao', 'zhenji', 'xiahoudun'], ['sunquan_sp', 'guojia', 'huatuo'], 3818)
    const ai = s.generals[0]
    ai.hand = [card('spz1', 'slash', CardSuit.SPADE, 6), card('spz2', 'dodge', CardSuit.HEART, 7)]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    for (let i = 0; i < 5; i++) {
        const c = card(`spzd${i}`, 'slash', suits[i % 4], 6 + i)
        c.discardTurn = s.turnSerial
        s.discard.push(c)
        markCentralCard(s, c)
    }
    const spKeys = listPlayOptions(s, AI_PLAYER_ID).map((o) => o.key)
    check('制衡（AI）本回合弃牌堆多于手牌时进入出牌候选',
        spKeys.some((k) => k.includes('sunquan_sp_zhiheng')), spKeys)
    check('制衡（AI）内层有「摸至」时只选摸、不选纯丢牌',
        pickSkillOption(s, undefined, AI_PLAYER_ID, 'sunquan_sp_zhiheng_use', [
            { action: 'zhiheng_down', label: '弃置3张牌，手牌数弃至2' },
            { action: 'zhiheng_up', label: '摸3张牌，手牌数摸至5' },
            { action: 'decline', label: '不发动' },
        ], {}) === 'zhiheng_up')
}

finishChecks('乱斗池新技能')
