import {
    BasicCardName, Card, CardCategory, CardSuit, EquipmentCardName, GameState, ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import {
    dealDamage, handleRespond, handleUseCard, handleUseSkill, negateWindowTimeout, processAutoExecutePending,
} from '../../src/engine/game-actions'
import { HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'
import { pendingCtx } from '../../src/engine/pending-context'
import { maybeFiveNewGeneralsTurnStart } from '../../src/engine/game-actions/five-new-generals-skills'

function activeWith(id: string, seed: number): { s: GameState; me: any } {
    const s: any = build([id, 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], seed)
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 200 + seed
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 20 }, (_, i) => card(`d-${seed}-${i}`, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    return { s, me: s.generals[3] }
}

console.log('[陈祗·权势]')
{
    const { s, me } = activeWith('chenzhi', 301)
    const drawTwo = card('qs-1', TrickCardName.DRAW_TWO, CardSuit.HEART, 7, CardCategory.TRICK)
    me.hand = [drawTwo]
    const handBefore = me.hand.length
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: drawTwo.id, targetIndices: [3] } as any)
    const ask = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'chenzhi_quanshi')
    check('权势：使用牌时可询问发动', !!ask, queue(s))
    const res: any = handleRespond(s, HUMAN_PLAYER_ID, { action: 'activate' } as any)
    check('权势：阳项后切换为阴', me.chenzhiQuanShiYang === false, `${me.chenzhiQuanShiYang} res=${JSON.stringify(res)}`)
    check('权势：摸牌数不少于牌名字数', me.hand.length > handBefore, `${me.hand.length}`)
}

console.log('[陈祗·仇隙]')
{
    const { s, me } = activeWith('chenzhi', 302)
    s.turnSerial = 77
    s.roundSerial = 9
    const foe = s.generals[0]
    dealDamage(s, foe, me, 1, undefined as any)
    const ask: any = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'chenzhi_chouxi')
    check('仇隙：受到伤害后可发动', !!ask, queue(s))
    if (ask) {
        const opts = (pendingCtx(ask).options ?? []) as any[]
        const slashOpt = opts.find((o) => String(o.action ?? '').startsWith('use:'))
        handleRespond(s, HUMAN_PLAYER_ID, { action: slashOpt?.action } as any)
        const pickTarget = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_CHOOSE_TARGET && pendingCtx(p).skillId === 'chenzhi_chouxi')
        check('仇隙：选择视为使用【杀】的目标', !!pickTarget, queue(s))
        if (pickTarget) {
            handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
            check('仇隙：本轮发动次数 +1', me.chenzhiChouxiCount === 1, String(me.chenzhiChouxiCount))
        }
    }
}

console.log('[谋关羽·冠武 / 倨傲]')
{
    const { s, me } = activeWith('guanyu_mou', 303)
    s.deck = [card('gy-gd', EquipmentCardName.GREEN_DRAGON, CardSuit.SPADE, 5, CardCategory.EQUIPMENT)]
    maybeFiveNewGeneralsTurnStart(s, me)
    check('冠武：回合开始时从牌堆获得【青龙偃月刀】（guanyu_mou_guanwu）',
        me.hand.some((c: Card) => c.name === EquipmentCardName.GREEN_DRAGON), me.hand.map((c: Card) => c.name).join(','))
    me.hand = [card('gy-cost', BasicCardName.PEACH, CardSuit.HEART, 3)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'guanyu_mou_juao' } as any)
    const conf = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'guanyu_mou_juao')
    check('倨傲：主动技给出选项', !!conf, queue(s))
    if (conf) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'slash' } as any)
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['gy-cost'] } as any)
        const chooseP = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_CHOOSE_TARGET && pendingCtx(p).skillId === 'guanyu_mou_juao')
        const cand0 = ((pendingCtx(chooseP as any).candidateIndices as number[] | undefined) ?? [0])[0]
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: cand0 } as any)
        const target = s.generals[cand0]
        check('倨傲：目标被标记下次需指定谋关羽',
            target.guanyuMouJuaoOwner === 3, String(target.guanyuMouJuaoOwner))
    }
}

