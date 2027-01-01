/**
 * 乱斗第一百一十一批：四个主公技 / 触发技 AI 策略回归与取舍补强。
 *
 * 归属源码：client/src/engine/ai-respond/skill-activate-confirm.ts、
 *           client/src/engine/ai-respond-targets.ts
 * 本批技能：
 *  1. 界甄姬【洛神】（zhenji_jie_luoshen，共享 zhenji_luoshen / zhenji_luoshen_continue 确认入口）；
 *  2. 界凌统【旋风】（lingtong_jie_xuanfeng，共享 lingtong_xuanfeng 确认 / 选目标入口）；
 *  3. 界刘备【激将】（liubei_jie_jijiang，共享 liubei_jijiang owner / ally_use 入口）；
 *  4. 界曹操【横槊】（caocao_jie_hengshuo，确认 / 选杀 / 选目标入口）。
 *
 * 全部固定种子 149100–149134，固定手牌 / 装备，不依赖随机。直接调用
 * respondSkillActivateConfirm / respondChooseTarget 入口，夹具不双方同名武将。
 */
import { BasicCardName, CardCategory, CardSuit, EquipSlot, Faction } from 'sgsoffline-shared'
import { respondChooseTarget, respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { generalHasSkill } from '../../src/engine/skill-state'
import { buildMatch as build, card, check, finishChecks } from '../harness'

function prep(seed: number, aiIds: string[], humanIds: string[]) {
    // harness.buildMatch(humanIds, aiIds)：aiIds 坐冷方 0/1/2，humanIds 坐暖方 3/4/5。
    const s = build(humanIds, aiIds, seed)
    s.activePlayerFaction = Faction.COOL
    s.activeGeneralIndex = 0
    return s
}

function confirmAt(s: any, seatIdx: number, ctx: any): any {
    const payload: any = {}
    respondSkillActivateConfirm(s, s.generals[seatIdx].playerId, ctx, seatIdx, payload)
    return payload
}

function targetAt(s: any, seatIdx: number, ctx: any): any {
    const payload: any = {}
    respondChooseTarget(s, s.generals[seatIdx].playerId, ctx, seatIdx, payload)
    return payload
}

// ── 1. 界甄姬【洛神】：共享确认 / 继续分支（牌堆非空放行，空牌堆放弃） ──────────
console.log('[洛神：确认 / 继续判定回归]')

{
    // 149100：牌堆非空，首次判定确认发动。
    const s = prep(149100, ['zhenji_jie', 'liubei', 'zhangfei'], ['caocao', 'guojia', 'huatuo'])
    s.deck = [card('d1', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    check('洛神：界甄姬经形态归一持有共享洛神入口', generalHasSkill(s.generals[0], 'zhenji_luoshen') === true)
    const p = confirmAt(s, 0, { skillId: 'zhenji_luoshen' })
    check('洛神：牌堆非空时首次判定确认发动', p.action === 'confirm', p.action)
}

{
    // 149101：牌堆空，首次判定放弃，不硬掏牌堆。
    const s = prep(149101, ['zhenji_jie', 'liubei', 'zhangfei'], ['caocao', 'guojia', 'huatuo'])
    s.deck = []
    const p = confirmAt(s, 0, { skillId: 'zhenji_luoshen' })
    check('洛神：牌堆空时首次判定放弃', p.action !== 'confirm', p.action)
}

{
    // 149102：牌堆非空，同色可继续时重复判定。
    const s = prep(149102, ['zhenji_jie', 'liubei', 'zhangfei'], ['caocao', 'guojia', 'huatuo'])
    s.deck = [card('d2', BasicCardName.ATTACK, CardSuit.SPADE, 3)]
    const p = confirmAt(s, 0, { skillId: 'zhenji_luoshen_continue' })
    check('洛神：牌堆非空时继续判定', p.action === 'confirm', p.action)
}

{
    // 149103：牌堆空，继续判定放弃。
    const s = prep(149103, ['zhenji_jie', 'liubei', 'zhangfei'], ['caocao', 'guojia', 'huatuo'])
    s.deck = []
    const p = confirmAt(s, 0, { skillId: 'zhenji_luoshen_continue' })
    check('洛神：牌堆空时继续判定放弃', p.action !== 'confirm', p.action)
}

// ── 2. 界凌统【旋风】：确认共享分支；选目标优先敌方关键装备 / 手牌 ──────────────
console.log('[旋风：选目标取舍]')

{
    // 149110：3 号敌方有武器 + 1 手牌，4 号敌方纯 2 手牌；候选顺序把 4 号排在前。
    // 新口径按「装备权重 > 手牌数」挑装备关键的 3 号，而不是候选列表第一个敌人。
    const s = prep(149110, ['lingtong_jie', 'zhenji', 'caocao'], ['xiahoudun', 'sunquan', 'huatuo'])
    check('旋风：界凌统经形态归一持有共享旋风入口', generalHasSkill(s.generals[0], 'lingtong_xuanfeng') === true)
    s.generals[1].hand = [card('xf-ally', BasicCardName.ATTACK, CardSuit.CLUB, 4)]
    s.generals[3].equip.weapon = card('xf-weapon', BasicCardName.ATTACK, CardSuit.SPADE, 5, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    s.generals[3].hand = [card('xf-h3', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.generals[4].hand = [card('xf-h4a', BasicCardName.DODGE, CardSuit.HEART, 3), card('xf-h4b', BasicCardName.DODGE, CardSuit.HEART, 4)]
    const p = targetAt(s, 0, { skillId: 'lingtong_xuanfeng', candidateIndices: [1, 4, 3, 5] })
    check('旋风：优先拆带关键装备的敌人（3 号）', p.targetIndex === 3, p.targetIndex)
}

{
    // 149111：3 号敌方空手无装备，4 号敌方 1 手牌；挑有牌的 4 号。
    const s = prep(149111, ['lingtong_jie', 'zhenji', 'caocao'], ['xiahoudun', 'sunquan', 'huatuo'])
    s.generals[1].hand = [card('xf-ally2', BasicCardName.ATTACK, CardSuit.CLUB, 4)]
    s.generals[3].hand = []
    s.generals[4].hand = [card('xf-h4c', BasicCardName.DODGE, CardSuit.HEART, 6)]
    const p = targetAt(s, 0, { skillId: 'lingtong_xuanfeng', candidateIndices: [1, 3, 4, 5] })
    check('旋风：空手敌人不拆，挑有牌的 4 号', p.targetIndex === 4, p.targetIndex)
}

{
    // 149112：敌方都无牌，兜底落到有牌队友 1 号（不误伤空手敌人）。
    const s = prep(149112, ['lingtong_jie', 'zhenji', 'caocao'], ['xiahoudun', 'sunquan', 'huatuo'])
    s.generals[1].hand = [card('xf-ally3', BasicCardName.ATTACK, CardSuit.CLUB, 4)]
    s.generals[3].hand = []
    s.generals[4].hand = []
    const p = targetAt(s, 0, { skillId: 'lingtong_xuanfeng', candidateIndices: [1, 3, 4] })
    check('旋风：敌方无牌时兜底选有牌队友 1 号', p.targetIndex === 1, p.targetIndex)
}

// ── 3. 界刘备【激将】：owner 选有杀且出杀收益最大的蜀将；ally_use 选最佳敌方 ──
console.log('[激将：选人 / 选目标回归]')

{
    // 149120：0 号刘备，1 号关羽 / 2 号张飞持杀，3 号敌方残血空手；owner 选 2 号。
    const s = prep(149120, ['liubei_jie', 'guanyu', 'zhangfei'], ['caocao', 'zhenji', 'machao'])
    check('激将：界刘备经形态归一持有共享激将入口', generalHasSkill(s.generals[0], 'liubei_jijiang') === true)
    s.generals[1].hand = [card('jj1', BasicCardName.ATTACK, CardSuit.CLUB, 9)]
    s.generals[2].hand = [card('jj2', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[3].hp = 1
    s.generals[3].hand = []
    s.generals[4].hand = [card('h4', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const p = confirmAt(s, 0, {
        skillId: 'liubei_jijiang', liubei_jijiang_stage: 'owner',
        options: [{ action: 'target:1' }, { action: 'target:2' }, { action: 'decline' }],
    })
    check('激将：主公选出杀收益最大的蜀将（2 号张飞）', p.action === 'target:2', p.action)
}

{
    // 149121：2 号忠臣出杀，优先杀 3 号残血空手敌人。
    const s = prep(149121, ['liubei_jie', 'guanyu', 'zhangfei'], ['caocao', 'zhenji', 'machao'])
    s.generals[1].hand = [card('jj1b', BasicCardName.ATTACK, CardSuit.CLUB, 9)]
    s.generals[2].hand = [card('jj2b', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[3].hp = 1
    s.generals[3].hand = []
    s.generals[4].hand = [card('h4b', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const p = confirmAt(s, 2, {
        skillId: 'liubei_jijiang', liubei_jijiang_stage: 'ally_use',
        liubei_jijiang_owner_index: 0,
        options: [{ action: 'slash:3' }, { action: 'slash:4' }, { action: 'skip' }],
    })
    check('激将：忠臣优先杀残血空手敌人（3 号）', p.action === 'slash:3', p.action)
}

{
    // 149122：蜀将手里都没有杀，owner 不发动激将。
    const s = prep(149122, ['liubei_jie', 'guanyu', 'zhangfei'], ['caocao', 'zhenji', 'machao'])
    s.generals[1].hand = []
    s.generals[2].hand = []
    s.generals[3].hp = 1
    s.generals[3].hand = []
    const p = confirmAt(s, 0, {
        skillId: 'liubei_jijiang', liubei_jijiang_stage: 'owner',
        options: [{ action: 'target:1' }, { action: 'target:2' }, { action: 'decline' }],
    })
    check('激将：无可出杀蜀将时不发动', p.action !== 'target:1' && p.action !== 'target:2', p.action)
}

// ── 4. 界曹操【横槊】：确认有杀 + 魏目标；选目标敌方优先，卖血队友次之 ─────────
console.log('[横槊：确认 / 选目标取舍]')

{
    // 149130：手里有杀且有敌方魏将（4 号夏侯惇），确认发动。
    const s = prep(149130, ['caocao_jie', 'zhenji', 'guojia'], ['sunquan', 'xiahoudun', 'huatuo'])
    check('横槊：界曹操经形态归一持有共享横槊入口', generalHasSkill(s.generals[0], 'caocao_hengshuo') === true)
    s.generals[0].hand = [card('hs-sl', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const p = confirmAt(s, 0, { skillId: 'caocao_hengshuo' })
    check('横槊：有杀且有敌方魏将时确认发动', p.action === 'confirm', p.action)
}

{
    // 149131：手里没有杀，不空发横槊。
    const s = prep(149131, ['caocao_jie', 'zhenji', 'guojia'], ['sunquan', 'xiahoudun', 'huatuo'])
    s.generals[0].hand = []
    const p = confirmAt(s, 0, { skillId: 'caocao_hengshuo' })
    check('横槊：无杀时放弃', p.action !== 'confirm', p.action)
}

{
    // 149132：选目标时敌方魏将优先；1 号甄姬、2 号郭嘉为己方魏将。
    const s = prep(149132, ['caocao_jie', 'zhenji', 'guojia'], ['sunquan', 'xiahoudun', 'huatuo'])
    s.generals[0].hand = [card('hs-sl2', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const p = targetAt(s, 0, { skillId: 'caocao_hengshuo_target', candidateIndices: [1, 2, 4] })
    check('横槊：敌方魏将优先（4 号夏侯惇）', p.targetIndex === 4, p.targetIndex)
}

{
    // 149133：无敌方魏将时，卖血队友（2 号郭嘉·遗计）优先于普通队友（1 号甄姬）。
    const s = prep(149133, ['caocao_jie', 'zhenji', 'guojia'], ['sunquan', 'huatuo', 'machao'])
    s.generals[0].hand = [card('hs-sl3', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const p = targetAt(s, 0, { skillId: 'caocao_hengshuo_target', candidateIndices: [1, 2] })
    check('横槊：无敌方魏将时优先卖血队友（2 号郭嘉）', p.targetIndex === 2, p.targetIndex)
}

{
    // 149134：无敌方魏将、但有卖血队友（2 号郭嘉）时，仍可发动横槊对其出杀。
    const s = prep(149134, ['caocao_jie', 'zhenji', 'guojia'], ['sunquan', 'huatuo', 'machao'])
    s.generals[0].hand = [card('hs-sl4', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const pc = confirmAt(s, 0, { skillId: 'caocao_hengshuo' })
    check('横槊：无敌方魏将但场上有卖血魏队友时确认发动', pc.action === 'confirm', pc.action)
    const pt = targetAt(s, 0, { skillId: 'caocao_hengshuo_target', candidateIndices: [1, 2] })
    check('横槊：此时选目标落到卖血魏队友（2 号郭嘉）', pt.targetIndex === 2, pt.targetIndex)

    // 149135：卖血魏队友范围扩充到其他魏势力卖血技能（界荀彧【节命】受伤触发）——确认并优先选其为目标
    const sx = prep(149135, ['caocao_jie', 'zhenji', 'xunyu'], ['sunquan', 'huatuo', 'machao'])
    sx.generals[0].hand = [card('hs-sl5', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const px = confirmAt(sx, 0, { skillId: 'caocao_hengshuo' })
    check('横槊：场上有非四名单的魏势力卖血队友（界荀彧）时确认发动', px.action === 'confirm', px.action)
    const pxt = targetAt(sx, 0, { skillId: 'caocao_hengshuo_target', candidateIndices: [1, 2] })
    check('横槊：按通用卖血判定把界荀彧选为出杀目标', pxt.targetIndex === 2, pxt.targetIndex)
}

finishChecks('brawl-offense-89')
