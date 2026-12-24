/**
 * 技能实现：张嶷（捐往 / 矢志）、马伦（辩眉 / 营盈）、王濬（踏浪 / 乘流）。
 *
 * 断言目标：每条技能至少一条行为断言。
 * 运行：node scripts/run-engine-checks.mjs checks/engine/_checks-zhangni.ts
 */
import { CardSuit, TurnPhase } from 'sgsoffline-shared'
import { card, check, buildMatch as build, finishChecks } from '../harness'
import { getGeneralById } from '../../src/engine/generals'
import { handleRespond, handleUseSkill } from '../../src/engine/game-actions'
import { drawForGeneral } from '../../src/engine/game-actions/damage'
import { runCardLostHooks } from '../../src/engine/game-actions/card-loss-hooks'
import {
    MALUN_BIANMEI, MALUN_YINGYING, WANGJUN_CHENGLIU, WANGJUN_TALANG,
    ZHANGNI_JUANWANG, ZHANGNI_SHIZHI,
    initZhangniSkills, maybeWangjunChengliu, maybeWangjunTalang,
} from '../../src/engine/game-actions/zhangni-skills'

const ME = 3
const suits = [CardSuit.SPADE, CardSuit.HEART, CardSuit.CLUB, CardSuit.DIAMOND]

/** 最近一次「视为使用【杀】」打到谁（营盈那条目标面板的断言用） */
let yySlashTarget: number | undefined

initZhangniSkills({
    drawForGeneral,
    finishTurn: () => undefined,
    finishDrawPhaseTail: () => undefined,
    pindianStart: () => undefined,
    useVirtualSlash: (_s, _g, idx) => { yySlashTarget = idx },
    executeVirtualTrick: () => undefined,
    loseHp: () => undefined,
    dealDamage: () => undefined,
})

console.log('[张嶷 / 马伦 / 王濬]')

{
    const zy = getGeneralById('zhangni')
    check('张嶷登记为 4 血蜀势力男性', !!zy && zy.maxHp === 4 && zy.kingdom === 'shu' && zy.gender === 'male',
        zy && `${zy.maxHp}/${zy.kingdom}/${zy.gender}`)
    check('张嶷技能为捐往/矢志',
        !!zy && [ZHANGNI_JUANWANG, ZHANGNI_SHIZHI].every((id) => zy.skills.some((s) => s.id === id)),
        zy?.skills.map((s) => s.id))
    const ml = getGeneralById('malun')
    check('马伦登记为 3 血女性', !!ml && ml.maxHp === 3 && ml.gender === 'female', ml && `${ml.maxHp}/${ml.gender}`)
    check('马伦技能为辩眉/营盈',
        !!ml && [MALUN_BIANMEI, MALUN_YINGYING].every((id) => ml.skills.some((s) => s.id === id)),
        ml?.skills.map((s) => s.id))
    const wj = getGeneralById('wangjun')
    check('王濬登记为 4 血男性', !!wj && wj.maxHp === 4 && wj.gender === 'male', wj && `${wj.maxHp}/${wj.gender}`)
    check('王濬技能为踏浪/乘流',
        !!wj && [WANGJUN_TALANG, WANGJUN_CHENGLIU].every((id) => wj.skills.some((s) => s.id === id)),
        wj?.skills.map((s) => s.id))
}

{
    // 矢志：失去最后手牌 → 摸 4、减 1 点体力上限
    const s = build(['zhangni', 'caocao', 'guojia'], ['zhenji', 'simayi', 'xiahoudun'], 4301)
    const me = s.generals[ME]
    me.hand = []
    for (let i = 0; i < 6; i++) s.deck.push(card(`s${i}`, 'dodge', suits[i % 4], 3 + i))
    const before = me.maxHp
    runCardLostHooks(s, me, [card('lost', 'slash', CardSuit.SPADE, 7)])
    check('矢志：失去最后手牌后摸 4 张', me.hand.length === 4, me.hand.length)
    check('矢志：体力上限减 1（4 → 3）', me.maxHp === before - 1, me.maxHp)
}

{
    // 营盈：手牌低于上限 → 摸至上限；累计摸牌 > 弃牌后只能弃牌发动
    const s = build(['malun', 'caocao', 'guojia'], ['zhenji', 'simayi', 'xiahoudun'], 4302)
    const me = s.generals[ME]
    me.playerId = 'me'
    me.hand = [card('m1', 'slash', CardSuit.SPADE, 7), card('m2', 'dodge', CardSuit.HEART, 8)]
    for (let i = 0; i < 5; i++) s.deck.push(card(`n${i}`, 'dodge', suits[i % 4], 4 + i))
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = ME
    handleUseSkill(s, 'me', { skillId: MALUN_YINGYING })
    const ctx = s.pendingResponseQueue[0]?.context as any
    const actions = (ctx?.options ?? []).map((o: any) => o.action)
    check('营盈：手牌少于上限时给出「摸至」选项', actions.includes('yingying_up'), actions)
    handleRespond(s, 'me', { action: 'yingying_up' })
    check('营盈：摸至手牌上限（3）', me.hand.length === 3, me.hand.length)
    check('营盈：累计摸牌数被记录', (me.yingyingDraw ?? 0) === 1, me.yingyingDraw)
    // 那一刀的目标由选目标面板决定，且候选里不能出现队友——
    // 旧实现固定取「第一个其他存活角色」，AI 坐在 2 号位时必是队友，这一刀就砍自己人。
    const yyAsk = s.pendingResponseQueue[0]?.context as any
    const yyCands = (yyAsk?.candidateIndices ?? []) as number[]
    check('营盈：视为【杀】弹出选目标面板', !!yyAsk && yyAsk.skillId === `${MALUN_YINGYING}_target`,
        s.pendingResponseQueue.map(q => q.context?.skillId))
    check('营盈：目标候选里没有自己人', yyCands.length > 0 && !yyCands.includes(4) && !yyCands.includes(5), yyCands)
    handleRespond(s, 'me', { targetIndices: [yyCands[0]] })
    check('营盈：选中的目标真的挨了这一刀', yySlashTarget === yyCands[0], `${yySlashTarget} vs ${yyCands[0]}`)
    handleUseSkill(s, 'me', { skillId: MALUN_YINGYING })
    const ctx2 = s.pendingResponseQueue[0]?.context as any
    const actions2 = (ctx2?.options ?? []).map((o: any) => o.action)
    check('营盈：摸多于弃后不再提供「摸至」', !actions2.includes('yingying_up'), actions2)
}

