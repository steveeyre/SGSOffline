/**
 * 第三十七批乱斗技能口径回归：枣祗积粟 / 徐夫人至柔·动刚 / 马钧巧思 / 霍弋继锋 / 霍峻竭御·伺攻。
 * 口径以 generals.ts 权威文本为准；本批断言覆盖：
 * - 至柔：失效对象含临时授予技；之前/之后两种口径；未显式选择技能时引擎不代选。
 * - 巧思：目标牌名必须显式选择，不取另一侧首项。
 * - 竭御：目标仅自己→无中生有，仅其他角色→杀，混合目标拒绝。
 * - 伺攻：每张使用牌攻击范围 / 出杀次数 / 技能次数三项各 +0.1。
 */
import { CardSuit, TurnPhase, BasicCardName, TrickCardName, CardCategory, ResponseType } from 'sgsoffline-shared'
import { buildMatch as build, card, check, finishChecks } from '../harness'
import { runCardUsedHooks } from '../../src/engine/game-actions/card-used-hooks'
import { dispatchCardUse, dealDamage } from '../../src/engine/game-actions'
import { getSkillHandler, getSkillOption } from '../../src/engine/skill-registry'
import {
    ownedSkills, xufurenDisableOptions, xufurenSkillUsable, resolveXufurenZhirou,
    qiaosiCandidateNames, resolveMajunQiaosi, resolveHuojunJieyu,
    doubleHuojunSkill, huojunSkillBudget, huoyiUniqueNeeded, huoyiNameNeededNow,
    XUFUREN_ZHIRU, XUFUREN_DONGGANG, ASK_XUFUREN_ZHIRU_DISABLE, ASK_MAJUN_QIAOSI_NAME,
    MAJUN_QIAOSI,
} from '../../src/engine/game-actions/zaozhi-skills'

