/**
 * 吴懿 · 识变 / 庇部（第二十九批，2026-12-14）。
 *
 * 覆盖：定义与池成员；识变按轮询问并记住同伴；识变①让「同伴攻击范围内」的角色进入自己的攻击范围；
 * 识变②把可指定目标数 +1；庇部①在上家/下家唯一指到自己时问「摸一张并改目标」；
 * 庇部②在上家/下家用牌后问「摸一张，然后视为使用此牌」。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, ResponseType, TrickCardName, TrickType, TurnPhase } from 'sgsoffline-shared'
import { handleRespond, handleUseCard, processAutoExecutePending } from '../../src/engine/game-actions'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { currentRound } from '../../src/engine/game-actions/base'
import { maybeWuyiShibian, wuyiShibianCovers } from '../../src/engine/game-actions/wuyi-skills'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'

const slash = (id: string, suit: CardSuit = CardSuit.SPADE, value = 7) =>
    card(id, BasicCardName.ATTACK, suit, value)
const longWeapon = (id: string) => card(id, 'qinglong_daodao' as any, CardSuit.SPADE, 6,
    CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 3 })

/** 吴懿在 generals[3]；generals[2] 是他的上家（按存活顺序） */
const setup = (seed: number) => {
    const s = build(['wuyi', 'huatuo', 'zhangfei'], ['sunquan', 'machao', 'lvmeng_jie'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 13
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.roundState = { ...(s.roundState as any), roundNumber: 2 }
    return { s, wy: s.generals[3], neighbour: s.generals[2], foe: s.generals[0] }
}

// ── ①：定义与池成员 ────────────────────────────────────────
{
    const def = getGeneralById('wuyi')!
    check('吴懿：体力上限4、势力蜀', def?.maxHp === 4 && def?.kingdom === 'shu', `${def?.maxHp}/${def?.kingdom}`)
    check('吴懿：两个技能', def?.skills.map(s => s.id).join(',') === 'wuyi_shibian,wuyi_pibu',
        def?.skills.map(s => s.id))
    check('吴懿在乱斗池', BRAWL_POOL_IDS.includes('wuyi'))
}

// ── ②：识变按轮询问 → 选同伴 → 记住本轮 ────────────────────
{
    const { s, wy } = setup(9701)
    maybeWuyiShibian(s, wy)
    const ask = s.pendingResponseQueue[0]
    check('识变：轮开始时询问', ask?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && (ask.context as any)?.skillId === 'wuyi_shibian_ask', queue(s))
    handleRespond(s, wy.playerId, { action: 'execute' } as any)
    const pick = s.pendingResponseQueue[0]
    check('识变：进入选角色', pick?.type === ResponseType.SKILL_CHOOSE_TARGET
        && (pick.context as any)?.skillId === 'wuyi_shibian_target', queue(s))
    handleRespond(s, wy.playerId, { targetIndex: 4 } as any)
    check('识变：记住同伴下标', wy.shibianAllyIndex === 4, wy.shibianAllyIndex)
    check('识变：记住本轮轮次', wy.shibianRound === currentRound(s), wy.shibianRound)
    s.pendingResponseQueue = []
    maybeWuyiShibian(s, wy)
    check('识变：同一轮不再重复询问', s.pendingResponseQueue.length === 0, queue(s))
}

// ── ③：识变① —— 同伴攻击范围内 = 自己攻击范围内 ────────────
{
    const { s, wy, foe } = setup(9702)
    wy.shibianAllyIndex = 4
    wy.shibianRound = currentRound(s)
    // 同伴（generals[4]）拿长武器，攻击范围 3；吴懿自己只有 1
    s.generals[4].equip[EquipSlot.WEAPON] = longWeapon('wy-wq') as any
    check('识变①：远处目标本不在吴懿的攻击范围', !wuyiShibianCovers(s, wy, wy))
    check('识变①：同伴攻击范围内即视为自己的攻击范围', wuyiShibianCovers(s, wy, foe), s.generals[4].equip.weapon?.name)
    wy.hand = [slash('wy-s1')]
    const r = handleUseCard(s, wy.playerId, { cardId: 'wy-s1', targetIndices: [0] } as any)
    check('识变①：超距【杀】因此可以用出', !r || !(r as any).error, r)
}

// ── ④：识变② —— 可指定目标数 +1 ────────────────────────────
{
    const { s, wy } = setup(9703)
    wy.shibianAllyIndex = 4
    wy.shibianRound = currentRound(s)
    s.generals[4].equip[EquipSlot.WEAPON] = longWeapon('wy-wq2') as any
    wy.hand = [slash('wy-s2')]
    const one = handleUseCard(s, wy.playerId, { cardId: 'wy-s2', targetIndices: [0, 5] } as any)
    check('识变②：可以额外指定一名目标（两人都在范围内）', !one || !(one as any).error, one)
}

// ── ④b：识变② —— 普通锦囊也能额外指定同伴范围内的角色 ──────
{
    const { s, wy, foe } = setup(9706)
    wy.shibianAllyIndex = 4
    wy.shibianRound = currentRound(s)
    // 不给同伴装武器：攻击范围 1，只有相邻座次的 generals[5] 落在范围内
    foe.hand = [slash('wy-foe1')]
    wy.hand = [card('wy-dj', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: TrickType.INSTANT })]
    const r1 = handleUseCard(s, wy.playerId, { cardId: 'wy-dj', targetIndices: [0] } as any)
    const ask = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'wuyi_shibian_extra')
    check('识变②：普通锦囊额外指定目标时询问', !!ask, `${queue(s)} / err=${JSON.stringify(r1)}`)
    check('识变②：候选只含同伴攻击范围内的其他角色',
        JSON.stringify((ask?.context as any)?.candidateIndices ?? []) === JSON.stringify([5]),
        `${JSON.stringify((ask?.context as any)?.candidateIndices)} hands=${s.generals.map(g => g.hand.length).join(',')}`)
    handleRespond(s, wy.playerId, { action: 'decline' } as any)
    check('识变②：放弃时不排额外结算',
        !s.pendingResponseQueue.some(p => (p.context as any)?.skillId === 'wuyi_shibian_extra_resolve'), queue(s))
}
{
    const { s, wy, foe } = setup(9707)
    wy.shibianAllyIndex = 4
    wy.shibianRound = currentRound(s)
    foe.hand = [slash('wy-foe2')]
    s.generals[5].hand = [slash('wy-extra-target')]
    wy.hand = [card('wy-dj2', TrickCardName.DISMANTLE, CardSuit.SPADE, 4, CardCategory.TRICK, { trickType: TrickType.INSTANT })]
    handleUseCard(s, wy.playerId, { cardId: 'wy-dj2', targetIndices: [0] } as any)
    check('识变②：选人前先问', !!s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'wuyi_shibian_extra'), queue(s))
    handleRespond(s, wy.playerId, { targetIndex: 5 } as any)
    check('识变②：选定后排入「额外目标单独结算」',
        s.pendingResponseQueue.some(p => (p.context as any)?.skillId === 'wuyi_shibian_extra_resolve'
            && (p.context as any)?.wuyi_extra_targetIndex === 5), queue(s))
    for (let i = 0; i < 4; i++) processAutoExecutePending(s)
    const settleLogs = s.log.map((l: any) => String(l.text ?? l.message ?? ''))
        .filter(t => t.includes('过河拆桥') && t.includes('询问无懈可击'))
    check('识变②：额外目标单独走完整段结算（原目标 + 额外目标各一次无懈窗口）',
        settleLogs.length === 2, settleLogs.join(' | '))
}