console.log('[谋骆统·举策]')
{
    const { s, me } = activeWith('luotong_mou', 304)
    const slash = card('lt-s', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    me.hand = [slash]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: slash.id, targetIndices: [0] } as any)
    const ask = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'luotong_mou_juce')
    check('举策：回合内第一张基本牌可多选目标', !!ask, queue(s))
    if (ask) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const choose = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_CHOOSE_TARGET && pendingCtx(p).skillId === 'luotong_mou_juce')
        check('举策：选择额外目标', !!choose, queue(s))
        if (choose) {
            handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 1 } as any)
            const extra = s.generals[1]
            check('举策：额外目标记录下回合须指定谋骆统',
                extra.luotongMouJuceOwner === 3 && extra.luotongMouJuceTurnSerial === s.turnSerial! + 1,
                `${extra.luotongMouJuceOwner}/${extra.luotongMouJuceTurnSerial}`)
        }
    }
}

console.log('[谋吕蒙·横野 / 英博]')
{
    const { s, me } = activeWith('lvmeng_mou', 305)
    s.deck = [card('lm-d1', BasicCardName.PEACH, CardSuit.HEART, 3), card('lm-d2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    dealDamage(s, me, s.generals[0], 1, undefined as any)
    check('横野：造成伤害后四项各 +1（lvmeng_mou_hengye）',
        me.lvmengMouHengyeDraw === 1 && me.lvmengMouHengyeSha === 1
        && me.lvmengMouHengyeRange === 1 && me.lvmengMouHengyeHandLimit === 1,
        `${me.lvmengMouHengyeDraw}/${me.lvmengMouHengyeSha}/${me.lvmengMouHengyeRange}/${me.lvmengMouHengyeHandLimit}`)
    s.turnSerial = 900
    s.roundSerial = 5
    s.yingboUsedRound = 5
    s.yingboUsedNames = [BasicCardName.ATTACK]
    const slash = card('lm-s', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    me.hand = [slash]
    const foe = s.generals[2]
    foe.hand = []
    const hpBefore = foe.hp
    const gyres: any = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: slash.id, targetIndices: [2] } as any)
    processAutoExecutePending(s)
    const used = [...s.discard, ...s.deck, ...s.generals.flatMap((g: any) => g.hand)].find((c: Card) => c.id === 'lm-s') as any
    check('英博：本轮出现过的伤害牌改为火属性且伤害+1',
        !!used && used.yingboFire === true && used.yingboBonus === true, used ? `${used.yingboFire}/${used.yingboBonus}` : 'not found')
    const s2: any = build(['lvmeng_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 306)
    const me2 = s2.generals[3]
    const foe2 = s2.generals[2]
    const dmgCard = card('yb-direct', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    ;(dmgCard as any).yingboFire = true
    ;(dmgCard as any).yingboBonus = true
    s2.discard = [dmgCard]
    const hpBefore2 = foe2.hp
    dealDamage(s2, me2, foe2, 1, dmgCard.id)
    check('英博：火属性且伤害+1 实际生效', foe2.hp === hpBefore2 - 2, `${hpBefore2}->${foe2.hp}`)
}

console.log('[谋陈琳·邀作 / 撰文]')
{
    const { s, me } = activeWith('chenlin_mou', 307)
    me.hand = [card('cl-h1', BasicCardName.PEACH, CardSuit.HEART, 3), card('cl-h2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.deck = [
        card('cl-dmg', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('cl-nd', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    const res: any = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'chenlin_mou_yaozuo' } as any)
    check('邀作：可以发动并询问其他角色', !(res && 'error' in res) && !!s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'chenlin_mou_yaozuo'), JSON.stringify(res))
    for (let i = 0; i < 6; i++) {
        const ask = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'chenlin_mou_yaozuo')
        if (!ask) break
        handleRespond(s, s.generals[ask.targetGeneralIndex].playerId, { action: 'decline' } as any)
    }
    const hpRefusedBefore = s.generals[0].hp
    dealDamage(s, me, s.generals[0], 1, undefined as any)
    check('邀作：拒交牌者下次受到谋陈琳伤害 +1', s.generals[0].hp === hpRefusedBefore - 2,
        `${hpRefusedBefore}->${s.generals[0].hp}`)
    const zw = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'chenlin_mou_zhuanwen')
    check('邀作：所有角色答复后发动撰文', !!zw, queue(s))
    if (zw) {
        const opts = (pendingCtx(zw).options ?? []) as any[]
        check('撰文：展示牌堆顶牌并给出伤害牌/非伤害牌选项',
            opts.some((o) => o.action === 'useDamage') && opts.some((o) => o.action === 'giveNonDamage'),
            JSON.stringify(opts))
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'useDamage' } as any)
        const choose = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_CHOOSE_TARGET && pendingCtx(p).skillId === 'chenlin_mou_zhuanwen')
        check('撰文：选择执行对象', !!choose, queue(s))
        if (choose) {
            const cands = (pendingCtx(choose).candidateIndices as number[] | undefined) ?? []
            const foeIdx = cands.find((i) => i !== 3) ?? cands[0]
            handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: foeIdx } as any)
            check('撰文：展示过的牌离开牌堆进入弃牌堆',
                s.discard.some((c: Card) => c.id === 'cl-dmg') && s.discard.some((c: Card) => c.id === 'cl-nd')
                && !s.deck.some((c: Card) => c.id === 'cl-dmg' || c.id === 'cl-nd'),
                `discard=${s.discard.map((c: Card) => c.id).join(',')} deck=${s.deck.map((c: Card) => c.id).join(',')}`)
        }
    }
}