{
    // 营盈：手牌超上限走弃牌分支，选牌响应成功后询问必须出队（旧实现漏 shift 导致卡死在队首）
    const s = build(['malun', 'caocao', 'guojia'], ['zhenji', 'simayi', 'xiahoudun'], 4305)
    const me = s.generals[ME]
    me.playerId = 'me'
    me.hp = 1
    me.hand = [card('d1', 'slash', CardSuit.SPADE, 7), card('d2', 'dodge', CardSuit.HEART, 8)]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = ME
    handleUseSkill(s, 'me', { skillId: MALUN_YINGYING })
    handleRespond(s, 'me', { action: 'yingying_down' })
    const downCtx = s.pendingResponseQueue[0]?.context as any
    check('营盈：超上限时弹出弃牌选牌询问', downCtx?.skillId === `${MALUN_YINGYING}_down` && downCtx?.count === 1,
        `${downCtx?.skillId}/${downCtx?.count}`)
    const pick = handleRespond(s, 'me', { cardIds: ['d1'], cardId: 'd1' })
    check('营盈：弃牌选牌响应被接受并出队', !pick && s.pendingResponseQueue[0]?.context?.skillId === `${MALUN_YINGYING}_target`,
        `error=${(pick as any)?.error ?? 'none'} queue=${s.pendingResponseQueue.map(q => q.context?.skillId).join(',')}`)
    check('营盈：弃掉所选牌且累计弃牌数 +1', me.hand.length === 1 && (me.yingyingDiscard ?? 0) === 1,
        `${me.hand.length}/${me.yingyingDiscard}`)
}

{
    // 踏浪：摸牌阶段改为与手牌多 1 张的角色换牌
    const s = build(['wangjun', 'caocao', 'guojia'], ['zhenji', 'simayi', 'xiahoudun'], 4303)
    const me = s.generals[ME]
    me.playerId = 'me'
    me.hand = [card('w1', 'slash', CardSuit.SPADE, 7)]
    s.generals[0].hand = [card('f1', 'dodge', CardSuit.HEART, 8), card('f2', 'peach', CardSuit.CLUB, 9)]
    const handled = maybeWangjunTalang(s, me, false)
    check('踏浪：存在手牌多 1 张的角色时挂起询问', handled && s.pendingResponseQueue.length === 1, String(handled))
    handleRespond(s, 'me', { action: 'talang_yes' })
    const talangAsk = s.pendingResponseQueue[0]?.context as any
    check('踏浪：交换对象由玩家自己选（不是引擎代选）',
        talangAsk?.skillId === `${WANGJUN_TALANG}_target` && (talangAsk?.candidateIndices ?? []).includes(0),
        talangAsk?.skillId)
    handleRespond(s, 'me', { targetIndex: 0 })
    check('踏浪：与目标交换手牌（1 → 2）', me.hand.length === 2, me.hand.length)
    check('踏浪：对方拿到原来那 1 张', s.generals[0].hand.length === 1, s.generals[0].hand.length)
}

{
    // 乘流：手牌超上限时与手牌更少的角色交换，直到不多于上限
    const s = build(['wangjun', 'caocao', 'guojia'], ['zhenji', 'simayi', 'xiahoudun'], 4304)
    const me = s.generals[ME]
    me.playerId = 'me'
    me.hand = [
        card('a1', 'slash', CardSuit.SPADE, 7),
        card('a2', 'dodge', CardSuit.HEART, 8),
        card('a3', 'peach', CardSuit.CLUB, 9),
        card('a4', 'slash', CardSuit.DIAMOND, 10),
        card('a5', 'dodge', CardSuit.DIAMOND, 11),
    ]
    s.generals[0].hand = [card('b1', 'dodge', CardSuit.HEART, 6)]
    const handled = maybeWangjunChengliu(s, me)
    check('乘流：手牌超上限且有人手牌更少时挂起询问', handled && s.pendingResponseQueue.length === 1, String(handled))
    handleRespond(s, 'me', { action: 'chengliu_yes' })
    const chengliuAsk = s.pendingResponseQueue[0]?.context as any
    check('乘流：交换对象由玩家自己选（不是引擎代选）',
        chengliuAsk?.skillId === `${WANGJUN_CHENGLIU}_target` && (chengliuAsk?.candidateIndices ?? []).includes(0),
        chengliuAsk?.skillId)
    handleRespond(s, 'me', { targetIndex: 0 })
    check('乘流：交换后手牌不多于上限', me.hand.length <= 4, me.hand.length)
    check('乘流：对方拿到较多手牌', s.generals.some((g) => g !== me && g.hand.length === 5),
        s.generals.map((g) => g.hand.length))
}

finishChecks('乱斗池新技能')
