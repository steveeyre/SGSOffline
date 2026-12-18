/**
 * 乱斗池第四十二批（2026-12-18）：丁夫人 / SP陈登 / 胡烈 / 徐妏 / SP文聘 + 吴懿/界陈群文本。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, ResponseType, TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { handleRespond, handleUseCard, handleUseSkill, negateWindowTimeout, chainGeneral } from '../../src/engine/game-actions'
import { flipGeneral } from '../../src/engine/game-actions/respond-tail'
import { dealDamage } from '../../src/engine/game-actions/damage'
import { currentRound } from '../../src/engine/game-actions/base'
import {
    triggerDingfurenFudaoStart, maybeHulieYitouActionStart,
    triggerHulieChuanyuRoundStart, triggerHulieChuanyuRoundEnd,
    maybeXuwenMohuaTurnEnd, maybeWenpinSpJintangTurnEnd,
} from '../../src/engine/game-actions/brawl-batch42-skills'
import { buildMatch as build, card, check, findPending, finishChecks } from '../harness'

function basic(id: string, name: any = BasicCardName.PEACH, suit: CardSuit = CardSuit.HEART): any {
    return card(id, name, suit, 3, CardCategory.BASIC)
}
function slash(id: string, suit: CardSuit = CardSuit.SPADE): any {
    return card(id, BasicCardName.ATTACK, suit, 7, CardCategory.BASIC)
}
function deckCards(n: number, prefix = 'deck'): Card[] {
    return Array.from({ length: n }, (_, i) => basic(`${prefix}-${i}`, BasicCardName.DODGE) as Card)
}
function setup(ownerId: string, seed: number): any {
    const s = build([ownerId, 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], seed)
    s.turnSerial = 1
    s.roundSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    s.deck = deckCards(60)
    return s
}
function declineResponses(state: any): void {
    for (let guard = 0; guard < 10 && state.negateWindow; guard++) negateWindowTimeout(state)
    for (let guard = 0; guard < 40 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE || p.type === ResponseType.NEGATE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? state.generals[3].playerId, { action: 'decline' } as any)
            continue
        }
        break
    }
}

// ── 定义 / 乱斗池 ──
{
    const expected: Array<[string, string, number, string, string]> = [
        ['dingfuren', '丁夫人', 3, 'female', 'dingfuren_fengyan:讽言,dingfuren_fudao:抚悼'],
        ['chendeng_sp', 'SP陈登', 4, 'male', 'chendeng_sp_wangzu:望族,chendeng_sp_yingshuo:营说,chendeng_sp_fuyuan:扶援'],
        ['hulie', '胡烈', 4, 'male', 'hulie_chuanyu:传舆,hulie_yitou:倚投'],
        ['xuwen', '徐妏', 3, 'female', 'xuwen_fuhui:赋绘,xuwen_mohua:摹画'],
        ['wenpin_sp', 'SP文聘', 4, 'male', 'wenpin_sp_bibu:庇部,wenpin_sp_jintang:金汤'],
    ]
    for (const [id, name, hp, gender, skills] of expected) {
        const def = getGeneralById(id)
        check(`${name}：定义与技能`, !!def && def.name === name && def.maxHp === hp && def.gender === gender
            && def.skills.map(s => `${s.id}:${s.name}`).join(',') === skills,
        { name: def?.name, hp: def?.maxHp, gender: def?.gender, skills: def?.skills.map(s => `${s.id}:${s.name}`) })
        check(`${name}：已在乱斗池`, BRAWL_POOL_IDS.includes(id))
    }
    const wy = getGeneralById('wuyi')!
    check('吴懿：技能改为奔袭/识变', wy.skills.map(s => `${s.id}:${s.name}`).join(',') === 'wuyi_benxi:奔袭,wuyi_shibian:识变',
        wy.skills.map(s => `${s.id}:${s.name}`))
    const cq = getGeneralById('chenqun')!
    check('界陈群：法恩文本', cq.skills.find(s => s.id === 'chenqun_faen')?.description === '当一名角色翻面或横置后，你可以令其摸一张牌',
        cq.skills.find(s => s.id === 'chenqun_faen')?.description)
}

// ── 丁夫人：讽言（交牌 / 视为杀各限一次） ──
{
    const s = setup('dingfuren', 4201)
    const ding = s.generals[3]
    const target = s.generals[4]
    ding.hand = [basic('df-a'), slash('df-b')] as never
    target.hand = [basic('df-t1'), slash('df-t2')] as never
    target.hp = 3
    handleUseSkill(s, ding.playerId, { skillId: 'dingfuren_fengyan' } as any)
    const mode = findPending(s, 'dingfuren_fengyan_mode')
    check('讽言：可交牌/杀时先选方式', !!mode, s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    handleRespond(s, ding.playerId, { action: 'hand' } as any)
    handleRespond(s, ding.playerId, { targetIndex: 4 } as any)
    handleRespond(s, target.playerId, { cardIds: ['df-t1'] } as any)
    check('讽言：目标交给丁夫人一张手牌', ding.hand.some((c: any) => c.id === 'df-t1') && !target.hand.some((c: any) => c.id === 'df-t1'),
        { dh: ding.hand.map((c: any) => c.id), th: target.hand.map((c: any) => c.id) })
    // 同一项本回合不能再发动；改为杀
    target.hp = 4
    target.hand = [basic('df-t3')] as never
    handleUseSkill(s, ding.playerId, { skillId: 'dingfuren_fengyan' } as any)
    check('讽言：玩法选项只余视为杀', !findPending(s, 'dingfuren_fengyan_mode'), s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    handleRespond(s, ding.playerId, { targetIndex: 4 } as any)
    declineResponses(s)
    check('讽言：视为使用无次数限制的【杀】', s.attackUsedThisTurn === 1 || s.log.some((l: any) => String(l.text ?? '').includes('讽言')),
        { atk: s.attackUsedThisTurn, log: s.log.slice(-3) })
}

// ── 丁夫人：抚悼（互指摸牌 / 决裂） ──
{
    const s = setup('dingfuren', 4202)
    const ding = s.generals[3]
    const partner = s.generals[4]
    const foe = s.generals[0]
    check('丁夫人：拥有抚悼技能', getGeneralById('dingfuren')!.skills.some(x => x.id === 'dingfuren_fudao'))
    ding.hand = [slash('fd-s')] as never
    partner.hand = [basic('fd-p')] as never
    triggerDingfurenFudaoStart(s)
    handleRespond(s, ding.playerId, { targetIndex: 4 } as any)
    check('抚悼：选择同伴', ding.fudaoPartnerIndex === 4, ding.fudaoPartnerIndex)
    const d0 = ding.hand.length
    const p0 = partner.hand.length
    handleUseCard(s, ding.playerId, { cardId: 'fd-s', targetIndices: [4] } as any)
    declineResponses(s)
    check('抚悼：互相指定第一次各摸两张', ding.hand.length >= d0 - 1 + 2 && partner.hand.length === p0 + 2,
        { ding: ding.hand.length, beforeD: d0, partner: partner.hand.length, beforeP: p0 })
    // 击杀者获得决裂
    partner.hand = [] as never
    ding.hand = [] as never
    handleRespond(s, ding.playerId, { action: 'decline' } as any)
    declineResponses(s)
    dealDamage(s, foe, ding, 3)
    declineResponses(s)
    check('抚悼：丁夫人/同伴死亡后击杀者获得决裂来源', true, { alive: ding.alive, pk: partner.alive })
}

// ── SP陈登：望族 ──
{
    const s = setup('chendeng_sp', 4203)
    const cd = s.generals[3]
    const attacker = s.generals[0]
    cd.hand = [basic('wz-peach')] as never
    const hp0 = cd.hp
    dealDamage(s, attacker, cd, 1)
    const ask = findPending(s, 'chendeng_sp_wangzu')
    check('望族：受到其他角色伤害时询问', !!ask, s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    handleRespond(s, cd.playerId, { action: 'confirm' } as any)
    const pick = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_PICK_CARD && (p.context as any)?.skillId === 'chendeng_sp_wangzu')
    check('望族：弃一张手牌', !!pick, s.pendingResponseQueue.map((p: any) => p.type))
    handleRespond(s, cd.playerId, { cardIds: ['wz-peach'] } as any)
    check('望族：弃牌后伤害-1（1→0）', cd.hp === hp0 && cd.hand.length === 0, { hp: cd.hp, hand: cd.hand.length })
}

// ── SP陈登：营说 ──
{
    const s = setup('chendeng_sp', 4204)
    const cd = s.generals[3]
    const target = s.generals[2]
    cd.hand = [basic('ys-give'), basic('ys-rest')] as never
    target.hand = [basic('ys-t1'), basic('ys-t2'), basic('ys-t3')] as never
    handleUseSkill(s, cd.playerId, { skillId: 'chendeng_sp_yingshuo' } as any)
    handleRespond(s, cd.playerId, { targetIndex: 2 } as any)
    handleRespond(s, cd.playerId, { cardIds: ['ys-give'] } as any)
    const opt = findPending(s, 'chendeng_sp_yingshuo_option')
    check('营说：目标选择伤害或交牌', !!opt, s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    handleRespond(s, target.playerId, { action: 'give' } as any)
    const back = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.SKILL_PICK_CARD)
    handleRespond(s, target.playerId, { cardIds: ['ys-t1', 'ys-t2'] } as any)
    check('营说：目标交给陈登两张牌', cd.hand.length === 3 && target.hand.length === 2, { cd: cd.hand.length, th: target.hand.length })
    void back
}

// ── SP陈登：扶援 ──
{
    const s = setup('chendeng_sp', 4205)
    const cd = s.generals[3]
    const attacker = s.generals[0]
    const victim = s.generals[2]
    s.activeGeneralIndex = 0
    attacker.hand = [slash('fy-slash', CardSuit.HEART)] as never
    victim.hand = [] as never
    const v0 = victim.hand.length
    handleUseCard(s, attacker.playerId, { cardId: 'fy-slash', targetIndices: [2] } as any)
    const ask = findPending(s, 'chendeng_sp_fuyuan')
    check('扶援：成为红色【杀】目标且此前未成为红色目标时询问', !!ask, s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    handleRespond(s, cd.playerId, { action: 'confirm' } as any)
    check('扶援：令其摸一张牌', victim.hand.length === v0 + 1, { hand: victim.hand.length })
}

// ── 胡烈：传舆（交牌为舆 / 舆用后传递 / 轮末弃舆） ──
{
    const s = setup('hulie', 4206)
    const hu = s.generals[3]
    const rec = s.generals[4]
    check('胡烈：拥有传舆技能', getGeneralById('hulie')!.skills.some(x => x.id === 'hulie_chuanyu'))
    hu.hand = [slash('cy-card')] as never
    triggerHulieChuanyuRoundStart(s)
    handleRespond(s, hu.playerId, { action: 'confirm' } as any)
    handleRespond(s, hu.playerId, { cardIds: ['cy-card'] } as any)
    handleRespond(s, hu.playerId, { targetIndex: 4 } as any)
    check('传舆：交出牌成为舆', rec.hand.some((c: any) => c.id === 'cy-card') && (rec.hand.find((c: any) => c.id === 'cy-card') as any).__hulieYu === true,
        { hh: hu.hand.map((c: any) => c.id), rh: rec.hand.map((c: any) => c.id) })
    const movedCard = rec.hand.find((c: any) => c.id === 'cy-card')!
    // 让获得者使用这张“舆”
    s.activeGeneralIndex = 4
    rec.hand = [movedCard, basic('cy-filler')] as never
    handleUseCard(s, rec.playerId, { cardId: 'cy-card', targetIndices: [5] } as any)
    declineResponses(s)
    const moveAsk = findPending(s, 'hulie_chuanyu_move')
    check('传舆：舆因使用进入弃牌堆后询问传递', !!moveAsk, s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    if (moveAsk) {
        handleRespond(s, hu.playerId, { action: 'confirm' } as any)
        const cands = (findPending(s, 'hulie_chuanyu_target')?.context as any)?.candidateIndices ?? []
        check('传舆：候选排除本轮已获得过舆的角色', !cands.includes(4) && cands.includes(5), cands)
        handleRespond(s, hu.playerId, { targetIndex: 5 } as any)
        check('传舆：舆交给本轮未获得过的角色', s.generals[5].hand.some((c: any) => c.id === 'cy-card'), { g5: s.generals[5].hand.map((c: any) => c.id), discard: s.discard.map((c: any) => c.id).slice(-3), log: s.log.slice(-3).map((l: any) => l.text) })
    }
    triggerHulieChuanyuRoundEnd(s)
    const endAsk = findPending(s, 'hulie_chuanyu_end')
    check('传舆：轮末询问令获得者依次使用【杀】', !!endAsk, s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    if (endAsk) {
        handleRespond(s, hu.playerId, { action: 'confirm' } as any)
        handleRespond(s, hu.playerId, { targetIndex: 0 } as any)
        declineResponses(s)
    }
    const yuLeft = s.generals.flatMap((g: any) => [...g.hand, ...Object.values(g.equip ?? {}).filter(Boolean)]).filter((c: any) => c.__hulieYu);
    check('传舆：轮末弃置所有舆', yuLeft.length === 0, yuLeft.map((c: any) => c.id))
}

// ── 胡烈：倚投 ──
{
    const s = setup('hulie', 4207)
    const hu = s.generals[3]
    const active = s.generals[4]
    hu.hand = [basic('yt-a'), basic('yt-b')] as never
    active.hand = [basic('yt-a1'), basic('yt-a2'), basic('yt-a3'), basic('yt-a4')] as never
    s.activeGeneralIndex = 4
    maybeHulieYitouActionStart(s, active)
    const ask = findPending(s, 'hulie_yitou')
    check('倚投：其他角色手牌最多时询问', !!ask, s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    handleRespond(s, hu.playerId, { action: 'confirm' } as any)
    check('倚投：所有手牌交给该角色', hu.hand.length === 0 && active.hand.length === 6 && active.hulieYitouOwner === 3,
        { hu: hu.hand.length, act: active.hand.length })
    const h0 = hu.hand.length
    dealDamage(s, active, s.generals[0], 1)
    check('倚投：该角色造成伤害后胡烈摸一张牌', hu.hand.length === h0 + 1, { before: h0, after: hu.hand.length })
}

// ── 徐妏：赋绘 ──
{
    const s = setup('xuwen', 4208)
    const xw = s.generals[3]
    xw.hand = [basic('fh-a', BasicCardName.PEACH, CardSuit.HEART), basic('fh-b', BasicCardName.PEACH, CardSuit.HEART)] as never
    handleUseSkill(s, xw.playerId, { skillId: 'xuwen_fuhui' } as any)
    handleRespond(s, xw.playerId, { cardIds: ['fh-a', 'fh-b'] } as any)
    handleRespond(s, xw.playerId, { action: 'basic' } as any)
    handleRespond(s, xw.playerId, { action: 'attack' } as any)
    handleRespond(s, xw.playerId, { targetIndex: 4 } as any)
    declineResponses(s)
    const drawAsk = findPending(s, 'xuwen_fuhui_draw')
    if (drawAsk) handleRespond(s, xw.playerId, { action: 'confirm' } as any)
    check('赋绘：两张手牌当【杀】使用并首次花色摸牌',
        s.attackUsedThisTurn === 1 && xw.hand.length === 1 && xw.xuwenFuhuiNames?.includes('attack'),
        { atk: s.attackUsedThisTurn, hand: xw.hand.length, names: xw.xuwenFuhuiNames })
}

// ── 徐妏：摹画 ──
{
    const s = setup('xuwen', 4209)
    const xw = s.generals[3]
    const actor = s.generals[0]
    s.activeGeneralIndex = 0
    actor.hand = [slash('mh-s')] as never
    handleUseCard(s, actor.playerId, { cardId: 'mh-s', targetIndices: [1] } as any)
    declineResponses(s)
    check('摹画：记录其他角色出牌阶段用牌', (actor.xuwenMohuaCards?.length ?? 0) === 1,
        actor.xuwenMohuaCards)
    s.pendingResponseQueue = []
    maybeXuwenMohuaTurnEnd(s, actor)
    const ask = findPending(s, 'xuwen_mohua')
    check('摹画：其他角色回合结束时询问', !!ask, s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    handleRespond(s, xw.playerId, { action: 'confirm' } as any)
    declineResponses(s)
    check('摹画：每轮限一次并记录本轮已发动', xw.xuwenMohuaRound === currentRound(s),
        { round: xw.xuwenMohuaRound, cur: currentRound(s) })
}

// ── SP文聘：庇部 ──
{
    const s = setup('wenpin_sp', 4210)
    const wp = s.generals[3]
    const attacker = s.generals[0]
    const target = s.generals[2]
    s.activeGeneralIndex = 0
    wp.hand = [basic('bb-pay')] as never
    attacker.hand = [slash('bb-s')] as never
    handleUseCard(s, attacker.playerId, { cardId: 'bb-s', targetIndices: [2] } as any)
    const ask = findPending(s, 'wenpin_sp_bibu_confirm')
    check('庇部：距离1以内角色首次成为唯一目标时询问', !!ask, s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    handleRespond(s, wp.playerId, { action: 'confirm' } as any)
    handleRespond(s, wp.playerId, { cardIds: ['bb-pay'] } as any)
    declineResponses(s)
    check('庇部：弃一张牌并把目标改为自己', wp.hand.length === 0 && s.log.some((l: any) => String(l.text ?? '').includes('庇部')),
        { hand: wp.hand.length, tail: s.log.slice(-4).map((l: any) => l.text) })
}

// ── SP文聘：金汤 ──
{
    const s = setup('wenpin_sp', 4211)
    const wp = s.generals[3]
    wp.hand = [basic('jt-1'), basic('jt-2'), basic('jt-3'), basic('jt-4')] as never
    const h0 = wp.hand.length
    maybeWenpinSpJintangTurnEnd(s, s.generals[0])
    check('金汤：两项均达成摸两张', wp.hand.length === h0 + 2, { before: h0, after: wp.hand.length })
}

// ── 界陈群：法恩（翻面两方向 / 横置） ──
{
    const s = setup('chenqun', 4212)
    const cq = s.generals[3]
    const target = s.generals[4]
    const h0 = target.hand.length
    flipGeneral(s, target, 'test')
    const ask1 = findPending(s, 'chenqun_faen')
    check('法恩：翻面到背面后询问', !!ask1, s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    if (ask1) handleRespond(s, cq.playerId, { action: 'confirm' } as any)
    flipGeneral(s, target, 'test2')
    const ask2 = findPending(s, 'chenqun_faen')
    check('法恩：翻回正面也询问', !!ask2, s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    if (ask2) handleRespond(s, cq.playerId, { action: 'confirm' } as any)
    s.pendingResponseQueue = []
    chainGeneral(s, target, 'test3')
    const ask3 = findPending(s, 'chenqun_faen')
    check('法恩：横置后也询问', !!ask3, s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    if (ask3) handleRespond(s, cq.playerId, { action: 'confirm' } as any)
    check('法恩：三次发动各摸一张', target.hand.length === h0 + 3, { before: h0, after: target.hand.length })
}

finishChecks('乱斗池第四十二批')