console.log('[谋关羽·冠武杀伤害加成]')
{
    const { s, me } = activeWith('guanyu_mou', 308)
    s.roundSerial = 12
    me.guanyuMouGuanwuRound = 12
    me.guanyuMouGuanwuSlashCount = 2
    const foe = s.generals[0]
    const hpBefore = foe.hp
    dealDamage(s, me, foe, 1, undefined as any, { fromSlash: true } as any)
    check('冠武：本轮使用两张【杀】后，本轮杀伤害+1', foe.hp === hpBefore - 2, `${hpBefore}->${foe.hp}`)
}

console.log('[谋关羽·威势①]')
{
    const { s, me } = activeWith('guanyu_mou', 309)
    me.hand = [card('ws-a', BasicCardName.PEACH, CardSuit.HEART, 2), card('ws-b', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const enemy = s.generals[0]
    const chain = card('ws-chain', TrickCardName.IRON_CHAIN, CardSuit.CLUB, 5, CardCategory.TRICK)
    enemy.hand = [chain]
    s.activeGeneralIndex = 0
    const res: any = handleUseCard(s, enemy.playerId, { cardId: chain.id, targetIndices: [3, 0] } as any)
    const ask = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'guanyu_mou_weishi')
    check('威势①：成为其他角色非伤害牌目标后可询问', !(res && 'error' in res) && !!ask, `${JSON.stringify(res)} queue=${queue(s)}`)
    if (ask && ask.targetGeneralIndex === 3) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const pick = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_PICK_CARD
            && pendingCtx(p).skillId === 'guanyu_mou_weishi')
        check('威势①：确认后进入人工选牌窗口', !!pick, queue(s))
        if (pick) handleRespond(s, me.playerId, { cardIds: [me.hand[0].id] } as any)
        check('威势①：弃置半数手牌令此牌无效', me.hand.length === 1 && me.guanyuMouWeishi1Turn === s.turnSerial,
            `${me.hand.length}/${me.guanyuMouWeishi1Turn}`)
    }
}

