/**
 * 吴懿（第四十二批改版）：奔袭 / 识变。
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

const setup = (seed: number) => {
    const s = build(['wuyi', 'huatuo', 'zhangfei'], ['sunquan', 'machao', 'lvmeng_jie'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 13
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.roundState = { ...(s.roundState as any), roundNumber: 2 }
    return { s, wy: s.generals[3], neighbour: s.generals[2], foe: s.generals[0] }
}

{
    const def = getGeneralById('wuyi')!
    check('吴懿：体力上限4、势力蜀', def?.maxHp === 4 && def?.kingdom === 'shu', `${def?.maxHp}/${def?.kingdom}`)
    check('吴懿：两个技能为奔袭/识变', def?.skills.map(s => s.id).join(',') === ['wuyi_benxi', 'wuyi_shibian'].join(','),
        def?.skills.map(s => s.id))
    check('吴懿在乱斗池', BRAWL_POOL_IDS.includes('wuyi'))
}

{
    const { s, wy } = setup(9701)
    maybeWuyiShibian(s, wy)
    const ask = s.pendingResponseQueue[0]
    check('奔袭：轮开始时询问', ask?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && (ask.context as any)?.skillId === 'wuyi_benxi_ask', queue(s))
    handleRespond(s, wy.playerId, { action: 'execute' } as any)
    const pick = s.pendingResponseQueue[0]
    check('奔袭：进入选角色', pick?.type === ResponseType.SKILL_CHOOSE_TARGET
        && (pick.context as any)?.skillId === 'wuyi_benxi_target', queue(s))
    handleRespond(s, wy.playerId, { targetIndex: 4 } as any)
    check('奔袭：记住同伴下标', wy.shibianAllyIndex === 4, wy.shibianAllyIndex)
    check('奔袭：记住本轮轮次', wy.shibianRound === currentRound(s), wy.shibianRound)
    s.pendingResponseQueue = []
    maybeWuyiShibian(s, wy)
    check('奔袭：同一轮不再重复询问', s.pendingResponseQueue.length === 0, queue(s))
}

{
    const { s, wy, foe } = setup(9702)
    wy.shibianAllyIndex = 4
    wy.shibianRound = currentRound(s)
    s.generals[4].equip[EquipSlot.WEAPON] = longWeapon('wy-wq') as any
    check('奔袭①：远处目标本不在吴懿的攻击范围', !wuyiShibianCovers(s, wy, wy))
    check('奔袭①：同伴攻击范围内即视为自己的攻击范围', wuyiShibianCovers(s, wy, foe), s.generals[4].equip.weapon?.name)
    wy.hand = [slash('wy-s1')]
    const r = handleUseCard(s, wy.playerId, { cardId: 'wy-s1', targetIndices: [0] } as any)
    check('奔袭①：超距【杀】因此可以用出', !r || !(r as any).error, r)
}

{
    const { s, wy } = setup(9703)
    wy.shibianAllyIndex = 4
    wy.shibianRound = currentRound(s)
    s.generals[4].equip[EquipSlot.WEAPON] = longWeapon('wy-wq2') as any
    wy.hand = [slash('wy-s2')]
    const one = handleUseCard(s, wy.playerId, { cardId: 'wy-s2', targetIndices: [0, 5] } as any)
    check('奔袭②：可以额外指定一名目标（两人都在范围内）', !one || !(one as any).error, one)
}

{
    const { s, wy, foe } = setup(9706)
    wy.shibianAllyIndex = 4
    wy.shibianRound = currentRound(s)
    foe.hand = [slash('wy-foe1')]
    wy.hand = [card('wy-dj', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: TrickType.INSTANT })]
    const r1 = handleUseCard(s, wy.playerId, { cardId: 'wy-dj', targetIndices: [0] } as any)
    const ask = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'wuyi_shibian_extra')
    check('奔袭②：普通锦囊额外指定目标时询问', !!ask, `${queue(s)} / err=${JSON.stringify(r1)}`)
    check('奔袭②：候选只含同伴攻击范围内的其他角色',
        JSON.stringify((ask?.context as any)?.candidateIndices ?? []) === JSON.stringify([5]),
        `${JSON.stringify((ask?.context as any)?.candidateIndices)}`)
    handleRespond(s, wy.playerId, { action: 'decline' } as any)
    check('奔袭②：放弃时不排额外结算',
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
    handleRespond(s, wy.playerId, { targetIndex: 5 } as any)
    check('奔袭②：选定后排入「额外目标单独结算」',
        s.pendingResponseQueue.some(p => (p.context as any)?.skillId === 'wuyi_shibian_extra_resolve'
            && (p.context as any)?.wuyi_extra_targetIndex === 5), queue(s))
    for (let i = 0; i < 4; i++) processAutoExecutePending(s)
    const settleLogs = s.log.map((l: any) => String(l.text ?? l.message ?? ''))
        .filter(t => t.includes('过河拆桥'))
    check('奔袭②：额外目标单独走完整段结算', settleLogs.length === 2, settleLogs.join(' | '))
}

{
    const { s, wy, neighbour } = setup(9704)
    s.activeGeneralIndex = 2
    neighbour.hand = [slash('wy-s3')]
    s.deck = [slash('wy-draw1')]
    const handBefore = wy.hand.length
    handleUseCard(s, neighbour.playerId, { cardId: 'wy-s3', targetIndices: [1] } as any)
    const ask = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'wuyi_shibian_copy')
    check('识变：距离1以内角色使用【杀】结算结束后询问', !!ask, queue(s))
    if (ask) s.pendingResponseQueue = [ask]
    handleRespond(s, wy.playerId, { action: 'confirm' } as any)
    check('识变：摸一张', wy.hand.length === handBefore + 1, `${handBefore}→${wy.hand.length}`)
    const useAsk = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'wuyi_shibian_copy_use')
    check('识变：摸完后问是否视为使用此牌', !!useAsk, queue(s))
}

{
    const { s, wy } = setup(9708)
    const far = s.generals[0]
    s.activeGeneralIndex = 0
    far.hand = [slash('wy-s5')]
    handleUseCard(s, far.playerId, { cardId: 'wy-s5', targetIndices: [1] } as any)
    const ask = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'wuyi_shibian_copy')
    check('识变：距离1以外的角色用牌不触发', !ask, queue(s))
    void wy
}

{
    const { s, wy } = setup(9709)
    s.activeGeneralIndex = 3
    wy.hand = [slash('wy-s6')]
    handleUseCard(s, wy.playerId, { cardId: 'wy-s6', targetIndices: [1] } as any)
    const first = s.pendingResponseQueue.find(p => (p.context as any)?.skillId === 'wuyi_shibian_copy')
    check('识变：自己使用【杀】同样触发', !!first, queue(s))
    s.pendingResponseQueue = []
    wy.hand = [slash('wy-s7')]
    handleUseCard(s, wy.playerId, { cardId: 'wy-s7', targetIndices: [1] } as any)
    check('识变：每回合首次之后不再触发',
        !s.pendingResponseQueue.some(p => (p.context as any)?.skillId === 'wuyi_shibian_copy'), queue(s))
}

finishChecks('吴懿·奔袭/识变')