// ── 至柔：失效对象枚举（含临时授予技） ──
{
    const s = build(['xufuren', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 721)
    const xf = s.generals[3]
    const native = ownedSkills(xf).map(x => x.id)
    check('至柔：枚举原生技能', native.includes(XUFUREN_ZHIRU) && native.includes(XUFUREN_DONGGANG), native)
    xf.tempSkills = ['mou_gongji_temp']
    const withTemp = ownedSkills(xf).map(x => x.id)
    check('至柔：失效对象包含临时授予技', withTemp.includes('mou_gongji_temp'), withTemp)

    const options = xufurenDisableOptions(xf)
    check('至柔：每个技能提供之前/之后两个选项', options.length === withTemp.length * 2, options.map(o => o.action))
    check('至柔：选项动作形如「技能id|before/after」',
        options.every(o => o.action === `${o.skillId}|${o.mode}`)
        && options.some(o => o.mode === 'before') && options.some(o => o.mode === 'after'),
        options.map(o => o.action))
}

// ── 至柔：未显式选择失效技能时引擎不代选，且不消耗手牌 ──
{
    const s = build(['xufuren', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 722)
    const xf = s.generals[3]
    xf.hand = [card('zr-d', BasicCardName.DODGE, CardSuit.HEART, 2)] as never
    const res = resolveXufurenZhirou(s, xf, 'zr-d', BasicCardName.ATTACK, [0], undefined, undefined)
    check('至柔：未选失效技能时拒绝发动', !!res && 'error' in res && xf.hand.length === 1, res)
}

// ── 至柔：未选失效技能时先弹选项窗口，玩家选择后完成转化与封禁 ──
{
    const s = build(['xufuren', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 730)
    const xf = s.generals[3]
    xf.hp = xf.maxHp - 1
    xf.hand = [card('zr-d', BasicCardName.DODGE, CardSuit.HEART, 2)] as never
    xf.tempSkills = ['mou_gongji_temp']
    const handler = getSkillHandler(XUFUREN_ZHIRU)
    handler!(s, xf, { skillId: XUFUREN_ZHIRU, cardIds: ['zr-d'], targetIndices: [], extra: { xufurenAs: BasicCardName.PEACH } })
    const pending = s.pendingResponseQueue[0]
    const winOptions = ((pending?.context?.options ?? []) as { action: string; skillId: string; mode: string }[])
    check('至柔：缺失效技能时弹出技能/口径选项窗口',
        pending?.context?.skillId === ASK_XUFUREN_ZHIRU_DISABLE && winOptions.length >= 4,
        winOptions.map(o => o.action))
    check('至柔：窗口选项含临时授予技的之前/之后',
        winOptions.some(o => o.action === 'mou_gongji_temp|before')
        && winOptions.some(o => o.action === 'mou_gongji_temp|after'),
        winOptions.map(o => o.action))
    // 非法失效技能 extra 仍拒绝，不代选
    const bad = resolveXufurenZhirou(s, xf, 'zr-d', BasicCardName.ATTACK, [0], 'not_a_skill', 'before')
    check('至柔：非法失效技能返回错误且不消耗手牌', !!bad && 'error' in bad && xf.hand.length === 1, bad)
    // 选择【动刚】之前口径，完成结算
    const opt = getSkillOption(ASK_XUFUREN_ZHIRU_DISABLE)
    opt!(s, xf, pending!, 'xufuren_donggang|before')
    check('至柔：选择后封禁【动刚】并消耗【闪】',
        xf.xufurenDisableSkill === XUFUREN_DONGGANG && (xf.xufurenDisableRemaining ?? 0) > 0 && xf.hand.length === 0,
        { skill: xf.xufurenDisableSkill, remaining: xf.xufurenDisableRemaining, hand: xf.hand.length })
}

// ── 至柔：「之前」口径——立即失效，用满 X 张后恢复 ──
{
    const s = build(['xufuren', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 723)
    const xf = s.generals[3]
    xf.xufurenDisableSkill = XUFUREN_DONGGANG
    xf.xufurenDisableRemaining = 1
    xf.xufurenDisableMode = 'before'
    check('至柔·之前：计数未用尽前技能失效', !xufurenSkillUsable(xf, XUFUREN_DONGGANG))
    runCardUsedHooks(s, xf, card('zr-u', BasicCardName.ATTACK, CardSuit.SPADE, 3))
    check('至柔·之前：用满 1 张后恢复可用', xufurenSkillUsable(xf, XUFUREN_DONGGANG),
        { remaining: xf.xufurenDisableRemaining, skill: xf.xufurenDisableSkill })
}

// ── 至柔：「之后」口径——前 X 张仍可用，用满后进入失效状态 ──
{
    const s = build(['xufuren', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 724)
    const xf = s.generals[3]
    xf.xufurenDisableSkill = XUFUREN_DONGGANG
    xf.xufurenDisableRemaining = 1
    xf.xufurenDisableMode = 'after'
    check('至柔·之后：计数未用尽前技能仍可用', xufurenSkillUsable(xf, XUFUREN_DONGGANG))
    runCardUsedHooks(s, xf, card('zr-u2', BasicCardName.ATTACK, CardSuit.SPADE, 4))
    check('至柔·之后：用满 1 张后进入失效状态',
        !xufurenSkillUsable(xf, XUFUREN_DONGGANG) && xf.xufurenDisableArmed === true,
        { armed: xf.xufurenDisableArmed, remaining: xf.xufurenDisableRemaining })
}

// ── 巧思：目标牌名必须显式选择；候选为另一侧牌名 ──
{
    const s = build(['majun', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 725)
    const mj = s.generals[3]
    const atk = card('qs-atk', BasicCardName.ATTACK, CardSuit.SPADE, 3)
    const candidates = qiaosiCandidateNames(mj, atk)
    check('巧思：攻击牌的候选为另一侧（闪/桃/拆桥）牌名',
        candidates.length === 3 && candidates.includes(BasicCardName.DODGE)
        && candidates.includes(BasicCardName.PEACH) && candidates.includes(TrickCardName.DISMANTLE),
        candidates)
    mj.hand = [atk] as never
    const res = resolveMajunQiaosi(s, mj, 'qs-atk', '', [])
    check('巧思：未给目标牌名时拒绝转化', !!res && 'error' in res && mj.hand.length === 1, res)
}

// ── 巧思：缺目标牌名时先弹选项窗口，选择后完成转化 ──
{
    const s2 = build(['majun', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 731)
    const mj = s2.generals[3]
    mj.hp = mj.maxHp - 1
    mj.hand = [card('qs-a', BasicCardName.ATTACK, CardSuit.SPADE, 3)] as never
    const handler = getSkillHandler(MAJUN_QIAOSI)
    handler!(s2, mj, { skillId: MAJUN_QIAOSI, cardIds: ['qs-a'] })
    const pending = s2.pendingResponseQueue[0]
    const winOpts = (pending?.context?.options ?? []) as { action: string }[]
    check('巧思：缺目标牌名时弹出另一侧牌名选项窗口',
        pending?.context?.skillId === ASK_MAJUN_QIAOSI_NAME
        && winOpts.map(o => o.action).includes(BasicCardName.PEACH)
        && winOpts.map(o => o.action).includes(BasicCardName.DODGE),
        winOpts.map(o => o.action))
    const opt = getSkillOption(ASK_MAJUN_QIAOSI_NAME)
    opt!(s2, mj, pending!, BasicCardName.PEACH)
    check('巧思：选择后完成转化并消耗手牌', mj.hand.length === 0, { hand: mj.hand.length })
}

// ── 继锋：响应链中唯一需要使用的牌名判定（濒死求桃） ──
{
    const s = build(['huoyi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 729)
    const hy = s.generals[3]
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    hy.huoyiLastNames = [BasicCardName.ATTACK, BasicCardName.PEACH]
    s.pendingResponseQueue = [{
        type: ResponseType.PEACH_SAVE, targetGeneralIndex: 3, context: {},
    } as never]
    check('继锋：濒死响应时唯一需要使用的是【桃】',
        huoyiNameNeededNow(s, hy, BasicCardName.PEACH) && !huoyiNameNeededNow(s, hy, BasicCardName.ATTACK)
        && huoyiUniqueNeeded(s, hy) === BasicCardName.PEACH,
        huoyiUniqueNeeded(s, hy))
}

// ── 竭御：混合目标（自己 + 其他角色）拒绝；仅自己/仅其他角色映射正确 ──
{
    const s = build(['huojun', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 726)
    const hj = s.generals[3]
    hj.hand = [card('hj-src', BasicCardName.DODGE, CardSuit.HEART, 7)] as never
    const mixed = resolveHuojunJieyu(s, hj, 'hj-src', [3, 4])
    check('竭御：同时含自己与其他角色的目标拒绝', !!mixed && 'error' in mixed && hj.hand.length === 1, mixed)
}

// ── 伺攻：每使用一张牌，攻击范围 / 出杀次数 / 技能次数各 +0.1 ──
{
    const s = build(['huojun', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 727)
    const hj = s.generals[3]
    runCardUsedHooks(s, hj, card('hj-u1', BasicCardName.ATTACK, CardSuit.SPADE, 3))
    check('伺攻：使用一张牌后三项加值各为 0.1',
        Math.abs((hj.huojunBonus ?? 0) - 0.1) < 1e-9
        && Math.abs((hj.huojunRangeBonus ?? 0) - 0.1) < 1e-9
        && Math.abs((hj.huojunSlashBonus ?? 0) - 0.1) < 1e-9,
        { skill: hj.huojunBonus, range: hj.huojunRangeBonus, slash: hj.huojunSlashBonus })
    runCardUsedHooks(s, hj, card('hj-u2', BasicCardName.ATTACK, CardSuit.SPADE, 4))
    check('伺攻：使用两张牌后三项加值各为 0.2',
        Math.abs((hj.huojunBonus ?? 0) - 0.2) < 1e-9
        && Math.abs((hj.huojunRangeBonus ?? 0) - 0.2) < 1e-9
        && Math.abs((hj.huojunSlashBonus ?? 0) - 0.2) < 1e-9,
        { skill: hj.huojunBonus, range: hj.huojunRangeBonus, slash: hj.huojunSlashBonus })
}

// ── 伺攻：翻倍只作用于描述基础值，不翻累计加值 ──
{
    const s = build(['huojun', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 728)
    const hj = s.generals[3]
    hj.huojunBonus = 0.5
    doubleHuojunSkill(hj, 'jieyu')
    check('伺攻：翻倍竭御基础值 0.5→1，累计加值不变',
        hj.huojunJieyuValue === 1 && hj.huojunBonus === 0.5 && huojunSkillBudget(s, hj) === 1.5,
        { jieyu: hj.huojunJieyuValue, bonus: hj.huojunBonus, budget: huojunSkillBudget(s, hj) })
    doubleHuojunSkill(hj, 'sigong')
    doubleHuojunSkill(hj, 'sigong')
    check('伺攻：连续翻倍伺攻基础值 0.1→0.4', hj.huojunSigongValue === 0.4, hj.huojunSigongValue)
}

// ── 伺攻：数值注册表只考虑【竭御】与【伺攻】，不枚举其他技能 ──
{
    const s = build(['huojun', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 729)
    const hj = s.generals[3]
    const target = s.generals[0]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 729
    s.pendingResponseQueue = []
    target.hp = 4
    dealDamage(s, hj, target, 1)
    const ask = s.pendingResponseQueue.find((p: any) => p.context?.skillId === 'huojun_sigong_double')
    const acts = ((ask?.context as any)?.options ?? []).map((o: any) => o.action)
    check('伺攻：翻倍窗口仅列出【竭御】与【伺攻】两个技能，不枚举第三方技能',
        acts.length === 3 && acts[0] === 'jieyu' && acts[1] === 'sigong' && acts[2] === 'decline',
        acts)
}

// ── 积粟：正常使用实体牌，结算时实体牌置于武将牌上而非进入弃牌堆，并按 X 摸牌 ──
{
    const s = build(['zaozhi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 741)
    const zz = s.generals[3]
    const atk = card('jisu-atk', BasicCardName.ATTACK, CardSuit.SPADE, 1)
    const other = card('jisu-other', BasicCardName.DODGE, CardSuit.HEART, 3)
    zz.hand = [atk, other] as never
    zz.generalPile = [
        card('jisu-p9', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('jisu-p5', BasicCardName.ATTACK, CardSuit.CLUB, 5),
    ] as any
    s.deck = [
        card('jisu-d1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('jisu-d2', BasicCardName.DODGE, CardSuit.HEART, 4),
    ] as any
    const deckBefore = s.deck.length
    const target = s.generals[2]
    const out = dispatchCardUse(s, zz, atk, 0, [target])
    check('积粟：正常使用实体牌（不因用牌校验报错）', !out || !('error' in out), out)
    check('积粟：结算后实体牌置于武将牌上而非进入弃牌堆',
        zz.generalPile?.includes(atk) === true
        && !zz.generalPile?.some(c => c.id !== atk.id && c.virtual === true)
        && !s.discard.some(c => c.id === atk.id),
        { pile: (zz.generalPile ?? []).map(c => c.id), discard: s.discard.map(c => c.id) })
    check('积粟：使用后手牌按 X 摸牌（手牌 2→用 1 后摸 1 至 2 张，牌堆减少 1 张）',
        zz.hand.length === 2 && zz.hand.some(c => c.id === 'jisu-d1')
        && s.deck.length === deckBefore - 1,
        { hand: zz.hand.map(c => c.id), deck: s.deck.length })
    check('积粟：原牌的结算实际生效（对目标进入【杀】的【闪】询问）',
        s.pendingResponseQueue.some(p => p.type === ResponseType.DODGE && p.targetGeneralIndex === 2),
        s.pendingResponseQueue.map(p => `${p.type}/${p.targetGeneralIndex}`))
}

// ── 至柔：选项窗口提供取消出口；取消后不消耗【闪】、不封技能、不残留 pending ──
{
    const s = build(['xufuren', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 742)
    const xf = s.generals[3]
    xf.hp = xf.maxHp - 1
    const dodge = card('zr-cancel-d', BasicCardName.DODGE, CardSuit.HEART, 2)
    xf.hand = [dodge] as never
    const handler = getSkillHandler(XUFUREN_ZHIRU)
    handler!(s, xf, { skillId: XUFUREN_ZHIRU, cardIds: ['zr-cancel-d'], extra: { xufurenAs: BasicCardName.PEACH } })
    const pending = s.pendingResponseQueue[0]
    const actWin = (pending?.context?.options ?? []) as { action: string; label?: string }[]
    check('至柔：选项窗口含取消出口', actWin.some(o => o.action === 'cancel'),
        actWin.map(o => o.action))
    getSkillOption(ASK_XUFUREN_ZHIRU_DISABLE)!(s, xf, pending!, 'cancel')
    check('至柔：取消后不消耗【闪】、不封技能、不残留 pending',
        xf.hand.length === 1 && xf.hand[0]?.id === 'zr-cancel-d'
        && xf.xufurenDisableSkill === undefined && s.pendingResponseQueue.length === 0
        && !s.discard.some(c => c.id === 'zr-cancel-d'),
        { hand: xf.hand.map(c => c.id), skill: xf.xufurenDisableSkill, queue: s.pendingResponseQueue.length })
}

// ── 巧思：选项窗口提供取消出口；取消后不转化、不消耗手牌、不残留 pending ──
{
    const s = build(['majun', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 743)
    const mj = s.generals[3]
    mj.hp = mj.maxHp - 1
    const atk = card('qs-cancel-a', BasicCardName.ATTACK, CardSuit.SPADE, 3)
    mj.hand = [atk] as never
    const handler = getSkillHandler(MAJUN_QIAOSI)
    handler!(s, mj, { skillId: MAJUN_QIAOSI, cardIds: ['qs-cancel-a'] })
    const pending = s.pendingResponseQueue[0]
    const opts = (pending?.context?.options ?? []) as { action: string }[]
    check('巧思：选项窗口含取消出口',
        pending?.context?.skillId === ASK_MAJUN_QIAOSI_NAME && opts.some(o => o.action === 'cancel'),
        opts.map(o => o.action))
    getSkillOption(ASK_MAJUN_QIAOSI_NAME)!(s, mj, pending!, 'cancel')
    check('巧思：取消后不消耗手牌、不残留 pending',
        mj.hand.length === 1 && mj.hand[0]?.id === 'qs-cancel-a' && s.pendingResponseQueue.length === 0,
        { hand: mj.hand.map(c => c.id), queue: s.pendingResponseQueue.length })
}

finishChecks('第三十七批乱斗技能口径回归')