console.log('[谋骆统·抗明]')
{
    const { s, me } = activeWith('luotong_mou', 310)
    me.hand = [card('km-draw', BasicCardName.PEACH, CardSuit.HEART, 3), card('km-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const enemy = s.generals[0]
    const chain = card('km-chain', TrickCardName.IRON_CHAIN, CardSuit.CLUB, 5, CardCategory.TRICK)
    enemy.hand = [chain]
    s.activeGeneralIndex = 0
    const handBefore = me.hand.length
    const res: any = handleUseCard(s, enemy.playerId, { cardId: chain.id, targetIndices: [3, 0] } as any)
    const ask = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'luotong_mou_kangming')
    check('抗明：目标包含你的牌结算后摸一张并选择', !(res && 'error' in res) && !!ask,
        `${JSON.stringify(res)} queue=${queue(s)}`)
    if (ask) {
        check('抗明：触发时先摸一张', me.hand.length === handBefore + 1, `${handBefore}->${me.hand.length}`)
        negateWindowTimeout(s)
        handleRespond(s, me.playerId, { action: 'draw2' } as any)
        check('抗明：选第二项摸两张并失效',
            me.luotongMouKangmingDisabledUntilOwnTurn === true || me.luotongMouKangmingDisabledTurn === s.turnSerial,
            `${me.luotongMouKangmingDisabledUntilOwnTurn}/${me.luotongMouKangmingDisabledTurn}`)
    }
}

console.log('[谋关羽·威势②]')
{
    const { s, me } = activeWith('guanyu_mou', 312)
    me.hand = []
    const enemy = s.generals[2]
    enemy.hand = [card('ws2-s', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.activeGeneralIndex = 2
    const ws2res: any = handleUseCard(s, enemy.playerId, { cardId: 'ws2-s', targetIndices: [3] } as any)
    processAutoExecutePending(s)
    const ask = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'guanyu_mou_weishi')
    check('威势②：其他角色伤害牌结算后可询问摸二', !!ask, `${JSON.stringify(ws2res)} queue=${queue(s)}`)
    if (ask) {
        for (let i = 0; i < 4 && s.pendingResponseQueue.length > 0; i++) {
            const p0: any = s.pendingResponseQueue[0]
            handleRespond(s, s.generals[p0.targetGeneralIndex ?? 3].playerId,
                { action: p0.type === ResponseType.DODGE ? 'decline' : 'confirm' } as any)
        }
        check('威势②：确认后摸两张牌', me.hand.length === 2,
            JSON.stringify({ hand: me.hand.length, q: s.pendingResponseQueue.map((p: any) => ({ t: p.type, c: pendingCtx(p).skillId })) }))
    }
}

console.log('[谋骆统·抗明选项1]')
{
    const { s, me } = activeWith('luotong_mou', 313)
    const slash = card('km2-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    me.hand = [slash]
    const enemy = s.generals[2]
    enemy.hand = [card('km2-chain', TrickCardName.IRON_CHAIN, CardSuit.CLUB, 5, CardCategory.TRICK)]
    s.activeGeneralIndex = 2
    const km2res: any = handleUseCard(s, enemy.playerId, { cardId: 'km2-chain', targetIndices: [3, 2] } as any)
    const ask = s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === 'luotong_mou_kangming')
    if (ask) {
        negateWindowTimeout(s)
        handleRespond(s, me.playerId, { action: 'show' } as any)
        const pick = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_PICK_CARD && pendingCtx(p).skillId === 'luotong_mou_kangming')
        check('抗明：选第一项进入展示牌选择', !!pick, queue(s))
        if (pick) {
            handleRespond(s, me.playerId, { cardIds: [slash.id] } as any)
            check('抗明：展示牌记入本回合已展示牌名',
                (me.luotongMouKangmingShownNames ?? []).includes(BasicCardName.ATTACK),
                JSON.stringify(me.luotongMouKangmingShownNames))
        }
    } else {
        check('抗明：选第一项进入展示牌选择', false, JSON.stringify({ res: km2res, q: s.pendingResponseQueue.map((p: any) => ({ t: p.type, c: pendingCtx(p).skillId })) }))
    }
}

console.log('[谋吕蒙·英博首次使用]')
{
    const { s, me } = activeWith('lvmeng_mou', 311)
    s.roundSerial = 6
    s.yingboUsedRound = 6
    s.yingboUsedNames = []
    const slash = card('yb-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    me.hand = [slash]
    const foe = s.generals[2]
    foe.hand = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: slash.id, targetIndices: [2] } as any)
    const used = [...s.discard, ...s.deck, ...s.generals.flatMap((g: any) => g.hand)].find((c: Card) => c.id === 'yb-s1') as any
    check('英博：本轮首次出现的伤害牌不可响应', !!used && used.unavoidable === true, used ? String(used.unavoidable) : 'not found')
    check('英博：登入本轮已使用牌名', (s.yingboUsedNames ?? []).includes(BasicCardName.ATTACK), JSON.stringify(s.yingboUsedNames))
    check('英博：结算后可交给一名其他角色（出现选目标询问）',
        s.pendingResponseQueue.some((p: any) => p.type === ResponseType.SKILL_CHOOSE_TARGET && pendingCtx(p).skillId === 'lvmeng_mou_yingbo'),
        queue(s))
}

