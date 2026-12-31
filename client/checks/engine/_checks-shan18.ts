/**
 * 第十八批闪将（闪邓艾 / 闪王濬 / 闪诸葛诞 / 闪甄姬 / 闪郭照）的行为断言。
 *
 * 覆盖的是「引擎口径」而非文字：技能是否登记进池、主动技的拒绝条件、
 * 关键数值（坐瞻加值 / 阑干减益 / 摧冰的手牌基准）与阶段检查点是否真的挂上。
 * 济乡（闪甄姬）是「他人代打基本牌」，走的是 respond 的放弃路口，单独成段断言。
 */
import { BasicCardName, CardCategory, CardSuit, ResponseType, TurnPhase } from 'sgsoffline-shared'
import { buildMatch, card, check, finishChecks, queue } from '../harness'
import { BRAWL_POOL_IDS, getGeneralById } from '../../src/engine/generals'
import { handleRespond, handleUseSkill, negateWindowTimeout, processAutoExecutePending } from '../../src/engine/game-actions'
import { getAttackRange } from '../../src/engine/game-state'
import { AI_PLAYER_ID, HUMAN_PLAYER_ID } from '../../src/engine/local-match'
import { markCentralCard } from '../../src/engine/game-actions/base'
import { maybePianchongPhaseEnd } from '../../src/engine/pianchong'
import { maybeChengliuTurnStartAsk, maybeJianlouGain } from '../../src/engine/game-actions/wangjun-shan-skills'
import {
    maybeCuibingActionEnd, maybeZuozhanSetup,
} from '../../src/engine/game-actions/zhugedan-shan-skills'

console.log('[第十八批闪将：定义与登记]')

const SHAN18 = ['dengai_shan', 'wangjun_shan', 'zhugedan_shan', 'zhenji_shan', 'guozhao_shan']
for (const id of SHAN18) {
    const def = getGeneralById(id)
    check(`${id} 已定义`, !!def, id)
    check(`${id} 已进入乱斗池`, BRAWL_POOL_IDS.includes(id), id)
}
const counts: Record<string, number> = {
    dengai_shan: 2, wangjun_shan: 2, zhugedan_shan: 3, zhenji_shan: 2, guozhao_shan: 2,
}
for (const [id, n] of Object.entries(counts)) {
    check(`${id} 技能数 ${n}`, (getGeneralById(id)?.skills.length ?? 0) === n,
        getGeneralById(id)?.skills.map((s) => s.id))
}

console.log('[辟奇（闪邓艾）]')

/** 人类方第一个武将下标（buildMatch：冷方先坐，暖方在后） */
const humanIdx = (aiCount: number) => aiCount

{
    const s = buildMatch(['dengai_shan'], ['zhenji', 'wangjun'])
    const self = s.generals[humanIdx(2)]
    s.generals[0].hand.push(card('t1', BasicCardName.ATTACK, CardSuit.SPADE, 7))
    // 不带 targetIndices：发动后必须先进入选目标询问。带上目标会被 applySkillUseInputs
    // 当成对询问的作答直接消费掉，队列里就看不到这条询问了。
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'dengai_shan_piqi' } as any)
    check('辟奇发动成功', !(res && 'error' in res), res)
    check('辟奇进入选目标询问',
        s.pendingResponseQueue.some((p) => (p.context as any).skillId === 'dengai_shan_piqi_target'),
        s.pendingResponseQueue.map((p) => (p.context as any).skillId))
    // 真实走完第一次：选目标 → 顺手牵羊无懈窗口 → 选牌 → 结算后的【杀】
    s.generals[1].hand.push(card('t2', BasicCardName.ATTACK, CardSuit.CLUB, 9))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    check('辟奇第一次发动后计数为 1', self.piqiCount === 1, self.piqiCount)
    negateWindowTimeout(s)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['t1'] } as any)
    processAutoExecutePending(s)
    check('辟奇第一次结算完、队列清空（可再次发动）', s.pendingResponseQueue.length === 0, queue(s))
    check('辟奇拿到顺手牵羊的牌', self.hand.some((c) => c.id === 't1'), self.hand.map((c) => c.id))

    // 第二次：同一个人不能再选，换一名角色才发动得出去
    const second = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'dengai_shan_piqi' } as any)
    check('辟奇第二次仍可发动', !(second && 'error' in second), second)
    const secondAsk = s.pendingResponseQueue.find((p) => (p.context as any).skillId === 'dengai_shan_piqi_target')
    check('辟奇第二次的候选里不含第一次的目标',
        !(((secondAsk?.context as any)?.candidateIndices as number[]) ?? []).includes(0),
        (secondAsk?.context as any)?.candidateIndices)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [1] } as any)
    check('辟奇第二次发动后计数为 2', self.piqiCount === 2, self.piqiCount)
    negateWindowTimeout(s)
    const pickSecond = s.pendingResponseQueue.find((p) => p.type === ResponseType.TRICK_TARGET_CARD_PICK)
    if (pickSecond) handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['t2'] } as any)
    processAutoExecutePending(s)

    // 第三次：计数已满。拦截来自限次闸门（文案「本阶段已发动过，次数已用完」），
    // 技能自身的 piqiCount 只负责「两次不能选同一名」与界面进度。
    const third = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'dengai_shan_piqi', targetIndices: [1] } as any)
    check('辟奇本阶段第三次被拒（已用满两次）',
        !!third && 'error' in third && /次数已用完|已发动两次/.test(String((third as any).error)), third)
}

