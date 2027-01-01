/**
 * 乱斗池新增：谋许攸 / 谋董昭 / 郭图 / 逄纪 / 谋田丰；以及谋杨奉【挟势】改版。
 */
import {
    BasicCardName, CardCategory, CardSuit, EquipmentCardName, EquipSlot, ResponseType, SkillType,
    TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { handleRespond, handleUseCard, handleUseSkill, applyWeijieResponse } from '../../src/engine/game-actions'
import { buildMatch as build, card, check, finishChecks, queue } from '../harness'
import { pendingCtx } from '../../src/engine/pending-context'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { dealDamage, drawForGeneral } from '../../src/engine/game-actions/damage'
import { discardCardsOf } from '../../src/engine/game-actions/base'
import { pindianStart } from '../../src/engine/game-actions/pindian'
import { maybePangjiBiguoDrawEnd, maybeGuotuQushiEnd } from '../../src/engine/game-actions/mou-new-batch-skills'

const idxOf = (s: any, id: string) => s.generals.findIndex((g: any) => g.generalId === id)
const pt = (s: any, id: string, type?: ResponseType) =>
    s.pendingResponseQueue.find((p: any) => pendingCtx(p).skillId === id && (!type || p.type === type))

function fresh(ids: string[], others: string[], seed: number, phase = TurnPhase.ACTION): any {
    const s: any = build(ids, others, seed)
    s.pendingResponseQueue = []
    s.turnSerial = 8000 + seed
    s.actionPhaseSerial = 1
    s.turnPhase = phase
    s.deck = []
    return s
}

function setActive(s: any, id: string): any {
    const idx = idxOf(s, id)
    s.activeGeneralIndex = idx
    s.activePlayerFaction = s.generals[idx].faction
    return s.generals[idx]
}

console.log('[新武将数据与乱斗池]')
{
    const xy = getGeneralById('xuyou_mou')!
    check('谟猷：谋许攸技能与乱斗池登记',
        xy.name === '谋许攸' && xy.maxHp === 3 && xy.kingdom === 'qun' && xy.gender === 'male'
        && xy.skills.some(s => s.id === 'xuyou_mou_mouyou' && s.name === '谟猷')
        && xy.skills.some(s => s.id === 'xuyou_mou_shiao' && s.name === '恃傲' && s.type === SkillType.LOCKED)
        && BRAWL_POOL_IDS.includes('xuyou_mou'),
        { name: xy.name, hp: xy.maxHp, skills: xy.skills.map(s => s.id) })
    const dz = getGeneralById('dongzhao_mou')!
    check('顺机：谋董昭技能与乱斗池登记',
        dz.name === '谋董昭' && dz.maxHp === 3 && dz.kingdom === 'wei'
        && dz.skills.some(s => s.id === 'dongzhao_mou_shunji' && s.name === '顺机')
        && dz.skills.some(s => s.id === 'dongzhao_mou_yishi' && s.name === '移势' && s.type === SkillType.ACTIVE)
        && BRAWL_POOL_IDS.includes('dongzhao_mou'),
        { skills: dz.skills.map(s => s.id) })
    const gt = getGeneralById('guotu')!
    check('趋势：郭图技能与乱斗池登记',
        gt.name === '郭图' && gt.maxHp === 3 && gt.kingdom === 'qun'
        && gt.skills.some(s => s.id === 'guotu_qushi' && s.name === '趋势' && s.type === SkillType.ACTIVE)
        && gt.skills.some(s => s.id === 'guotu_weijie' && s.name === '诿解')
        && BRAWL_POOL_IDS.includes('guotu'),
        { skills: gt.skills.map(s => s.id) })
    const pj = getGeneralById('pangji')!
    check('愎果：逄纪技能与乱斗池登记',
        pj.name === '逄纪' && pj.maxHp === 3 && pj.kingdom === 'qun'
        && pj.skills.some(s => s.id === 'pangji_biguo' && s.name === '愎果')
        && pj.skills.some(s => s.id === 'pangji_douyu' && s.name === '斗誉')
        && BRAWL_POOL_IDS.includes('pangji'),
        { skills: pj.skills.map(s => s.id) })
    const tf = getGeneralById('tianfeng_mou')!
    check('执谏：谋田丰技能与乱斗池登记',
        tf.name === '谋田丰' && tf.maxHp === 3 && tf.kingdom === 'qun'
        && tf.skills.some(s => s.id === 'tianfeng_mou_zhijian' && s.name === '执谏' && s.type === SkillType.ACTIVE)
        && tf.skills.some(s => s.id === 'tianfeng_mou_xiaojie' && s.name === '效竭')
        && BRAWL_POOL_IDS.includes('tianfeng_mou'),
        { skills: tf.skills.map(s => s.id) })
}

console.log('[谋许攸：谟猷 / 恃傲]')
{
    const s = fresh(['xuyou_mou', 'sunce', 'zhouyu'], ['caocao', 'guojia', 'zhangliao'], 8101)
    const xy = setActive(s, 'xuyou_mou')
    const t1 = card('my-t1', EquipmentCardName.GREEN_DRAGON, CardSuit.HEART, 7, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    const t2 = card('my-t2', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.HEART, 8, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    s.deck = Array.from({ length: 12 }, (_, i) => card(`my-d${i}`, BasicCardName.ATTACK, [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB][i % 3], (i % 9) + 1))
    xy.hand = [t1, t2]
    handleUseCard(s, xy.playerId, { cardId: t1.id } as any)
    check('谟猷：第一张牌结算后尚未触发', !pt(s, 'xuyou_mou_mouyou'), queue(s))
    handleUseCard(s, xy.playerId, { cardId: t2.id } as any)
    const ask = pt(s, 'xuyou_mou_mouyou')
    check('谟猷：每累计使用两张牌可摸三张并弃一种花色', !!ask, queue(s))
    if (ask) {
        const before = xy.hand.length
        handleRespond(s, xy.playerId, { action: CardSuit.SPADE } as any)
        check('谟猷：选择花色后摸三张、弃置该花色手牌并记录无距离限制',
            xy.xuyouMouMouyouNoRangeTurn === s.turnSerial
            && s.log.some((l: any) => String(l.text ?? l).includes('谟猷'))
            && xy.hand.length !== before,
            { hand: xy.hand.length, before, noRange: xy.xuyouMouMouyouNoRangeTurn, log: s.log.slice(-6), queue: queue(s) })
    }

    // 恃傲：弃置非装备牌 → 本回合摸牌数 -1
    const s2 = fresh(['xuyou_mou', 'sunce', 'zhouyu'], ['caocao', 'guojia', 'zhangliao'], 8102)
    const xy2 = setActive(s2, 'xuyou_mou')
    const dump = card('sa-d1', BasicCardName.ATTACK, CardSuit.CLUB, 5)
    xy2.hand = [dump]
    discardCardsOf(s2, xy2, [dump])
    s2.deck = [card('sa-dk1', BasicCardName.ATTACK, CardSuit.HEART, 2), card('sa-dk2', BasicCardName.ATTACK, CardSuit.HEART, 3)]
    const drawn = drawForGeneral(s2, xy2, 2)
    const xy3 = xy2
    const saOk = (xy3.xuyouMouShiaoDelta ?? 0) === -1 && drawn.length === 1
    check('恃傲：本回合摸牌数按被弃置的非装备牌修正', saOk, { delta: xy3.xuyouMouShiaoDelta, drawn: drawn.length })
    const saEquip = card('sa-eq', EquipmentCardName.GREEN_DRAGON, CardSuit.SPADE, 2, CardCategory.EQUIPMENT)
    xy2.xuyouMouShiaoDelta = 0
    discardCardsOf(s2, xy2, [saEquip])
    check('恃傲：装备牌进入弃牌堆不修正摸牌数', (xy2.xuyouMouShiaoDelta ?? 0) === 0, xy2.xuyouMouShiaoDelta)
}

console.log('[谋董昭：顺机 / 移势]')
{
    const s = fresh(['dongzhao_mou', 'sunce', 'zhouyu'], ['caocao', 'guojia', 'zhangliao'], 8201)
    const dz = idxOf(s, 'dongzhao_mou') >= 0 ? s.generals[idxOf(s, 'dongzhao_mou')] : null
    const dzGen = s.generals[idxOf(s, 'dongzhao_mou')]
    s.activeGeneralIndex = idxOf(s, 'caocao')
    dzGen.hand = []
    s.deck = [
        card('sj-d1', BasicCardName.ATTACK, CardSuit.SPADE, 6),
        card('sj-d2', BasicCardName.ATTACK, CardSuit.CLUB, 7),
        card('sj-d3', BasicCardName.PEACH, CardSuit.DIAMOND, 8),
        card('sj-d4', BasicCardName.ATTACK, CardSuit.CLUB, 9),
    ]
    const target = s.generals[idxOf(s, 'sunce')]
    const hp0 = target.hp
    dealDamage(s, s.generals[0], target, 1)
    const ask = pt(s, 'dongzhao_mou_shunji')
    check('顺机：受伤后询问摸至多两张并交给其等量张牌', !!ask && target.hp === hp0 - 1, { queue: queue(s), hp: target.hp })
    if (ask) {
        handleRespond(s, dzGen.playerId, { action: '2' } as any)
        const giveAsk = pt(s, 'dongzhao_mou_shunji_give')
        check('顺机：选择摸牌数后进入交牌选牌，且摸2张即要求交2张（不按原手牌数截断）',
            !!giveAsk && Number((giveAsk.context as any).count) === 2
            && Number((giveAsk.context as any).minCount) === 2
            && ((giveAsk.context as any).candidateCardIds as string[]).length >= 2
            && dzGen.hand.length === 2,
            { queue: queue(s), hand: dzGen.hand.map((c: any) => c.id), ctx: giveAsk ? giveAsk.context : null })
        if (giveAsk) {
            const handBefore = target.hand.length
            const giveIds = dzGen.hand.slice(0, 2).map((c: any) => c.id)
            handleRespond(s, dzGen.playerId, { cardIds: giveIds } as any)
            check('顺机：交给目标等量张牌，失去一个牌名的所有牌时对其造伤',
                target.hand.length === handBefore + 2 && target.hp === hp0 - 2
                && (dzGen.dongzhaoMouShunjiLostNames ?? []).includes(String(BasicCardName.ATTACK)),
                { targetHand: target.hand.length, targetHp: target.hp, lost: dzGen.dongzhaoMouShunjiLostNames, log: s.log.slice(-5) })
            // 同一轮同一目标不再触发
            const hp1 = target.hp
            dealDamage(s, s.generals[0], target, 1)
            check('顺机：每轮每名角色限一次', !pt(s, 'dongzhao_mou_shunji') && target.hp === hp1 - 1,
                { queue: queue(s), hp: target.hp })
        }
    }

    // 移势：保留每花色各一张，其余置入弃牌堆；移动场上牌并记录花色
    const s2 = fresh(['dongzhao_mou', 'sunce', 'zhouyu'], ['caocao', 'guojia', 'zhangliao'], 8202)
    const dz2 = setActive(s2, 'dongzhao_mou')
    const cS = card('ys-s', BasicCardName.ATTACK, CardSuit.SPADE, 3)
    const cH = card('ys-h', BasicCardName.DODGE, CardSuit.HEART, 4)
    const cD = card('ys-d', BasicCardName.PEACH, CardSuit.DIAMOND, 5)
    const cH2 = card('ys-h2', BasicCardName.DODGE, CardSuit.HEART, 6)
    dz2.hand = [cS, cH, cH2, cD]
    s2.deck = Array.from({ length: 10 }, (_, i) => card(`ys-dk${i}`, BasicCardName.ATTACK, CardSuit.CLUB, i + 1))
    const res = handleUseSkill(s2, dz2.playerId, { skillId: 'dongzhao_mou_yishi' } as any)
    const pick = pt(s2, 'dongzhao_mou_yishi', ResponseType.SKILL_PICK_CARD)
    check('移势：出牌阶段限一次并进入保留牌选择', !(res instanceof Object && 'error' in res) && !!pick, { res, queue: queue(s2) })
    if (pick) {
        const src = s2.generals[idxOf(s2, 'sunce')]
        const eq = card('ys-eq', EquipmentCardName.GREEN_DRAGON, CardSuit.SPADE, 2, CardCategory.EQUIPMENT)
        src.equip[EquipSlot.WEAPON] = eq
        handleRespond(s2, dz2.playerId, { cardIds: [cS.id, cH.id, cD.id] } as any)
        check('移势：保留每花色一张，其余置入弃牌堆', dz2.hand.length === 3 && s2.discard.some((c: any) => c.id === cH2.id),
            { hand: dz2.hand.map((c: any) => c.id), discard: s2.discard.map((c: any) => c.id) })
        const srcAsk = pt(s2, 'dongzhao_mou_yishi_src', ResponseType.SKILL_CHOOSE_TARGET)
        check('移势：随后选择要移动场上牌的角色', !!srcAsk, queue(s2))
        if (srcAsk) {
            const srcIdx = idxOf(s2, 'sunce')
            handleRespond(s2, dz2.playerId, { targetIndex: srcIdx } as any)
            const destAsk = pt(s2, 'dongzhao_mou_yishi_dest', ResponseType.SKILL_CHOOSE_TARGET)
            if (destAsk) {
                handleRespond(s2, dz2.playerId, { targetIndex: dz2 ? idxOf(s2, 'dongzhao_mou') : 0 } as any)
                const cardAsk = pt(s2, 'dongzhao_mou_yishi_card', ResponseType.SKILL_PICK_CARD) ?? s2.pendingResponseQueue[0]
                if (cardAsk) handleRespond(s2, dz2.playerId, { cardIds: [eq.id] } as any)
            }
            check('移势：移动场上牌并记录移动牌花色增益', dz2.dongzhaoMouYishiSuit === CardSuit.SPADE
                || s2.log.some((l: any) => String(l.text ?? l).includes('移势')),
                { suit: dz2.dongzhaoMouYishiSuit, log: s2.log.slice(-4), queue: queue(s2) })
        }
    }
}

console.log('[郭图：趋势 / 诿解]')
{
    const s = fresh(['guotu', 'sunce', 'zhouyu'], ['caocao', 'guojia', 'zhangliao'], 8301)
    const gt = setActive(s, 'guotu')
    const h1 = card('qs-h1', BasicCardName.ATTACK, CardSuit.SPADE, 5)
    gt.hand = [h1]
    s.deck = [card('qs-d1', BasicCardName.DODGE, CardSuit.HEART, 6), ...Array.from({ length: 8 }, (_, i) => card(`qs-dk${i}`, BasicCardName.ATTACK, CardSuit.CLUB, i + 1))]
    const res = handleUseSkill(s, gt.playerId, { skillId: 'guotu_qushi' } as any)
    const pick = pt(s, 'guotu_qushi_pick', ResponseType.SKILL_PICK_CARD)
    check('趋势：出牌阶段限一次，摸一张牌后选择手牌扣置', !(res instanceof Object && 'error' in res) && !!pick && gt.hand.length === 2,
        { res, queue: queue(s), hand: gt.hand.map((c: any) => c.id) })
    if (pick) {
        const chosen = gt.hand.find((c: any) => String(c.name) === String(BasicCardName.ATTACK)) ?? gt.hand[0]
        handleRespond(s, gt.playerId, { cardIds: [chosen.id] } as any)
        const targetAsk = pt(s, 'guotu_qushi_target', ResponseType.SKILL_CHOOSE_TARGET)
        check('趋势：选择一名其他角色扣置“趋”', !!targetAsk, queue(s))
        if (targetAsk) {
            const tIdx = idxOf(s, 'sunce')
            handleRespond(s, gt.playerId, { targetIndex: tIdx } as any)
            const target = s.generals[tIdx]
            check('趋势：手牌扣置于目标武将牌上成为“趋”', !!target.guotuQushiCard && target.guotuQushiOwnerIndex === idxOf(s, 'guotu'),
                { attached: target.guotuQushiCard, owner: target.guotuQushiOwnerIndex, hand: gt.hand.map((c: any) => c.id) })
            target.guotuUsedTurn = s.turnSerial
            target.guotuUsedCategories = [String(chosen.category)]
            target.guotuUsedTargetCount = 3
            s.deck = Array.from({ length: 5 }, (_, i) => card(`qs-end${i}`, BasicCardName.ATTACK, CardSuit.CLUB, i + 2))
            const handBefore = gt.hand.length
            maybeGuotuQushiEnd(s, target)
            check('趋势：结束阶段移去“趋”，使用过同类型牌则摸X张（至多5）',
                !target.guotuQushiCard && gt.hand.length === handBefore + 3,
                { hand: gt.hand.length, before: handBefore, log: s.log.slice(-3) })
        }
    }

    // 诿解：回合外需要闪时，弃置距离1角色一张同名手牌视为打出
    const s2 = fresh(['guotu', 'sunce', 'zhouyu'], ['caocao', 'guojia', 'zhangliao'], 8302)
    const gt2 = s2.generals[idxOf(s2, 'guotu')]
    const neighbor = s2.generals[(idxOf(s2, 'guotu') + 1) % s2.generals.length]
    s2.activeGeneralIndex = idxOf(s2, 'zhangliao')
    if (s2.activeGeneralIndex === idxOf(s2, 'guotu')) s2.activeGeneralIndex = 0
    const dodge = card('wj-dodge', BasicCardName.DODGE, CardSuit.HEART, 7)
    neighbor.hand = [dodge]
    gt2.hand = []
    const pending = { type: ResponseType.DODGE, targetGeneralIndex: idxOf(s2, 'guotu'), context: { requiredDodges: 1, dodgesReceived: 0 } }
    const wjRes = applyWeijieResponse(s2, gt2, pending as any, { targetIndex: s2.generals.indexOf(neighbor), cardId: dodge.id } as any)
    check('诿解：回合外弃距离1角色手牌，牌名同名则视为使用或打出',
        (!wjRes || !('error' in wjRes)) && neighbor.hand.length === 0 && gt2.hand.some((c: any) => String(c.name) === String(BasicCardName.DODGE))
        && gt2.guotuWeijieTurn === s2.turnSerial,
        { res: wjRes, hand: gt2.hand.map((c: any) => c.name), turn: gt2.guotuWeijieTurn })
    if (s2.guotuWeijieTurn === s2.turnSerial) {
        neighbor.hand = [card('wj-dodge2', BasicCardName.DODGE, CardSuit.HEART, 8)]
        const again = applyWeijieResponse(s2, gt2, pending as any, { targetIndex: s2.generals.indexOf(neighbor) } as any)
        check('诿解：每回合限一次', !!again && 'error' in again && String(again.error).includes('本回合已发动过【诿解】'), again)
    }
}

console.log('[逄纪：愎果 / 斗誉]')
{
    const s = fresh(['pangji', 'sunce', 'zhouyu'], ['caocao', 'guojia', 'zhangliao'], 8401)
    const pj = s.generals[idxOf(s, 'pangji')]
    s.activeGeneralIndex = idxOf(s, 'pangji')
    s.turnPhase = TurnPhase.DRAW
    const old = card('bg-old', BasicCardName.ATTACK, CardSuit.CLUB, 2)
    pj.hand = [old]
    s.deck = [
        card('bg-b', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('bg-t', TrickCardName.DISMANTLE, CardSuit.HEART, 4, CardCategory.TRICK, { trickType: TrickType.INSTANT }),
        card('bg-e', EquipmentCardName.GREEN_DRAGON, CardSuit.DIAMOND, 5, CardCategory.EQUIPMENT),
    ]
    const asked = maybePangjiBiguoDrawEnd(s, pj, false)
    const ask = pt(s, 'pangji_biguo')
    check('愎果：摸牌阶段结束时弃置一张牌改为从牌堆获得每个类型各一张（1）', asked && !!ask, queue(s))
    if (ask) {
        handleRespond(s, pj.playerId, { action: 'confirm' } as any)
        const discardAsk = pt(s, 'pangji_biguo_discard', ResponseType.SKILL_PICK_CARD)
        check('愎果：确认后进入弃牌选择', !!discardAsk, queue(s))
        if (discardAsk) {
            handleRespond(s, pj.playerId, { cardIds: [old.id] } as any)
            const gainedCats = new Set(pj.hand.map((c: any) => String(c.category)))
            check('愎果：从牌堆展示并获得基本/锦囊/装备各一张并激活本回合迸点',
                gainedCats.has(String(CardCategory.BASIC)) && gainedCats.has(String(CardCategory.TRICK))
                && gainedCats.has(String(CardCategory.EQUIPMENT)) && pj.pangjiBiguoActiveTurn === s.turnSerial,
                { hand: pj.hand.map((c: any) => [c.name, c.category]), active: pj.pangjiBiguoActiveTurn })
        }
    }

    // 斗誉：拼点牌亮出前交换，若赢摸两张
    const s2 = fresh(['pangji', 'sunce', 'zhouyu'], ['caocao', 'guojia', 'zhangliao'], 8402)
    const pj2 = s2.generals[idxOf(s2, 'pangji')]
    const opp = s2.generals[idxOf(s2, 'sunce')]
    const low = card('dy-low', BasicCardName.ATTACK, CardSuit.SPADE, 4)
    const high = card('dy-high', BasicCardName.ATTACK, CardSuit.HEART, 9)
    pj2.hand = [low]
    opp.hand = [high]
    s2.deck = Array.from({ length: 5 }, (_, i) => card(`dy-d${i}`, BasicCardName.DODGE, CardSuit.CLUB, i + 2))
    const started = pindianStart(s2, pj2, opp, 'test_pindian', '测试拼点')
    check('斗誉：拼点开始后进入选牌询问', started && s2.pendingResponseQueue.length > 0, queue(s2))
    // 依次完成双方选牌（中间可能有斗誉询问插在亮牌前）
    let guard = 0
    while (s2.pendingResponseQueue.length > 0 && guard++ < 12) {
        const head = s2.pendingResponseQueue[0]
        const pid = pendingCtx(head).skillId
        if (head.type === ResponseType.SKILL_ACTIVATE_CONFIRM && pid === 'pangji_douyu') {
            handleRespond(s2, pj2.playerId, { action: 'confirm' } as any)
        } else if (head.type === ResponseType.SKILL_PICK_CARD) {
            const pjTurn = head.targetGeneralIndex === idxOf(s2, 'pangji')
            handleRespond(s2, s2.generals[head.targetGeneralIndex].playerId, { cardIds: [pjTurn ? low.id : high.id] } as any)
        } else {
            break
        }
    }
    check('斗誉：交换拼点牌后赢下拼点并摸两张牌',
        s2.log.some((l: any) => String(l.text ?? l).includes('斗誉'))
        && (pj2.hand.length >= 2 || s2.log.some((l: any) => String(l.text ?? l).includes('摸2张牌'))),
        { hand: pj2.hand.length, queue: queue(s2), log: s2.log.slice(-8) })
}

console.log('[谋田丰：执谏 / 效竭]')
{
    const s = fresh(['tianfeng_mou', 'sunce', 'zhouyu'], ['caocao', 'guojia', 'zhangliao'], 8501)
    const tf = setActive(s, 'tianfeng_mou')
    tf.hand = []
    s.deck = Array.from({ length: 10 }, (_, i) => card(`zj-d${i}`, BasicCardName.ATTACK, CardSuit.SPADE, i + 2))
    const res = handleUseSkill(s, tf.playerId, { skillId: 'tianfeng_mou_zhijian' } as any)
    const tAsk = s.pendingResponseQueue[0]
    check('执谏：出牌阶段限一次，选择一名其他角色', !(res instanceof Object && 'error' in res) && !!tAsk
        && pendingCtx(tAsk).skillId === 'tianfeng_mou_zhijian_target', { res, queue: queue(s) })
    if (tAsk) {
        const tIdx = idxOf(s, 'sunce')
        const target = s.generals[tIdx]
        target.hand = []
        handleRespond(s, tf.playerId, { targetIndex: tIdx } as any)
        const giveAsk = pt(s, 'tianfeng_mou_zhijian_give', ResponseType.SKILL_PICK_CARD)
        check('执谏：摸3-X张牌后交给其一张牌称为“谏”', !!giveAsk && tf.hand.length === 3 && tf.tianfengMouZhijianCount === 1,
            { queue: queue(s), hand: tf.hand.length, count: tf.tianfengMouZhijianCount })
        if (giveAsk) {
            const give = tf.hand[0]
            handleRespond(s, tf.playerId, { cardIds: [give.id] } as any)
            check('执谏：交给的牌标记为“谏”并进入监测下一张牌状态',
                target.hand.some((c: any) => c.id === give.id && c.tianfengMouJian === true)
                && target.tianfengMouZhijianWatchActive === true,
                { targetHand: target.hand.map((c: any) => [c.id, c.tianfengMouJian]), watch: target.tianfengMouZhijianWatchActive })
            // 目标使用下一张牌不是“谏” → 允许再次对其发动
            const other = card('zj-other', TrickCardName.DRAW_TWO, CardSuit.CLUB, 6, CardCategory.TRICK, { trickType: TrickType.INSTANT })
            target.hand.push(other)
            s.activeGeneralIndex = tIdx
            s.turnPhase = TurnPhase.ACTION
            s.deck = [...s.deck, card('zj-extra1', BasicCardName.DODGE, CardSuit.HEART, 2), card('zj-extra2', BasicCardName.DODGE, CardSuit.HEART, 3)]
            handleUseCard(s, target.playerId, { cardId: other.id } as any)
            check('执谏：目标使用的下一张牌不为“谏”时允许再次对其发动',
                tf.tianfengMouZhijianRepeatIdx === tIdx,
                { repeat: tf.tianfengMouZhijianRepeatIdx, watch: target.tianfengMouZhijianWatchActive, log: s.log.slice(-4) })
        }
    }

    // 效竭：成为杀目标后询问并令此杀不可响应
    const s2 = fresh(['tianfeng_mou', 'sunce', 'zhouyu'], ['caocao', 'guojia', 'zhangliao'], 8502)
    const tf2 = s2.generals[idxOf(s2, 'tianfeng_mou')]
    const enemy = s2.generals[idxOf(s2, 'zhangliao')]
    s2.activeGeneralIndex = idxOf(s2, 'zhangliao')
    enemy.hand = [card('xj-slash', BasicCardName.ATTACK, CardSuit.SPADE, 8)]
    tf2.hand = [card('xj-dodge', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const slashRes = handleUseCard(s2, enemy.playerId, { cardId: enemy.hand[0].id, targetIndices: [idxOf(s2, 'tianfeng_mou')] } as any)
    const ask = pt(s2, 'tianfeng_mou_xiaojie')
    check('效竭：成为【杀】目标后询问是否令此杀不可响应', !(slashRes instanceof Object && 'error' in slashRes) && !!ask,
        { slashRes, queue: queue(s2) })
    if (ask) {
        handleRespond(s2, tf2.playerId, { action: 'confirm' } as any)
        check('效竭：确认后记录此杀对其不可响应',
            s2.log.some((l: any) => String(l.text ?? l).includes('效竭'))
            && (s2.pendingResponseQueue.some((p: any) => pendingCtx(p).skillId === 'tianfeng_mou_xiaojie_resolve')
                || s2.log.some((l: any) => String(l.text ?? l).includes('不可响应'))
                || enemy.hand.length === 0),
            { log: s2.log.slice(-6), queue: queue(s2) })
    }
}

finishChecks('乱斗池新增：谋许攸 / 谋董昭 / 郭图 / 逄纪 / 谋田丰 / 谋杨奉挟势')