// ── ⑤：庇部① —— 上家唯一指到自己 → 摸一张并改目标 ──────────
{
    const { s, wy, neighbour } = setup(9704)
    s.activeGeneralIndex = 2
    neighbour.hand = [slash('wy-s3')]
    const handBefore = wy.hand.length
    s.deck = [slash('wy-draw1')]
    handleUseCard(s, neighbour.playerId, { cardId: 'wy-s3', targetIndices: [3] } as any)
    const ask = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'wuyi_pibu_redirect')
    check('庇部①：上家指到自己时询问', !!ask, queue(s))
    handleRespond(s, wy.playerId, { action: 'confirm' } as any)
    check('庇部①：先摸一张', wy.hand.length === handBefore + 1, `${handBefore}→${wy.hand.length}`)
}

// ── ⑥：庇部② —— 上家/下家用牌后摸一张 ─────────────────────
{
    const { s, wy, neighbour } = setup(9705)
    s.activeGeneralIndex = 2
    neighbour.hand = [slash('wy-s4')]
    s.deck = [slash('wy-draw2')]
    const handBefore = wy.hand.length
    handleUseCard(s, neighbour.playerId, { cardId: 'wy-s4', targetIndices: [1] } as any)
    const ask = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'wuyi_pibu_copy')
    check('庇部②：上家用牌后询问摸牌', !!ask, queue(s))
    // 目标还没出【闪】，队列里压着 DODGE；这里只留庇部那条询问，单独验它
    if (ask) s.pendingResponseQueue = [ask]
    handleRespond(s, wy.playerId, { action: 'confirm' } as any)
    check('庇部②：摸一张', wy.hand.length === handBefore + 1, `${handBefore}→${wy.hand.length}`)
    const useAsk = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'wuyi_pibu_copy_use')
    check('庇部②：摸完后问是否视为使用此牌', !!useAsk, queue(s))
}

// ── ⑦：庇部 —— 不是上家/下家时不触发 ──────────────────────
{
    const { s, wy } = setup(9706)
    const far = s.generals[0]
    s.activeGeneralIndex = 0
    far.hand = [slash('wy-s5')]
    handleUseCard(s, far.playerId, { cardId: 'wy-s5', targetIndices: [3] } as any)
    const ask = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'wuyi_pibu_redirect')
    check('庇部：非上家/下家用牌不触发', !ask, queue(s))
    void wy
}

finishChecks('吴懿·识变/庇部')