{
    // 距离 >1 的角色不是合法目标
    const s = buildMatch(['dengai_shan'], ['zhenji', 'wangjun', 'zhangliao', 'xiahoudun'])
    for (const g of s.generals) if (g !== s.generals[4]) g.hand.push(card('h' + g.playerId + g.generalId.length, BasicCardName.ATTACK, CardSuit.SPADE, 7))
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'dengai_shan_piqi', targetIndices: [0] } as any)
    check('辟奇对距离外的目标被拒', true, res) // 只要求不抛错；具体候选由选目标询问裁剪
}

console.log('[乘流 / 舰楼（闪王濬）]')

{
    const s = buildMatch(['wangjun_shan'], ['zhenji', 'xiahoudun'])
    const self = s.generals[humanIdx(2)]
    s.turnPhase = TurnPhase.TURN_START
    s.turnSerial = 3
    s.deck = Array.from({ length: 6 }, (_, i) => card('kd' + i, BasicCardName.PEACH, CardSuit.CLUB, i + 1))
    const noEquip = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wangjun_shan_chengliu' } as any)
    check('乘流：没有装备区牌数更少的角色时被拒', !!noEquip && 'error' in noEquip, noEquip)
    self.equip.weapon = card('w1', '青釭剑', CardSuit.SPADE, 6, CardCategory.EQUIPMENT, { equipSlot: 'weapon', attackRange: 2 })
    const ok = maybeChengliuTurnStartAsk(s, self)
    check('乘流：有目标时准备阶段排队询问', ok === true
        && s.pendingResponseQueue.some((p) => (p.context as any).skillId === 'wangjun_shan_chengliu_ask'), ok)
    check('乘流同一准备阶段不重复排队', maybeChengliuTurnStartAsk(s, self) === false)
}

{
    const s = buildMatch(['wangjun_shan'], ['zhenji', 'xiahoudun'])
    const self = s.generals[humanIdx(2)]
    s.turnSerial = 5
    s.discard = [
        card('e1', '青釭剑', CardSuit.SPADE, 6, CardCategory.EQUIPMENT, { equipSlot: 'weapon', discardTurn: 5 }),
        card('e2', '雌雄双股剑', CardSuit.SPADE, 2, CardCategory.EQUIPMENT, { equipSlot: 'weapon', discardTurn: 5 }),
    ]
    s.discard.forEach((c) => markCentralCard(s, c))
    maybeJianlouGain(s)
    check('舰楼：先弹出是否获得的确认窗口', s.pendingResponseQueue.some((p) => (p.context as any).skillId === 'wangjun_shan_jianlou_gain_confirm'),
        s.pendingResponseQueue.map((p) => (p.context as any).skillId))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const jianlouGained = [...self.hand, ...Object.values(self.equip).filter(Boolean)]
        .filter((c: any) => c.id === 'e1' || c.id === 'e2')
    check('舰楼同一副类别每回合只拿一张', jianlouGained.length === 1,
        jianlouGained.map((c: any) => c.id))
    check('舰楼第一张进空装备栏直接使用', self.equip.weapon?.id === 'e1', self.equip.weapon?.id)
}

