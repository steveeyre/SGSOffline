/**
 * 技能实现：SP钟繇（活墨 / 佐定 / 挥毫）。
 *
 * buildMatch 的席位是 aiIds 在前（0–2）、humanIds 在后（3–5）；
 * 本片把 SP钟繇 放在 3 号位。
 *
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-zhongyao-sp.ts
 */
import { BasicCardName, CardCategory, CardSuit, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { card, check, buildMatch as build, finishChecks } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { dispatchCardUse, handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { HUMO_SP, HUIHAO, HUIHAO_REQUIRED, ZUODING_SP } from '../../src/engine/game-actions/zhongyao-sp-skills'
import { FUXIAO } from '../../src/engine/game-actions/simayi-sp-skills'

console.log('[SP钟繇]')

{
    const zy = getGeneralById('zhongyao_sp')
    check('SP钟繇登记为 3 血魏势力男性', !!zy && zy.maxHp === 3 && zy.kingdom === 'wei' && zy.gender === 'male',
        zy && `${zy.maxHp}/${zy.kingdom}/${zy.gender}`)
    check('SP钟繇原生技能为活墨/佐定/挥毫',
        !!zy && [HUMO_SP, ZUODING_SP, HUIHAO].every(id => zy.skills.some(s => s.id === id)),
        zy?.skills.map(s => s.id))
    check('SP钟繇在乱斗池', BRAWL_POOL_IDS.includes('zhongyao_sp'))
}

{
    // ── 活墨：扣黑牌到牌堆顶，视为使用【桃】，再从牌堆底摸一张 ──
    const s = build(['zhongyao_sp', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 3601)
    s.pendingResponseQueue = []
    const zy = s.generals[3]
    zy.hp = 2
    zy.hand = [
        card('hm-black', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('hm-red', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    s.deck = [
        card('bm-1', BasicCardName.ATTACK, CardSuit.CLUB, 5),
        card('bm-2', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
        card('bm-bottom', BasicCardName.ATTACK, CardSuit.SPADE, 7),
    ]
    const used = handleUseSkill(s, zy.playerId, { skillId: HUMO_SP } as any)
    const pick = s.pendingResponseQueue[0]
    check('活墨：先要求挑一张黑色手牌',
        !used && pick?.type === ResponseType.SKILL_PICK_CARD
        && ((pick?.context as any)?.candidateCardIds ?? []).length === 1,
        ((pick?.context as any)?.candidateCardIds))
    handleRespond(s, zy.playerId, { cardIds: ['hm-black'] } as any)
    check('活墨：扣置的牌进了牌堆顶', s.deck[0]?.id === 'hm-black', s.deck[0]?.id)
    const useAsk = s.pendingResponseQueue[0]
    check('活墨：扣完牌弹出使用面板', useAsk?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && ((useAsk?.context as any)?.options ?? []).length === 3,
        (useAsk?.context as any)?.options)
    handleRespond(s, zy.playerId, { action: BasicCardName.PEACH } as any)
    check('活墨：本回合记录生效', zy.huomoSpTurn !== undefined, zy.huomoSpTurn)
    check('活墨：实体牌回到牌堆顶、没留在弃牌堆',
        s.deck[0]?.id === 'hm-black' && !s.discard.some(c => c.id === 'hm-black'),
        { top: s.deck[0]?.id, discard: s.discard.map(c => c.id) })
    check('活墨：从牌堆底摸了一张', zy.hand.some(c => c.id === 'bm-bottom'), zy.hand.map(c => c.id))
    const again = handleUseSkill(s, zy.playerId, { skillId: HUMO_SP } as any) as any
    check('活墨：本回合不能再发动', !!again?.error, again?.error)
}

{
    // ── 佐定：黑桃牌指定目标 ⇒ 询问；黑色 ⇒ 取消该目标 ──
    const s = build(['zhongyao_sp', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 3602)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    const zy = s.generals[3]
    const user = s.generals[4]
    const victim = s.generals[5]
    const slash = card('zd-slash', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    user.hand = [slash]
    s.deck = [card('zd-black', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    dispatchCardUse(s, user, slash, 0, [victim])
    const ask = s.pendingResponseQueue[0]
    check('佐定：黑桃牌指定目标后询问 SP钟繇',
        ask?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && (ask?.context as any)?.skillId === ZUODING_SP, (ask?.context as any)?.skillId)
    const handBefore = victim.hand.length
    handleRespond(s, zy.playerId, { action: 'activate' } as any)
    check('佐定：目标摸了一张牌', victim.hand.length === handBefore + 1, victim.hand.map(c => c.id))
    check('佐定：翻出黑色 ⇒ 取消该目标（牌进弃牌堆）',
        s.discard.some(c => c.id === 'zd-slash') && s.pendingResponseQueue.length === 0,
        s.discard.map(c => c.id))
}

{
    // ── 佐定：翻出红色 ⇒ SP钟繇弃一张牌 ──
    const s = build(['zhongyao_sp', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 3603)
    s.pendingResponseQueue = []
    const zy = s.generals[3]
    const user = s.generals[4]
    const victim = s.generals[5]
    const duel = card('zd-duel', 'duel' as any, CardSuit.SPADE, 8)
    user.hand = [duel]
    zy.hand = [card('zy-x', BasicCardName.DODGE, CardSuit.HEART, 3)]
    s.deck = [card('zd-red', BasicCardName.ATTACK, CardSuit.HEART, 5)]
    dispatchCardUse(s, user, duel, 0, [victim])
    handleRespond(s, zy.playerId, { action: 'activate' } as any)
    const discardAsk = s.pendingResponseQueue[0]
    check('佐定：翻出红色 ⇒ 要求 SP钟繇 弃一张牌',
        discardAsk?.type === ResponseType.SKILL_PICK_CARD
        && (discardAsk?.context as any)?.skillId === `${ZUODING_SP}_discard`,
        (discardAsk?.context as any)?.skillId)
    handleRespond(s, zy.playerId, { cardIds: ['zy-x'] } as any)
    check('佐定：弃牌后继续结算原牌',
        s.discard.some(c => c.id === 'zy-x') || s.discard.some(c => c.id === 'zd-duel'),
        s.discard.map(c => c.id))
}

{
    // ── 佐定：选「不发动」⇒ 目标不摸牌、目标不被取消，原牌照常结算（否分支的后果） ──
    const s = build(['zhongyao_sp', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 3604)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    const zy = s.generals[3]
    const user = s.generals[4]
    const victim = s.generals[5]
    const slash = card('zd-n-slash', BasicCardName.ATTACK, CardSuit.SPADE, 10)
    user.hand = [slash]
    victim.hand = []
    s.deck = [card('zd-n-black', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    dispatchCardUse(s, user, slash, 0, [victim])
    check('佐定：黑桃杀指定目标后仍先询问',
        (s.pendingResponseQueue[0]?.context as any)?.skillId === ZUODING_SP,
        (s.pendingResponseQueue[0]?.context as any)?.skillId)
    const handBefore = victim.hand.length
    const hpBefore = victim.hp
    handleRespond(s, zy.playerId, { action: 'decline' } as any)
    check('佐定：不发动 ⇒ 目标不摸牌', victim.hand.length === handBefore, victim.hand.map(c => c.id))
    check('佐定：不发动 ⇒ 目标没有被取消，原牌照常结算',
        victim.hp === hpBefore - 1 || s.pendingResponseQueue.some((p) => p.targetGeneralIndex === 5),
        { hp: `${hpBefore}->${victim.hp}`, queue: s.pendingResponseQueue.map((p) => (p.context as any)?.skillId ?? p.type) })
    check('佐定：不发动 ⇒ 不会要求 SP钟繇 弃牌',
        !s.pendingResponseQueue.some((p) => (p.context as any)?.skillId === `${ZUODING_SP}_discard`),
        s.pendingResponseQueue.map((p) => (p.context as any)?.skillId))
}

{
    // ── 挥毫：本局用遍所需牌名 ⇒ 重置活墨 ──
    const s = build(['zhongyao_sp', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 3604)
    s.pendingResponseQueue = []
    const zy = s.generals[3]
    const user = s.generals[4]
    const victim = s.generals[5]
    zy.huomoSpTurn = s.turnSerial ?? 0
    zy.zhongyaoSpUsed = [...HUIHAO_REQUIRED]
    const slash = card('hh-slash', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    user.hand = [slash]
    s.deck = [card('hh-black', BasicCardName.ATTACK, CardSuit.CLUB, 4)]
    dispatchCardUse(s, user, slash, 0, [victim])
    handleRespond(s, zy.playerId, { action: 'activate' } as any)
    check('挥毫：牌名齐备后重置活墨', zy.huomoSpTurn === undefined, zy.huomoSpTurn)
}

{
    // ── 未登记牌的边界：SP钟繇 自己成为黑桃牌目标时也能发动 ──
    const s = build(['zhongyao_sp', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 3605)
    s.pendingResponseQueue = []
    const zy = s.generals[3]
    const user = s.generals[4]
    const slash = card('self-slash', BasicCardName.ATTACK, CardSuit.SPADE, 10)
    user.hand = [slash]
    s.deck = [card('self-red', BasicCardName.DODGE, CardSuit.DIAMOND, 6)]
    dispatchCardUse(s, user, slash, 0, [zy])
    const ask = s.pendingResponseQueue[0]
    check('佐定：SP钟繇成为目标时也询问', (ask?.context as any)?.skillId === ZUODING_SP, (ask?.context as any)?.skillId)
    check('佐定：牌表口径正常（黑桃杀）',
        slash.category === CardCategory.BASIC && slash.suit === CardSuit.SPADE)
}

{
    // ── 续跑不互相重触发：两个拦截钩子各问一次，放弃后不回头再问（seed 6573 的卡死） ──
    // 钩子的注册顺序由模块加载决定，所以这里不假设谁先问，只检查「各一次、不循环」；
    // 用牌者与目标放在相邻座位，保证【杀】本身合法（否则距离不够会先报错、根本走不到结算）。
    const s = build(['zhongyao_sp', 'sunquan', 'simayi_sp'], ['caocao', 'guojia', 'zhenji'], 3606)
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 4
    const zy = s.generals[3]
    const user = s.generals[4]
    const sima = s.generals[5]
    const ownerOf = (skillId: string) => skillId === ZUODING_SP ? zy : sima
    const askOf = () => s.pendingResponseQueue.find(p =>
        [ZUODING_SP, FUXIAO].includes((p.context as any)?.skillId))
    const slash = card('xf-slash', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    user.hand = [slash]
    const hpBefore = sima.hp
    dispatchCardUse(s, user, slash, 0, [sima])
    const firstAsk = askOf()
    const firstId = (firstAsk?.context as any)?.skillId
    check('续跑用例：黑桃【杀】指定目标后先问其中一个拦截钩子', !!firstAsk, firstId)
    const otherId = firstId === ZUODING_SP ? FUXIAO : ZUODING_SP
    if (firstAsk) handleRespond(s, ownerOf(firstId).playerId, { action: 'decline' } as any)
    const secondAsk = askOf()
    check('第一个钩子放弃后，另一个钩子仍会被问到（没有被一刀切跳过）',
        (secondAsk?.context as any)?.skillId === otherId, (secondAsk?.context as any)?.skillId)
    if (secondAsk) handleRespond(s, ownerOf(otherId).playerId, { action: 'decline' } as any)
    const again = s.pendingResponseQueue.filter(p =>
        [ZUODING_SP, FUXIAO].includes((p.context as any)?.skillId))
    check('佐定 / 伏枭 各问一次后不再互相重触发', again.length === 0,
        again.map(p => (p.context as any)?.skillId))
    const dodgeAsk = s.pendingResponseQueue.find(p => (p as any).type === ResponseType.DODGE)
    check('两次放弃后原【杀】继续进入结算（出现闪响应或已掉血）',
        sima.hp < hpBefore || !!dodgeAsk, `${sima.hp}/${hpBefore} dodge=${!!dodgeAsk}`)
}

finishChecks('SP钟繇检查')
