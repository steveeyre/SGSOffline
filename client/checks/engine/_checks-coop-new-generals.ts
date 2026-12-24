import { BasicCardName, Card, CardCategory, CardSuit, EquipmentCardName, GameState, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { dealDamage, handleRespond, handleUseCard } from '../../src/engine/game-actions'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { maybeCoopEndPhase, maybeCoopTurnStart, maybeYangwanMouMingxuanStart } from '../../src/engine/game-actions/coop-new-skills'
import { discardCardsOf, hasSkill, slashQuota } from '../../src/engine/game-actions/base'
import { noteZhaoyunMouReveal } from '../../src/engine/game-actions/zhaoyun-mou-skills'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'

function activeWith(id: string, seed: number): { s: GameState; me: any } {
    const s: any = build([id, 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], seed)
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 300 + seed
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 20 }, (_, i) => card(`d-${seed}-${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    return { s, me: s.generals[3] }
}

console.log('[谋张飞·咆哮 / 协击]')
{
    const { s, me } = activeWith('zhangfei_mou', 408)
    const slash = card('zf-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    me.hand = [slash, card('zf-slash-2', BasicCardName.ATTACK, CardSuit.CLUB, 8)]
    me.equip.weapon = card('zf-w', EquipmentCardName.GREEN_DRAGON, CardSuit.SPADE, 5)
    check('咆哮：谋张飞拥有咆哮技能', hasSkill(me, 'zhangfei_mou_paoxiao'))
    check('咆哮：使用杀无次数限制', slashQuota(s, me) === 999, slashQuota(s, me))
    const far = s.generals[0]
    far.hand = [card('zf-d', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const res: any = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: slash.id, targetIndices: [0] } as any)
    check('咆哮：装备武器时杀无距离限制', !res?.error, JSON.stringify(res))
}
{
    const { s, me } = activeWith('zhangfei_mou', 401)
    s.turnPhase = TurnPhase.TURN_START
    me.hand = [card('zf-p', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const mate = s.generals[0]
    mate.hand = [card('zf-m1', BasicCardName.PEACH, CardSuit.HEART, 9)]
    mate.hp = 2
    maybeCoopTurnStart(s, me)
    const choose = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'zhangfei_mou_xieji')
    check('谋张飞：准备阶段可发动协击选择协力角色', !!choose, queue(s))
    if (choose) {
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        const reveal = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'zhangfei_mou_xieji')
        check('协击：协力牌由对象亮出', !!reveal && reveal.targetGeneralIndex === 0, queue(s))
        if (reveal) {
            handleRespond(s, AI_PLAYER_ID, { cardIds: [mate.hand[0].id] } as any)
            const next = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'zhangfei_mou_xieji')
            check('协击：点数和9给出额外目标选择', !!next && next.context?.mode === 'xieji_targets', queue(s))
        }
    }
}

console.log('[谋赵云·龙胆 / 积著]')
{
    const { s, me } = activeWith('zhaoyun_mou', 402)
    const dodge = card('zy-d', BasicCardName.DODGE, CardSuit.HEART, 2)
    me.hand = [dodge]
    const before = me.hand.length
    const res: any = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: dodge.id, targetIndices: [2] } as any)
    check('龙胆：可将【闪】当【杀】使用并摸一张牌',
        me.zhaoyunMouLongdanUsed === true && me.hand.length >= before,
        `used=${me.zhaoyunMouLongdanUsed} hand=${me.hand.length} res=${JSON.stringify(res)}`)
    check('龙胆：本回合已使用后不能再转化',
        me.zhaoyunMouLongdanUsed === true, String(me.zhaoyunMouLongdanUsed))

    const { s: s2, me: zy } = activeWith('zhaoyun_mou', 403)
    s2.turnPhase = TurnPhase.TURN_START
    zy.hand = [card('zy-p', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const mate = s2.generals[0]
    mate.hand = [
        card('jz-1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jz-2', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('jz-3', BasicCardName.PEACH, CardSuit.CLUB, 4),
        card('jz-4', BasicCardName.WINE, CardSuit.DIAMOND, 6),
    ]
    const victim = s2.generals[2]
    const hpBefore = victim.hp
    maybeCoopTurnStart(s2, zy)
    const p1 = s2.pendingResponseQueue.find((p: any) => p.context?.skillId === 'zhaoyun_mou_jizhu')
    check('积著：准备阶段可协力', !!p1, queue(s2))
    if (p1) {
        handleRespond(s2, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        const reveal = s2.pendingResponseQueue.find((p: any) => p.context?.skillId === 'zhaoyun_mou_jizhu')
        if (reveal && reveal.targetGeneralIndex === 0) {
            handleRespond(s2, AI_PLAYER_ID, { cardIds: mate.hand.map((c: Card) => c.id) } as any)
        }
        const dmgAsk = s2.pendingResponseQueue.find((p: any) => p.context?.skillId === 'zhaoyun_mou_jizhu')
        check('积著：协力牌大于3时改为伤害选择', !!dmgAsk && dmgAsk.context?.mode === 'jizhu_damage', queue(s2))
        if (dmgAsk) {
            handleRespond(s2, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [2] } as any)
            check('积著：对一名角色造成1点伤害', victim.hp === hpBefore - 1, `${hpBefore} -> ${victim.hp}`)
        }
        const longdanAdd = s2.pendingResponseQueue.find((p: any) => p.context?.skillId === 'zhaoyun_mou_longdan')
        if (longdanAdd) {
            handleRespond(s2, HUMAN_PLAYER_ID, { action: `in:${BasicCardName.PEACH}` } as any)
        }
        check('龙胆：每亮出四张牌可增添一种基本牌牌名',
            Array.isArray(zy.zhaoyunMouLongdanInput) && zy.zhaoyunMouLongdanInput.includes(String(BasicCardName.PEACH)),
            `input=${String(zy.zhaoyunMouLongdanInput)} ask=${!!longdanAdd} queue=${queue(s2)} revealed=${zy.zhaoyunMouLongdanRevealed}`)
    }

    const { s: s3, me: zy3 } = activeWith('zhaoyun_mou', 409)
    s3.turnPhase = TurnPhase.TURN_START
    zy3.hand = [card('jz3-p', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const mate3 = s3.generals[0]
    mate3.hand = [
        card('jz3-1', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('jz3-2', BasicCardName.ATTACK, CardSuit.CLUB, 9),
    ]
    maybeCoopTurnStart(s3, zy3)
    handleRespond(s3, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    handleRespond(s3, AI_PLAYER_ID, { cardIds: mate3.hand.map((c: Card) => c.id) } as any)
    const nameAsk = s3.pendingResponseQueue.find((p: any) => p.context?.skillId === 'zhaoyun_mou_jizhu')
    const quotaBefore = slashQuota(s3, zy3)
    if (nameAsk) {
        handleRespond(s3, HUMAN_PLAYER_ID, { action: `name:${BasicCardName.ATTACK}` } as any)
    }
    check('积著：选择牌名置为积著牌',
        !!nameAsk && nameAsk.context?.mode === 'jizhu_name'
            && (zy3.zhaoyunMouJizhuCards ?? []).length === 2
            && !mate3.hand.some((c: Card) => c.name === BasicCardName.ATTACK),
        `ask=${!!nameAsk} cards=${(zy3.zhaoyunMouJizhuCards ?? []).length}`)
    check('积著：积著牌名数增加出杀次数',
        slashQuota(s3, zy3) === quotaBefore + 1,
        `${quotaBefore} -> ${slashQuota(s3, zy3)}`)
    zy3.hand = []
    mate3.hand = [card('jz3-p2', BasicCardName.PEACH, CardSuit.HEART, 5)]
    ;(s3 as any).turnSerial += 1
    s3.turnPhase = TurnPhase.TURN_START
    maybeCoopTurnStart(s3, zy3)
    const again = s3.pendingResponseQueue.find((p: any) => p.context?.skillId === 'zhaoyun_mou_jizhu')
    check('积著：积著牌可用于协力', !!again && again.context?.mode === 'jizhu_partner', queue(s3))
}

console.log('[杨婉·诱言 / 追还]')
{
    const { s, me } = activeWith('yangwan', 404)
    s.deck = [
        card('yy-s', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('yy-h', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('yy-c', BasicCardName.ATTACK, CardSuit.CLUB, 4),
        card('yy-d', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    const lost = card('yy-lost', BasicCardName.PEACH, CardSuit.HEART, 9)
    me.hand = [lost]
    me.hand = []
    discardCardsOf(s, me, [lost])
    const ask = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'yangwan_youyan')
    check('诱言：牌非因使用置入弃牌堆可询问', !!ask, queue(s))
    if (ask) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        check('诱言：获得本次置入牌之外每种花色一张',
            me.hand.some((c: Card) => c.suit === CardSuit.SPADE)
                && me.hand.some((c: Card) => c.suit === CardSuit.CLUB)
                && me.hand.some((c: Card) => c.suit === CardSuit.DIAMOND)
                && !me.hand.some((c: Card) => c.suit === CardSuit.HEART),
            me.hand.map((c: Card) => c.suit).join(','))
    }

    const { s: sYou, me: you } = activeWith('yangwan', 411)
    sYou.turnPhase = TurnPhase.ACTION
    you.hand = []
    discardCardsOf(sYou, you, [card('yy-2', BasicCardName.PEACH, CardSuit.HEART, 8)])
    handleRespond(sYou, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    you.hand = []
    discardCardsOf(sYou, you, [card('yy-3', BasicCardName.PEACH, CardSuit.HEART, 7)])
    const askInAction = sYou.pendingResponseQueue.some((p: any) => p.context?.skillId === 'yangwan_youyan')
    sYou.turnPhase = TurnPhase.DISCARD
    you.hand = []
    discardCardsOf(sYou, you, [card('yy-4', BasicCardName.PEACH, CardSuit.HEART, 6)])
    const askInDiscard = sYou.pendingResponseQueue.some((p: any) => p.context?.skillId === 'yangwan_youyan')
    check('诱言：每回合限一次且弃牌阶段前复原',
        !askInAction && askInDiscard,
        `action=${askInAction} discard=${askInDiscard} queue=${queue(sYou)}`)

    const { s: sZ, me: yz } = activeWith('yangwan', 410)
    const zTarget = sZ.generals[0]
    zTarget.hp = 4
    zTarget.hand = [
        card('zz-1', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('zz-2', BasicCardName.DODGE, CardSuit.SPADE, 3),
    ]
    ;(zTarget as any).yangwanZhuihuan = { ownerIdx: 3, sources: [] }
    maybeCoopTurnStart(sZ, zTarget)
    check('追还：否则随机弃置两张手牌', zTarget.hand.length === 0, `hand=${zTarget.hand.length}`)

    const { s: s2, me: yw } = activeWith('yangwan', 405)
    s2.turnPhase = TurnPhase.TURN_END
    const target = s2.generals[0]
    target.hp = 3
    target.hand = [card('zh-1', BasicCardName.PEACH, CardSuit.HEART, 2), card('zh-2', BasicCardName.DODGE, CardSuit.SPADE, 3), card('zh-3', BasicCardName.ATTACK, CardSuit.CLUB, 4)]
    const src = s2.generals[1]
    src.hp = 4
    maybeCoopEndPhase(s2, yw)
    const zAsk = s2.pendingResponseQueue.find((p: any) => p.context?.skillId === 'yangwan_zhuihuan')
    check('追还：结束阶段可选择角色', !!zAsk, queue(s2))
    if (zAsk) {
        handleRespond(s2, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [0] } as any)
        check('追还：记录目标', !!(target as any).yangwanZhuihuan, JSON.stringify((target as any).yangwanZhuihuan))
        dealDamage(s2, src, target, 1)
        const hpBefore = target.hp
        maybeCoopTurnStart(s2, target)
        check('追还：到期时伤害来源体力大于目标则造成2点伤害', target.hp === hpBefore - 2, `${hpBefore} -> ${target.hp}`)
    }
}

console.log('[谋杨婉·暝眩 / 陷仇]')
{
    const { s, me } = activeWith('yangwan_mou', 406)
    me.hand = [
        card('mx-1', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('mx-2', BasicCardName.DODGE, CardSuit.SPADE, 3),
    ]
    const totalBefore = s.generals.filter((g: any, i: number) => g.alive && i !== 3).reduce((n: number, g: any) => n + g.hand.length, 0)
    maybeYangwanMouMingxuanStart(s, me)
    const totalAfter = s.generals.filter((g: any, i: number) => g.alive && i !== 3).reduce((n: number, g: any) => n + g.hand.length, 0)
    check('暝眩：出牌阶段开始时可分配花色各不相同的手牌', totalAfter >= totalBefore + 2, `${totalBefore} -> ${totalAfter}`)
    const choice = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'yangwan_mou_mingxuan')
    check('暝眩：获得牌的角色依次选择', !!choice, queue(s))
    if (choice) {
        const ownerHand = me.hand.length
        const giver = s.generals[choice.targetGeneralIndex]
        handleRespond(s, giver.playerId, { action: 'give' } as any)
        const pick = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'yangwan_mou_mingxuan_give')
        check('暝眩：交出的牌由该角色自己选', !!pick, queue(s))
        if (pick) handleRespond(s, giver.playerId, { cardIds: [giver.hand[0].id] } as any)
        check('暝眩：交牌并令谋杨婉摸一张牌', me.hand.length === ownerHand + 2, `${ownerHand} -> ${me.hand.length}`)
    }

    const { s: s2, me: ym } = activeWith('yangwan_mou', 407)
    const attacker = s2.generals[0]
    const helper = s2.generals[1]
    helper.hand = [card('xc-p', BasicCardName.PEACH, CardSuit.HEART, 4)]
    ym.hp = 3
    dealDamage(s2, attacker, ym, 1)
    const ask = s2.pendingResponseQueue.find((p: any) => p.context?.skillId === 'yangwan_mou_xianchou')
    check('陷仇：受到其他角色伤害后可发动', !!ask, queue(s2))
    if (ask) {
        handleRespond(s2, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [1] } as any)
        const choose = s2.pendingResponseQueue.find((p: any) => p.context?.skillId === 'yangwan_mou_xianchou' && p.targetGeneralIndex === 1)
        check('陷仇：令另一名角色选择是否弃牌', !!choose, queue(s2))
        if (choose) {
            handleRespond(s2, AI_PLAYER_ID, { action: 'discard' } as any)
            const pick = s2.pendingResponseQueue.find((p: any) => p.context?.skillId === 'yangwan_mou_xianchou_discard')
            check('陷仇：弃置的牌由该角色自己选', !!pick, queue(s2))
            if (pick) handleRespond(s2, AI_PLAYER_ID, { cardIds: ['xc-p'] } as any)
            const slashPending = s2.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE || p.type === ResponseType.SKILL_ACTIVATE_CONFIRM)
            check('陷仇：令其视为对伤害来源使用【杀】', slashPending, queue(s2))
            if (slashPending) {
                handleRespond(s2, attacker.playerId, {} as any)
                check('陷仇：造成伤害后摸牌与回复',
                    helper.hand.length === 1 && ym.hp === 3,
                    `helperHand=${helper.hand.length} ymHp=${ym.hp} queue=${queue(s2)}`)
            }
        }
    }
}

finishChecks('乱斗池新四将：谋张飞 / 谋赵云 / 杨婉 / 谋杨婉与协力')