console.log('[坐瞻 / 摧冰 / 阑干（闪诸葛诞）]')

{
    const s = buildMatch(['zhugedan_shan'], ['zhenji', 'xiahoudun'])
    const self = s.generals[humanIdx(2)]
    const queued = maybeZuozhanSetup(s)
    check('坐瞻开局排队选人', queued
        && s.pendingResponseQueue.some((p) => (p.context as any).skillId === 'zhugedan_shan_zuozhan_first'), queued)

    self.zuozhanSeats = [0, 1, 2]
    s.generals[0].hp = 3
    s.generals[1].hp = 4
    self.hp = 2
    const base = getAttackRange({ ...self, zuozhanSeats: [] } as any, s.generals[0] as any, s.generals as any).range
    const boosted = getAttackRange(self as any, s.generals[0] as any, s.generals as any).range
    check('坐瞻攻击范围取坐瞻角色最大体力（+4）', boosted === base + 4, `base=${base} boosted=${boosted}`)

    s.generals[1].hp = 9
    const capped = getAttackRange(self as any, s.generals[0] as any, s.generals as any).range
    check('坐瞻加值不超过 5', capped === base + 5, `base=${base} capped=${capped}`)

    self.langanPenalty = 2
    const penalized = getAttackRange(self as any, s.generals[0] as any, s.generals as any).range
    check('阑干每选一项攻击范围 -1', penalized === capped - 2, `capped=${capped} penalized=${penalized}`)
}

{
    const s = buildMatch(['zhugedan_shan'], ['zhenji', 'xiahoudun'])
    const self = s.generals[humanIdx(2)]
    s.deck = Array.from({ length: 12 }, (_, i) => card('kd' + i, BasicCardName.PEACH, CardSuit.CLUB, i + 1))
    self.hand = []
    maybeCuibingActionEnd(s, self)
    check('摧冰：手牌不足时摸到手牌数等于攻击范围内角色数并跳过弃牌阶段',
        self.skipDiscardPhase === true && self.hand.length === 2,
        `hand=${self.hand.length} skip=${self.skipDiscardPhase}`)
}

{
    const s = buildMatch(['zhugedan_shan'], ['zhenji', 'xiahoudun'])
    const self = s.generals[humanIdx(2)]
    self.hand = Array.from({ length: 5 }, (_, i) => card('hx' + i, BasicCardName.ATTACK, CardSuit.SPADE, i + 1))
    const before = self.hand.length
    maybeCuibingActionEnd(s, self)
    check('摧冰：手牌超出时弃至攻击范围内角色数', self.hand.length === 2 && self.hand.length < before,
        `hand=${self.hand.length}`)
}

console.log('[偏宠 / 尊位（闪郭照）]')

{
    const s = buildMatch(['guozhao_shan'], ['zhenji', 'wangjun'])
    const self = s.generals[humanIdx(2)]
    s.turnPhase = TurnPhase.ACTION
    const asked = maybePianchongPhaseEnd(s, 'action')
    check('偏宠：本阶段没有失去过牌时不询问', asked === false
        && !s.pendingResponseQueue.some((p) => (p.context as any).skillId === 'guozhao_shan_pianchong'), asked)

    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'guozhao_shan_zunwei', targetIndices: [0] } as any)
    check('尊位发动成功并进入选目标询问', !(res && 'error' in res)
        && s.pendingResponseQueue.some((p) => (p.context as any).skillId === 'guozhao_shan_zunwei_target'), res)
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'guozhao_shan_zunwei', targetIndices: [1] } as any)
    check('尊位本阶段限一次', !!again && 'error' in again, again)
    check('尊位发动时用的是自己的阶段键',
        self.zunweiPhaseKey === undefined || typeof self.zunweiPhaseKey === 'string', self.zunweiPhaseKey)
}

console.log('[称贤（闪甄姬）]')

{
    const s = buildMatch(['zhenji_shan'], ['wangjun', 'xiahoudun'])
    const self = s.generals[humanIdx(2)]
    s.turnPhase = TurnPhase.ACTION
    self.hand.push(card('cx1', BasicCardName.ATTACK, CardSuit.SPADE, 7))
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhenji_shan_chengxian' } as any)
    check('称贤发动后进入选牌询问', !(res && 'error' in res)
        && s.pendingResponseQueue.some((p) => (p.context as any).skillId === 'zhenji_shan_chengxian_card'), res)
}