console.log('[举策 / 倨傲：强制追加目标不占【杀】目标上限]')
{
    for (const [label, field, seed] of [
        ['举策', 'luotongMouJuceOwner', 312],
        ['倨傲', 'guanyuMouJuaoOwner', 313],
    ] as const) {
        const { s, me } = activeWith('sunquan_jing', seed)
        const slash = card(`fx-${seed}`, BasicCardName.ATTACK, CardSuit.SPADE, 7)
        me.hand = [slash]
        // 施放者放在 0 号位（距 3 号位 3 格，杀攻击范围 1）：强制追加目标必须豁免距离
        ;(me as any)[field] = 0
        if (label === '举策') me.luotongMouJuceTurnSerial = s.turnSerial
        const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: slash.id, targetIndices: [2] } as any)
        check(`${label}：被强制追加施放者为目标时【杀】不被误拒`, res === undefined, JSON.stringify(res))
        check(`${label}：两名目标均进入响应队列`, s.pendingResponseQueue.length >= 2, queue(s))
    }
    // 普通锦囊同样吃强制追加目标：旧实现按「需要指定一名目标」把整张【决斗】拒掉
    for (const [label, field, seed] of [
        ['举策', 'luotongMouJuceOwner', 314],
        ['倨傲', 'guanyuMouJuaoOwner', 315],
    ] as const) {
        const { s, me } = activeWith('sunquan_jing', seed)
        const duel = card(`fx-duel-${seed}`, TrickCardName.DUEL, CardSuit.SPADE, 7, CardCategory.TRICK)
        me.hand = [duel]
        ;(me as any)[field] = 0
        if (label === '举策') me.luotongMouJuceTurnSerial = s.turnSerial
        const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: duel.id, targetIndices: [2] } as any)
        check(`${label}：被强制追加施放者为目标时【决斗】不被误拒`, res === undefined, JSON.stringify(res))
        check(`${label}：额外目标进入二次结算队列`,
            s.pendingResponseQueue.some((p: any) => pendingCtx(p).skillId === 'extra_target_use'
                && pendingCtx(p).extraTargetIndex === 0),
            queue(s))
    }
    // 火攻同样在单目标分支里：被舉策/倨傲强制追加目标后必须走二次结算，不能被「需要指定一个目标」拒掉
    {
        const { s, me } = activeWith('sunquan_jing', 316)
        const fire = card('fx-fire', TrickCardName.FIRE_ATTACK, CardSuit.HEART, 4, CardCategory.TRICK)
        me.hand = [fire]
        me.luotongMouJuceOwner = 0
        me.luotongMouJuceTurnSerial = s.turnSerial
        s.generals[2].hand = [card('fx-fire-target-hand', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
        const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: fire.id, targetIndices: [2] } as any)
        check('举策：强制追加施放者为目标时【火攻】不被误拒', res === undefined, JSON.stringify(res))
        check('举策：【火攻】额外目标进入二次结算队列',
            s.pendingResponseQueue.some((p: any) => pendingCtx(p).skillId === 'extra_target_use'
                && pendingCtx(p).extraTargetIndex === 0),
            queue(s))
    }
}

finishChecks('乱斗池五名新武将（陈祗 / 谋陈琳 / 谋关羽 / 谋骆统 / 谋吕蒙）')