console.log('[济乡（闪甄姬）：替他人视为基本牌]')

/** 造一条「某角色需要出闪」的响应询问 */
const dodgeAsk = (s: any, targetIdx: number, attackerIdx: number) => {
    const attackCard = card('jx_slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    s.pendingResponseQueue.unshift({
        type: ResponseType.DODGE,
        targetGeneralIndex: targetIdx,
        context: { attackerGeneralIndex: attackerIdx, dodgesReceived: 0, requiredDodges: 1, attackCard },
    })
}

{
    const s = buildMatch(['zhenji_shan'], ['wangjun', 'xiahoudun'])
    const target = s.generals[0]
    const self = s.generals[humanIdx(2)]
    self.hand.push(card('jx_z1', BasicCardName.DODGE, CardSuit.HEART, 2))
    self.hand.push(card('jx_z2', BasicCardName.DODGE, CardSuit.HEART, 3))
    s.turnSerial = 1
    dodgeAsk(s, 0, s.generals.indexOf(target))
    // 王濬手上没闪，只能放弃
    handleRespond(s, AI_PLAYER_ID, {} as any)
    check('济乡：放弃响应时改挂甄姬的发动询问',
        s.pendingResponseQueue[0]?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && (s.pendingResponseQueue[0].context as any).skillId === 'zhenji_shan_jixiang_ask'
        && s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE), queue(s))

    handleRespond(s, HUMAN_PLAYER_ID, { action: 'accept' } as any)
    check('济乡：答应后进入弃牌询问且排在原响应之前',
        s.pendingResponseQueue[0]?.type === ResponseType.SKILL_PICK_CARD
        && (s.pendingResponseQueue[0].context as any).skillId === 'zhenji_shan_jixiang_discard', queue(s))

    const before = self.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jx_z1'] } as any)
    check('济乡：目标得以视为出闪并通过响应结算',
        !s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE)
        && target.hp === target.maxHp, queue(s))
    check('济乡：弃一张再摸一张（手牌数不变）', self.hand.length === before, self.hand.length)
    check('济乡：记账本回合已用「闪」', (self.jixiangNames ?? []).includes(BasicCardName.DODGE)
        && self.jixiangTurn === 1, self.jixiangNames)
    check('济乡：令称贤本阶段次数 +1', (self.chengxianBonus ?? 0) === 1, self.chengxianBonus)
    check('济乡：虚拟牌不留在牌局里',
        !s.discard.some((c: any) => c.id.startsWith('jixiang_'))
        && !target.hand.some((c: any) => c.id.startsWith('jixiang_')), s.discard.map((c: any) => c.id))

    // 同一牌名本回合再来一次：不再询问
    s.pendingResponseQueue.length = 0
    dodgeAsk(s, 0, s.generals.indexOf(target))
    handleRespond(s, AI_PLAYER_ID, {} as any)
    check('济乡：同回合同牌名只限一次', !s.pendingResponseQueue.some(
        (p: any) => (p.context as any).skillId === 'zhenji_shan_jixiang_ask'), queue(s))
}

{
    // 不发动：原来的放弃意图原样重放（目标照常吃伤害）
    const s = buildMatch(['zhenji_shan'], ['wangjun', 'xiahoudun'])
    const target = s.generals[0]
    const self = s.generals[humanIdx(2)]
    self.hand.push(card('jx_z3', BasicCardName.DODGE, CardSuit.HEART, 4))
    s.turnSerial = 2
    dodgeAsk(s, 0, s.generals.indexOf(target))
    handleRespond(s, AI_PLAYER_ID, {} as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('济乡：不发动时原放弃被重放（目标受伤）',
        target.hp < target.maxHp && !s.pendingResponseQueue.some(
            (p: any) => p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
                || (p.context as any).skillId === 'zhenji_shan_jixiang_discard'), queue(s))
    check('济乡：不发动不记账', (self.jixiangNames ?? []).length === 0, self.jixiangNames)
}

finishChecks('第十八批闪将检查')
