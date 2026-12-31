
import { dealDamage, handleRespond, handleUseCard, handleUseSkill, negateWindowTimeout, chainGeneral, discardRandomHandCardOf, processAutoExecutePending, syncCardState } from '../../src/engine/game-actions'
import { CardSuit, TurnPhase, BasicCardName, ResponseType, TrickCardName, CardCategory, EquipSlot, Card, EquipmentCardName, TrickType } from 'sgsoffline-shared'
import { BRAWL_POOL_IDS, getGeneralById, getGeneralName } from '../../src/engine/generals'
import { extraJudgeSuit, noteJudgeFinishedHooks } from '../../src/engine/game-actions/judge-extra-hooks'
import { maybeWeiguanZhongyun } from '../../src/engine/game-actions/zu-zhuge-misc-skills'
import { chizhangBlocksCard } from '../../src/engine/game-actions/legal-gates'
import { runCardUsedHooks } from '../../src/engine/game-actions/card-used-hooks'
import { maybeLutanKuquStart, maybeXunshuangBanjiPrep, maybeXunshuangQingliAll } from '../../src/engine/game-actions/zu-xun-lu-skills'
import { maybeYangciQieyiStart, maybeYangciJiandzhiEnd, maybeYangbiaoJiannanStart } from '../../src/engine/game-actions/wang-yang-zu-skills'
import { findJudgeIntervenor, judgeInterveneSkillName } from '../../src/engine/turn-judge-phase'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { drawForGeneral } from '../../src/engine/game-actions/damage'
import { runDyingEntryHooks } from '../../src/engine/game-actions/dying-hooks'
import { advanceQiaomengRemaining, chizhenAllows, maybeLvdaiQinguo, resolveLvdaiQinguo, resolveZhugeshanJunsheng } from '../../src/engine/game-actions/lvdai-zhugeshan-skills'
import { qiaomengBlockReason } from '../../src/engine/game-actions/qiaomeng-predicates'
import { doubleHuojunSkill, huojunSkillBudget, huoyiLastNames, huoyiNameNeededNow, huoyiUniqueNeeded, applyQiaosiConversion, qiaosiSideOf, qiaosiSides, qiaosiSoloName, xufurenSkillUsable, zaozhiPreview, zaozhiX, XUFUREN_ZHIRU_NAMES, XUFUREN_ZHIRU, XUFUREN_DONGGANG } from '../../src/engine/game-actions/zaozhi-skills'
import '../../src/engine/game-actions/skill-core'
import { liaohuaPhasesAdjacent, maybeLiaohuaDangxian, maybeLiaohuaFuxiEnd, maybeLiaohuaFuxiPrep } from '../../src/engine/game-actions/liaohua-skills'
import { markPlayedBasic, flipGeneral } from '../../src/engine/game-actions/respond-tail'
import { maybeLechenEmpowerExtraTrick, maybeLechenPoruiEnd } from '../../src/engine/game-actions/lechen-zhanghu-skills'
import { lechenGonghuEmpowered, zhanghuTongyuanEmpowered } from '../../src/engine/game-actions/lechen-zhanghu-state'
import { slashMaxTargets } from '../../src/engine/game-actions/card-play'
import { currentRound, changeMaxHp, luansuoSuitActive, syncLuansuoReleasedSuits } from '../../src/engine/game-actions/base'
import { triggerDingfurenFudaoStart } from '../../src/engine/game-actions/brawl-state-skills'
import { maybeHulieYitouActionStart, triggerHulieChuanyuRoundStart, triggerHulieChuanyuRoundEnd, maybeXuwenMohuaTurnEnd, maybeWenpinSpJintangTurnEnd } from '../../src/engine/game-actions/brawl-phase-skills'
import { handleDiscard } from '../../src/engine/turn-discard-phase'
import { cardUseInfo } from '../../src/engine/legal-actions'
import { maybePangtongShenFengliao, notifyLejiuCuijinNullified, clearHeqiYingjiAtTurnEnd } from '../../src/engine/game-actions/brawl-card-skills'
import { drawForTurn } from '../../src/engine/turn-phase-flow'
import { maybePangtongShenLuansuoTurnStart } from '../../src/engine/game-actions/brawl-phase-skills'
import { resolvePangtongShenKunyu } from '../../src/engine/game-actions/brawl-damage-skills'
import { maybeXushiFuzhuEnd } from '../../src/engine/game-actions/brawl-phase-skills'
import { maybeXushiWenguaGive } from '../../src/engine/game-actions/brawl-hand-skills'

{

// 分钗（族荀粲）：首次技能目标异性存活 ⇒ 判定牌视为红桃，否则黑桃
{
    const s = build(['xuncan_zu', 'sunquan', 'huatuo'], ['diaochan', 'machao', 'lvmeng_jie'], 41)
    const xu = s.generals[3]
    xu.fenchaiFirst = 0
    xu.fenchaiSeen = true
    const black = card('fenchai-j', 'duel', CardSuit.SPADE, 7) as never
    check('分钗：首次目标异性存活 ⇒ 判定牌视为红桃',
        extraJudgeSuit(s, xu, black as never) === CardSuit.HEART)
    s.generals[0].alive = false
    check('分钗：首次目标异性已死 ⇒ 判定牌视为黑桃',
        extraJudgeSuit(s, xu, black as never) === CardSuit.SPADE)
    xu.fenchaiSeen = false
    s.generals[0].alive = true
    check('分钗：尚未成为过技能目标 ⇒ 判定牌视为黑桃',
        extraJudgeSuit(s, xu, black as never) === CardSuit.SPADE)

    // 同性目标不记为「首次成为你技能目标的异性角色」
    const s2 = build(['xuncan_zu', 'sunshangxiang', 'huatuo'], ['caocao', 'machao', 'lvmeng_jie'], 42)
    const xu2 = s2.generals[3]
    s2.activeGeneralIndex = 3
    s2.turnPhase = TurnPhase.ACTION
    s2.turnSerial = 42
    s2.pendingResponseQueue = []
    const maleTarget = s2.generals.find(g => g.generalId === 'caocao')!
    const maleIdx = s2.generals.indexOf(maleTarget)
    s2.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: 3,
        context: { skillId: 'xuncan_zu_fushen_target', candidateIndices: [maleIdx] },
    } as any)
    handleRespond(s2, xu2.playerId, { targetIndex: maleIdx } as any)
    check('分钗：熨身选择同性目标不记录首个异性目标',
        xu2.fenchaiSeen !== true, `seen=${xu2.fenchaiSeen} first=${xu2.fenchaiFirst}`)

    const s3 = build(['xuncan_zu', 'sunshangxiang', 'huatuo'], ['diaochan', 'machao', 'lvmeng_jie'], 43)
    const xu3 = s3.generals[3]
    s3.activeGeneralIndex = 3
    s3.turnPhase = TurnPhase.ACTION
    s3.turnSerial = 43
    s3.pendingResponseQueue = []
    const femaleTarget = s3.generals.find(g => g.generalId === 'diaochan')!
    const femaleIdx = s3.generals.indexOf(femaleTarget)
    s3.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: 3,
        context: { skillId: 'xuncan_zu_fushen_target', candidateIndices: [femaleIdx] },
    } as any)
    handleRespond(s3, xu3.playerId, { targetIndex: femaleIdx } as any)
    check('分钗：熨身选择异性目标记录首个异性目标',
        xu3.fenchaiSeen === true && xu3.fenchaiFirst === femaleIdx,
        `seen=${xu3.fenchaiSeen} first=${xu3.fenchaiFirst} target=${femaleIdx}`)
}

// 自矜（谋诸葛瑾）：使用非伤害牌后，弃哪张牌由本人选，不是引擎按价值代弃
{
    const s = build(['zhugejin_mou', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 48)
    const zj = s.generals[3]
    zj.acquiredSkills = ['zhugejin_mou_ziqing']
    zj.hp = zj.maxHp - 1
    zj.hand = [
        card('zj1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zj2', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('zj3', BasicCardName.DODGE, CardSuit.DIAMOND, 6),
    ]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 71
    s.pendingResponseQueue = []
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zj1' } as any)
    check('自矜：使用未造成伤害的牌后询问弃牌或失去体力',
        !!findPending(s, 'zhugejin_mou_ziqing_choice'), s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'discard' } as any)
    const zjPick = findPending(s, 'zhugejin_mou_ziqing_pick') as any
    check('自矜：弃哪张牌由本人选（不是 lowValueCard）',
        !!zjPick && (zjPick.context?.candidateCardIds ?? []).includes('zj2')
        && (zjPick.context?.candidateCardIds ?? []).includes('zj3'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zj3'] } as any)
    check('自矜：按所选弃置一张牌（保留另一张）',
        zj.hand.length === 1 && zj.hand[0].id === 'zj2' && s.discard.some(c => c.id === 'zj3'),
        { hand: zj.hand.map(c => c.id), discard: s.discard.map(c => c.id) })
}

// 自矜：按牌结算结果 didDamage 判定（【杀】未造成伤害也要触发，造成伤害则不触发）
{
    const s = build(['zhugejin_mou', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 149)
    const zj = s.generals[3]
    zj.acquiredSkills = ['zhugejin_mou_ziqing']
    zj.hand = [card('zj-run', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.pendingResponseQueue = []
    const missedSlash = card('zj-miss', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    runCardUsedHooks(s, zj, missedSlash, [s.generals[0]])
    check('自矜：【杀】未造成伤害后同样询问',
        !!findPending(s, 'zhugejin_mou_ziqing_choice'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
    s.pendingResponseQueue = []
    const hitSlash = card('zj-hit', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    hitSlash.didDamage = true
    runCardUsedHooks(s, zj, hitSlash, [s.generals[0]])
    check('自矜：造成过伤害的牌不触发', !findPending(s, 'zhugejin_mou_ziqing_choice'),
        s.pendingResponseQueue.map((p: any) => p.context?.skillId))
}

// 鸱张：同色禁响应判据（红牌弃置 ⇒ 不能以红牌响应，黑牌放行）
{
    const s = build(['huangzu_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 46)
    const hz = s.generals[3]
    s.generals[0].hand = [card('cz-src', 'sha', CardSuit.SPADE, 7)] as never
    s.turnSerial = 7
    s.chizhangBan = { cardId: 'cz-src', userIndex: 3, colors: ['red'], turn: 7 }
    check('鸱张：红色禁响应拦红【闪】', chizhangBlocksCard(s, 'cz-src', s.generals[0], card('cz-red', 'shan', CardSuit.HEART, 2)))
    check('鸱张：黑色牌可正常响应', !chizhangBlocksCard(s, 'cz-src', s.generals[0], card('cz-black', 'shan', CardSuit.SPADE, 2)))
    check('鸱张：使用者本人不受限', !chizhangBlocksCard(s, 'cz-src', hz, card('cz-red2', 'shan', CardSuit.DIAMOND, 3)))
}

// 鸱张：使用伤害牌指定目标后由黄祖自选若干张（至少 1 张）手牌弃置（不再自动全弃）
{
    const s = build(['huangzu_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 461)
    const hz = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    hz.hand = [
        card('cz2-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('cz2-red', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('cz2-black', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    const useRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'cz2-slash', targetIndices: [4] } as any)
    check('鸱张：使用伤害牌指定目标后先询问是否弃牌（不自动全弃）',
        !(useRes && 'error' in (useRes as any)) && !!findPending(s, 'huangzu_shi_chizhang'),
        `${JSON.stringify(useRes ?? null)} queue=${queue(s)}`)
    const pick = findPending(s, 'huangzu_shi_chizhang') as any
    const czCands: string[] = pick?.context?.candidateCardIds ?? []
    check('鸱张：由黄祖自选若干张（至少 1 张），候选不含打出的伤害牌',
        pick?.type === ResponseType.SKILL_PICK_CARD && pick.context?.minCount === 1
        && czCands.includes('cz2-red') && czCands.includes('cz2-black') && !czCands.includes('cz2-slash'),
        JSON.stringify(pick?.context ?? null))
    const zero = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: [] } as any)
    check('鸱张：若干张≥1，选 0 张被拒绝且询问仍在',
        !!zero && 'error' in zero && !!findPending(s, 'huangzu_shi_chizhang'), JSON.stringify(zero))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['cz2-red'] } as any)
    check('鸱张：按所选只弃置 1 张，并记录红色封锁',
        !hz.hand.some((c: any) => c.id === 'cz2-red') && hz.hand.some((c: any) => c.id === 'cz2-black')
        && s.discard.some((c: any) => c.id === 'cz2-red')
        && s.chizhangBan?.cardId === 'cz2-slash' && s.chizhangBan?.colors.join(',') === 'red',
        { hand: hz.hand.map((c: any) => c.id), ban: s.chizhangBan })
    check('鸱张：弃牌续跑后伤害牌照常进入响应窗口',
        s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE), queue(s))
}

// 鸱张：点「放弃」→ 不弃牌、不记颜色封锁，伤害牌照常结算
{
    const s = build(['huangzu_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 462)
    const hz = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    hz.hand = [
        card('cz3-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('cz3-red', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'cz3-slash', targetIndices: [4] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('鸱张：放弃则不弃牌且无颜色封锁',
        hz.hand.some((c: any) => c.id === 'cz3-red') && !s.chizhangBan,
        { hand: hz.hand.map((c: any) => c.id), ban: s.chizhangBan })
    check('鸱张：放弃后伤害牌照常进入响应窗口',
        s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE), queue(s))
}

// 神品（卫瓘）：判定牌生效前改判与颜色校验
{
    const s = build(['weiguan', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 55)
    const wg = s.generals[3]
    const judgeCard = card('sp-judge', BasicCardName.ATTACK, CardSuit.HEART, 5)
    wg.hand = [
        card('sp-black', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('sp-red', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    s.pendingResponseQueue = [{
        type: ResponseType.JUDGE_INTERVENE,
        targetGeneralIndex: 3,
        context: {
            judgingGeneralIndex: 0,
            judgeCard,
            judgeCardId: judgeCard.id,
            declinedIntervenors: [],
        },
    } as any]
    check('神品：可改判角色识别为神品',
        judgeInterveneSkillName(wg) === '神品' && findJudgeIntervenor(s, s.generals[0]) === wg,
        judgeInterveneSkillName(wg))
    const bad = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'sp-red' } as any)
    check('神品：不能打出与判定牌颜色相同的牌',
        !!bad && 'error' in bad && bad.error.includes('神品'), bad)
    const good = handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'sp-black' } as any)
    check('神品：判定牌生效前可打出异色手牌替代',
        !(good && 'error' in good) && !wg.hand.some(c => c.id === 'sp-black')
        && s.discard.some(c => c.id === 'sp-black'), good)
}

{
    const s = build(['zhugejin_mou', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 65)
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 65
    const atk = s.generals[0]
    atk.hand = [card('hd-slash', BasicCardName.ATTACK, CardSuit.HEART, 7)]
    s.pendingResponseQueue = []
    handleUseCard(s, atk.playerId, { cardId: 'hd-slash', targetIndices: [3] } as any)
    check('厚德：成为红色杀目标后可询问弃牌使此牌无效',
        !!findPending(s, 'zhugejin_mou_houde'), s.pendingResponseQueue.map((p: any) => p.context?.skillId))
}
}

{

// 驰阵：后续限制
{
    const s = build(['zhugeshan', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 53)
    const zs = s.generals[3]
    check('驰阵：无限制时杀/决斗均可用', chizhenAllows(zs, 'three', 'slash') && chizhenAllows(zs, 'last', 'duel'))
    zs.chizhenForbidName = 'slash'
    check('驰阵：上次选“另一种牌名” ⇒ 下次不能再次转化【杀】', !chizhenAllows(zs, 'three', 'slash') && chizhenAllows(zs, 'three', 'duel'))
    zs.chizhenForbidName = undefined
    zs.chizhenForbidMode = 'three'
    check('驰阵：上次选“另一种方式” ⇒ 下次不能再用三张牌', !chizhenAllows(zs, 'three', 'duel') && chizhenAllows(zs, 'last', 'duel'))
}
}

{

// 至柔：合法牌名与技能封禁
{
    check('至柔：牌名包含杀/闪/桃/酒与普通锦囊，排除无懈可击',
        XUFUREN_ZHIRU_NAMES.includes(BasicCardName.ATTACK)
        && XUFUREN_ZHIRU_NAMES.includes(BasicCardName.DODGE)
        && XUFUREN_ZHIRU_NAMES.includes(TrickCardName.DRAW_TWO)
        && !XUFUREN_ZHIRU_NAMES.includes(TrickCardName.NEGATE),
        XUFUREN_ZHIRU_NAMES.length)
    const s = build(['xufuren', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 72)
    const xf = s.generals[0]
    check('至柔：未封禁时技能可用', xufurenSkillUsable(xf, XUFUREN_ZHIRU) && xufurenSkillUsable(xf, XUFUREN_DONGGANG))
    xf.xufurenDisableSkill = XUFUREN_DONGGANG
    xf.xufurenDisableRemaining = 2
    check('至柔：被封禁技能不可用，另一个仍可用',
        !xufurenSkillUsable(xf, XUFUREN_DONGGANG) && xufurenSkillUsable(xf, XUFUREN_ZHIRU))
    xf.xufurenDisableRemaining = 0
    check('至柔：剩余张数归零后恢复可用', xufurenSkillUsable(xf, XUFUREN_DONGGANG))
    check('动刚：可被至柔指定为失效技能并随计数恢复', xufurenSkillUsable(xf, XUFUREN_DONGGANG))
}

// 巧思：两侧默认牌名、转化后移至同侧、唯一牌名光环
{
    const s = build(['majun', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 73)
    const mj = s.generals[0]
    const sides = qiaosiSides(mj)
    check('巧思：默认左右各 3 个牌名',
        sides.left.length === 3 && sides.right.length === 3
        && qiaosiSideOf(sides, BasicCardName.ATTACK) === 'left'
        && qiaosiSideOf(sides, BasicCardName.DODGE) === 'right')
    check('巧思：同侧不能转化', !applyQiaosiConversion(mj, BasicCardName.ATTACK, BasicCardName.WINE))
    check('巧思：对侧转化成功', applyQiaosiConversion(mj, BasicCardName.ATTACK, BasicCardName.DODGE))
    const after = qiaosiSides(mj)
    check('巧思：源与目标移至目标侧',
        qiaosiSideOf(after, BasicCardName.ATTACK) === 'right' && after.left.length === 2 && after.right.length === 4,
        after)
    check('巧思：本身有两项时无唯一牌名', qiaosiSoloName(mj) === undefined)
    applyQiaosiConversion(mj, BasicCardName.WINE, BasicCardName.PEACH)
    check('巧思：任一侧只剩唯一牌名', qiaosiSoloName(mj) === TrickCardName.IRON_CHAIN, qiaosiSides(mj))
}
}

{

// 伏枥：准备阶段确认决斗会产生视为使用【决斗】的日志
{
    const s = build(['liaohua', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 85)
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    const lh = s.generals[3]
    const target = s.generals[0]
    lh.hand = [
        card('dl-1', 'dodge', CardSuit.HEART, 2),
        card('dl-2', 'dodge', CardSuit.DIAMOND, 2),
        card('dl-3', 'attack', CardSuit.SPADE, 7),
    ] as never
    target.hand = [
        card('dl-4', 'dodge', CardSuit.CLUB, 2),
        card('dl-5', 'attack', CardSuit.SPADE, 8),
    ] as never
    maybeLiaohuaFuxiPrep(s, lh)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 't:0' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('伏枥：确认后牌少者视为对牌多者使用【决斗】',
        (s.log ?? []).some(line => String((line as any)?.text ?? line).includes('【伏枥】视为对')
            && String((line as any)?.text ?? line).includes('【决斗】')),
        (s.log ?? []).slice(-4).map((l: any) => l?.text))
}
}

{
function basic(id: string, name: any = BasicCardName.DODGE, suit: CardSuit = CardSuit.HEART): any {
    return card(id, name, suit, 2, CardCategory.BASIC)
}

function armorCard(id: string, suit: CardSuit = CardSuit.SPADE): any {
    return card(id, 'baguazhen', suit, 2, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
}

function redSlash(id: string): any {
    return card(id, BasicCardName.ATTACK, CardSuit.HEART, 7, CardCategory.BASIC)
}

function redDismantle(id: string): any {
    return card(id, TrickCardName.DISMANTLE, CardSuit.HEART, 3, CardCategory.TRICK, { trickType: 'instant' })
}

/** 用目标手里的【闪】响应当前杀，其余响应放弃（用于避免虚拟杀造成伤害触发共护②） */
function playDodgesFromHand(state: any): void {
    for (let guard = 0; guard < 40 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            const dodge = g?.hand?.find((c: any) => String(c.name) === String(BasicCardName.DODGE))
            if (dodge) {
                handleRespond(state, g.playerId, { cardId: dodge.id } as any)
                continue
            }
        }
        if (p.type === ResponseType.NEGATE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? AI_PLAYER_ID, { action: 'decline' } as any)
            continue
        }
        break
    }
}

/** 把当前队列里的闪/无懈等响应询问全部放弃，直到遇到技能询问或队列清空 */
function declineResponses(state: any): void {
    for (let guard = 0; guard < 40 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE || p.type === ResponseType.NEGATE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? AI_PLAYER_ID, { action: 'decline' } as any)
            continue
        }
        break
    }
}

// ── 共护最终增益：红基本不可被响应、红普通锦囊可额外指定目标 ────────
{
    const s = build(['lechen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 398)
    const lc = s.generals[3]
    s.activeGeneralIndex = 3
    lc.lechenGonghuBasicDone = true
    lc.lechenGonghuDamageDone = true
    const rs = redSlash('lc-red-slash')
    lc.hand = [rs] as never
    check('共护：双效果均触发判定', lechenGonghuEmpowered(lc) === true)
    const res = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'lc-red-slash', targetIndices: [2] } as any)
    const inDiscard = s.discard.find(c => c.id === 'lc-red-slash') as any
    check('共护：红色基本牌不能被响应',
        (!res || !('error' in (res as any)))
            && inDiscard?.unavoidable === true
            && (s.log ?? []).some((l: any) => String(l?.text ?? l).includes('【共护】此红色基本牌不能被响应')),
        { res, unavoidable: inDiscard?.unavoidable, log: (s.log ?? []).slice(-4).map((l: any) => l?.text) })
}

{
    const s = build(['lechen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 399)
    const lc = s.generals[3]
    s.activeGeneralIndex = 3
    lc.lechenGonghuBasicDone = true
    lc.lechenGonghuDamageDone = true
    const trick = redDismantle('lc-red-trick')
    lc.hand = [trick, card('lc-dummy', BasicCardName.ATTACK, CardSuit.SPADE, 9)] as never
    s.generals[0].hand = [basic('t0-card')] as never
    s.generals[1].hand = [basic('t1-card')] as never
    let asked = false
    let cands: number[] = []
    try {
        asked = maybeLechenEmpowerExtraTrick(s, lc, trick, [s.generals[0]]) 
        cands = ((findPending(s, 'lechen_empower_extra')?.context as any)?.candidateIndices ?? []) as number[]
        if (asked) {
            handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
            processAutoExecutePending(s)
        }
    } catch (e) {
        asked = false
    }
    check('共护：红色普通锦囊可额外指定一个目标（候选排除自己与原目标）',
        asked && cands.includes(1) && !cands.includes(3) && !cands.includes(0),
        { asked, cands })
}

// ── 同援：红锦囊 / 红基本牌记录与最终增益 ───────────────────────────
{
    const s = build(['zhanghu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 3913)
    const zh = s.generals[3]
    s.activeGeneralIndex = 3
    const rt = redDismantle('zh-red-trick')
    zh.hand = [rt] as never
    s.generals[0].hand = [basic('zh-target-card')] as never
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zh-red-trick', targetIndices: [0] } as any)
    declineResponses(s)
    check('同援：①使用红色锦囊牌后“摧坚”增加描述',
        zh.zhanghuTongyuanTrickDone === true,
        { trick: zh.zhanghuTongyuanTrickDone, log: (s.log ?? []).slice(-4).map((l: any) => l?.text) })
    const rb = redSlash('zh-red-basic')
    const sB = build(['zhanghu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 3914)
    const zhB = sB.generals[3]
    sB.activeGeneralIndex = 3
    zhB.zhanghuTongyuanTrickDone = true
    zhB.hand = [rb] as never
    const rbRes = handleUseCard(sB, HUMAN_PLAYER_ID, { cardId: 'zh-red-basic', targetIndices: [2] } as any)
    declineResponses(sB)
    check('同援：使用红色基本牌后删去摧坚交牌描述',
        zhB.zhanghuTongyuanBasicDone === true && zhanghuTongyuanEmpowered(zhB) === true,
        { res: rbRes, basic: zhB.zhanghuTongyuanBasicDone, log: (sB.log ?? []).slice(-5).map((l: any) => l?.text) })
    check('同援：打出红色基本牌也计入（独立状态）',
        (() => {
            const s2 = build(['zhanghu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 3915)
            const zh2 = s2.generals[3]
            markPlayedBasic(zh2, card('played-red', BasicCardName.DODGE, CardSuit.DIAMOND, 2))
            return zh2.zhanghuTongyuanBasicDone === true
        })())
    // 最终增益：红普通锦囊不能被响应；红基本牌可额外指定一个目标
    const sF = build(['zhanghu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 3916)
    const zhF = sF.generals[3]
    sF.activeGeneralIndex = 3
    zhF.zhanghuTongyuanTrickDone = true
    zhF.zhanghuTongyuanBasicDone = true
    const rt2 = redDismantle('zh-red-trick2')
    zhF.hand = [rt2] as never
    sF.generals[0].hand = [basic('zh-target-card2')] as never
    const rt2Res = handleUseCard(sF, HUMAN_PLAYER_ID, { cardId: 'zh-red-trick2', targetIndices: [0] } as any)
    const trickCard = sF.discard.find(c => c.id === 'zh-red-trick2') as any
    check('同援：红色普通锦囊牌不能被响应',
        (!rt2Res || !('error' in (rt2Res as any)))
            && trickCard?.unavoidable === true
            && (sF.log ?? []).some((l: any) => String(l?.text ?? l).includes('【同援】此红色普通锦囊不能被响应')),
        { res: rt2Res, unavoidable: trickCard?.unavoidable, log: (sF.log ?? []).slice(-5).map((l: any) => l?.text) })
    declineResponses(sF)
    const maxT = slashMaxTargets(sF, zhF, redSlash('zh-max-target'))
    check('同援：红色基本牌可以额外指定一个目标', maxT === 2, maxT)
}
}

{
function basic(id: string, name: any = BasicCardName.PEACH, suit: CardSuit = CardSuit.HEART): any {
    return card(id, name, suit, 3, CardCategory.BASIC)
}

function slash(id: string): any {
    return card(id, BasicCardName.ATTACK, CardSuit.SPADE, 7, CardCategory.BASIC)
}

function filler(id: string): any {
    return basic(id, BasicCardName.PEACH)
}

function weapon(id: string): any {
    return card(id, EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
}

function deckCards(n: number, prefix = 'deck'): Card[] {
    return Array.from({ length: n }, (_, i) =>
        basic(`${prefix}-${i}`, BasicCardName.DODGE) as Card)
}

function setup(seed: number): any {
    const s = build(['taishici_sp', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], seed)
    s.turnSerial = 1
    s.roundSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    s.deck = deckCards(40)
    return s
}

/** 放弃队列里的【闪】/无懈询问，直到遇到技能询问或队列清空 */
function declineResponses(state: any): void {
    for (let guard = 0; guard < 10 && state.negateWindow; guard++) negateWindowTimeout(state)
    for (let guard = 0; guard < 40 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE || p.type === ResponseType.NEGATE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? HUMAN_PLAYER_ID, { action: 'decline' } as any)
            continue
        }
        break
    }
}

// ── 振锋：手牌数相等 → 既询问获得/弃置，又伤害+1；获得后差 2 摸两张 ──
{
    const s = setup(411)
    const tc = s.generals[3]
    const target = s.generals[2]
    tc.hand = [slash('zf-slash'), filler('zf-fill')] as never
    target.hand = [filler('zf-t1')] as never
    syncCardState(s)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zf-slash', targetIndices: [2] } as any)
    const ask = findPending(s, 'taishici_sp_zhenfeng')
    const options = ((ask?.context as any)?.options ?? []).map((o: any) => o.action)
    check('振锋：目标手牌数≥你时询问获得手牌或弃置区域牌',
        !!ask && options.includes('gain') && options.includes('discard'),
        { pending: s.pendingResponseQueue.map((p: any) => p.type), options })
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'gain' } as any)
    const pick = findPending(s, 'taishici_sp_zhenfeng_gain')
    check('振锋：选择获得后进入选牌', !!pick, s.pendingResponseQueue.map((p: any) => p.type))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zf-t1'] } as any)
    declineResponses(s)
    check('振锋：相等时伤害+1，获得后差2摸两张',
        target.hp === 2 && tc.hand.length === 4 && target.hand.length === 0
            && s.attackUsedThisTurn === 1,
        { targetHp: target.hp, tcHand: tc.hand.length, targetHand: target.hand.length, atkUsed: s.attackUsedThisTurn })
}

// ── 振锋：弃置目标装备区的牌；差 2 摸两张且无加伤 ──
{
    const s = setup(412)
    const tc = s.generals[3]
    const target = s.generals[2]
    tc.hand = [slash('zf-slash2'), filler('zf-fill2')] as never
    target.hand = [filler('zf-t2a'), filler('zf-t2b'), filler('zf-t2c')] as never
    target.equip.weapon = weapon('zf-weapon') as never
    syncCardState(s)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zf-slash2', targetIndices: [2] } as any)
    const ask = findPending(s, 'taishici_sp_zhenfeng')
    check('振锋：目标手牌数多于你时仍可弃置其区域内牌', !!ask, s.pendingResponseQueue.map((p: any) => p.type))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'discard' } as any)
    const pick = findPending(s, 'taishici_sp_zhenfeng_discard')
    check('振锋：弃置区域牌枚举装备区牌', !!pick,
        { pending: s.pendingResponseQueue.map((p: any) => p.type), candidates: (pick?.context as any)?.candidateCardIds })
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zf-weapon'] } as any)
    declineResponses(s)
    check('振锋：弃置装备后差2摸两张、伤害不加成',
        target.equip.weapon === undefined && s.discard.some((c: any) => c.id === 'zf-weapon')
            && target.hp === 3 && tc.hand.length === 3 && s.attackUsedThisTurn === 1,
        { equip: target.equip.weapon, targetHp: target.hp, tcHand: tc.hand.length, atkUsed: s.attackUsedThisTurn })
}

// ── 振锋：结算后差 1 → 失去1点体力、摸1张牌、此杀不计入次数 ──
{
    const s = setup(413)
    const tc = s.generals[3]
    const target = s.generals[2]
    tc.hp = 4
    tc.hand = [slash('zf-slash3'), filler('zf-fill3')] as never
    target.hand = [filler('zf-t3a'), filler('zf-t3b')] as never
    syncCardState(s)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zf-slash3', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'gain' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zf-t3a'] } as any)
    declineResponses(s)
    check('振锋：差1失去1点体力并摸1张牌，此杀不计入次数',
        tc.hp === 3 && tc.hand.length === 3 && target.hand.length === 1
            && s.attackUsedThisTurn === 0 && target.hp === 3,
        { tcHp: tc.hp, tcHand: tc.hand.length, targetHp: target.hp, targetHand: target.hand.length, atkUsed: s.attackUsedThisTurn })
}

// ── 振锋：结算后差 0 → 对一名其他角色造成 1 点伤害 ──
{
    const s = setup(414)
    const tc = s.generals[3]
    const target = s.generals[2]
    const other = s.generals[1]
    tc.hand = [slash('zf-slash4'), filler('zf-fill4')] as never
    target.hand = [filler('zf-t4')] as never
    syncCardState(s)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zf-slash4', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    declineResponses(s)
    const ask = findPending(s, 'taishici_sp_zhenfeng_damage_target')
    check('振锋：差0询问对一名其他角色造成1点伤害', !!ask,
        { targetHp: target.hp, pending: s.pendingResponseQueue.map((p: any) => `${p.type}:${(p.context as any)?.skillId}`) })
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [1] } as any)
    check('振锋：差0对所选其他角色造成1点伤害',
        other.hp === 3 && target.hp === 2,
        { otherHp: other.hp, targetHp: target.hp })
}

// ── 振锋：结算后差 ≥3 → 回复1点体力 ──
{
    const s = setup(415)
    const tc = s.generals[3]
    const target = s.generals[2]
    tc.hp = 3
    tc.hand = [slash('zf-slash5'), filler('zf-fill5')] as never
    target.hand = [filler('zf-t5a'), filler('zf-t5b'), filler('zf-t5c'), filler('zf-t5d')] as never
    syncCardState(s)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zf-slash5', targetIndices: [2] } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    declineResponses(s)
    check('振锋：差3及以上回复1点体力',
        tc.hp === 4 && target.hp === 3 && s.attackUsedThisTurn === 1,
        { tcHp: tc.hp, targetHp: target.hp, atkUsed: s.attackUsedThisTurn })
}

// ── 振锋：目标手牌数少于你时不询问，但此杀伤害+1 ──
{
    const s = setup(416)
    const tc = s.generals[3]
    const target = s.generals[2]
    tc.hand = [slash('zf-slash6'), filler('zf-fill6a'), filler('zf-fill6b')] as never
    target.hand = [filler('zf-t6')] as never
    syncCardState(s)
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zf-slash6', targetIndices: [2] } as any)
    check('振锋：目标手牌数小于你时不询问拿/弃', !findPending(s, 'taishici_sp_zhenfeng'),
        s.pendingResponseQueue.map((p: any) => `${p.type}:${(p.context as any)?.skillId}`))
    declineResponses(s)
    check('振锋：目标手牌数小于你时此杀伤害+1',
        target.hp === 2,
        { targetHp: target.hp, log: (s.log ?? []).slice(-6).map((l: any) => String(l?.text ?? l)) })
}
}

{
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
}

{
function basic(id: string, name: any = BasicCardName.PEACH, suit: CardSuit = CardSuit.HEART): any {
    return card(id, name, suit, 3, CardCategory.BASIC)
}

function slash(id: string, suit: CardSuit = CardSuit.SPADE, name: any = BasicCardName.ATTACK): any {
    return card(id, name, suit, 7, CardCategory.BASIC)
}

function duel(id: string, suit: CardSuit = CardSuit.SPADE): any {
    return card(id, TrickCardName.DUEL, suit, 7, CardCategory.TRICK, { trickType: 'instant' })
}

function dodge(id: string, suit: CardSuit = CardSuit.HEART): any {
    return basic(id, BasicCardName.DODGE, suit)
}

function deckCards(n: number, prefix = 'deck'): Card[] {
    return Array.from({ length: n }, (_, i) => basic(`${prefix}-${i}`, BasicCardName.PEACH, CardSuit.DIAMOND) as Card)
}

function setup(stateGenerals: any, seed: number): any {
    const s = stateGenerals
    s.turnSerial = 1
    s.roundSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.attackUsedThisTurn = 0
    s.slashUsedThisTurn = 0
    s.deck = deckCards(80)
    return s
}

function declineDodge(state: any): void {
    for (let guard = 0; guard < 10 && state.negateWindow; guard++) negateWindowTimeout(state)
    for (let guard = 0; guard < 20 && state.pendingResponseQueue.length > 0; guard++) {
        const p = state.pendingResponseQueue[0]
        if (p.type === ResponseType.DODGE) {
            const g = state.generals[p.targetGeneralIndex ?? 0]
            handleRespond(state, g?.playerId ?? '', { action: 'decline' } as any)
            continue
        }
        break
    }
}

// ── 神庞统：凤燎 ──
{
    const s = setup(build(['pangtong_shen', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 4303), 4303)
    const pt = s.generals[3]
    const target = s.generals[4]
    s.activeGeneralIndex = 3
    pt.hand = [slash('fl-s')] as never
    target.hand = [] as never
    const h0 = target.hand.length
    handleUseCard(s, pt.playerId, { cardId: 'fl-s', targetIndices: [4] } as any)
    declineDodge(s)
    check('凤燎：阳令唯一目标摸一张牌并翻转为阴', target.hand.length === h0 + 1 && pt.pangtongShenFengliaoYang === false && target.hp === 3,
        { hand: target.hand.length, yang: pt.pangtongShenFengliaoYang, hp: target.hp })
    // 阴：直接以转换后状态触发，对唯一目标造成1点火焰伤害
    const hpBefore = target.hp
    pt.pangtongShenFengliaoYang = false
    maybePangtongShenFengliao(s, pt, duel('fl-d'), [target])
    check('凤燎：阴对唯一目标造成1点火焰伤害并翻转为阳', target.hp === hpBefore - 1 && pt.pangtongShenFengliaoYang === true,
        { hp: target.hp, before: hpBefore, yang: pt.pangtongShenFengliaoYang })
}

// ── 乐就：催进 ──
{
    const s = setup(build(['yuejiu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 4305), 4305)
    const lj = s.generals[3]
    const user = s.generals[4]
    const victim = s.generals[5]
    s.activeGeneralIndex = 4
    lj.hand = [basic('cj-cost')] as never
    user.hand = [slash('cj-s')] as never
    victim.hand = [] as never
    victim.hp = 4
    handleUseCard(s, user.playerId, { cardId: 'cj-s', targetIndices: [5] } as any)
    check('催进：攻击范围内的角色使用【杀】时询问', !!findPending(s, 'lejiu_cuijin'),
        s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    handleRespond(s, lj.playerId, { action: 'confirm' } as any)
    check('催进：确认后选择弃置一张牌', !!findPending(s, 'lejiu_cuijin_pick'),
        s.pendingResponseQueue.map((p: any) => (p.context as any)?.skillId))
    handleRespond(s, lj.playerId, { cardIds: ['cj-cost'] } as any)
    declineDodge(s)
    check('催进：弃置一张牌令此牌伤害+1', victim.hp === 2 && lj.hand.length === 0 && s.discard.some((c: any) => c.id === 'cj-cost'),
        { hp: victim.hp, hand: lj.hand.length, discard: s.discard.map((c: any) => c.id) })
}

{
    const s = setup(build(['yuejiu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 4306), 4306)
    const lj = s.generals[3]
    const user = s.generals[4]
    const victim = s.generals[5]
    s.activeGeneralIndex = 4
    lj.hand = [basic('cj2-cost')] as never
    user.hand = [slash('cj2-s')] as never
    victim.hand = [dodge('cj2-d')] as never
    victim.hp = 4
    handleUseCard(s, user.playerId, { cardId: 'cj2-s', targetIndices: [5] } as any)
    handleRespond(s, lj.playerId, { action: 'confirm' } as any)
    handleRespond(s, lj.playerId, { cardIds: ['cj2-cost'] } as any)
    const dodgePending = s.pendingResponseQueue.find((p: any) => p.type === ResponseType.DODGE)
    check('催进：加伤后的【杀】进入【闪】询问', !!dodgePending)
    if (dodgePending) handleRespond(s, victim.playerId, { cardId: 'cj2-d' } as any)
    check('催进：【杀】被【闪】抵消后摸两张并对使用者造成1点伤害',
        lj.hand.length === 2 && user.hp === 3 && victim.hp === 4,
        { ljHand: lj.hand.length, userHp: user.hp, victimHp: victim.hp, log: s.log.slice(-4).map((x: any) => x.text ?? x) })
}

{
    // 每名目标限一次：重复通知同一目标只结算一次
    const s = setup(build(['yuejiu', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 4307), 4307)
    const lj = s.generals[3]
    const user = s.generals[4]
    lj.lejiuCuijinMarks = [{ cardId: 'cj3-s', userIndex: 4, targetIndices: [5], penalized: [] }]
    lj.hand = [] as never
    user.hp = 4
    notifyLejiuCuijinNullified(s, 'cj3-s', 5)
    notifyLejiuCuijinNullified(s, 'cj3-s', 5)
    check('催进：每名目标限一次（被无效/抵消补偿不重复）', lj.hand.length === 2 && user.hp === 3,
        { hand: lj.hand.length, userHp: user.hp })
}
}

{
function basic(id: string, name: any = BasicCardName.DODGE, suit: CardSuit = CardSuit.HEART, value = 2): any {
    return card(id, name, suit, value, CardCategory.BASIC)
}

function trick(id: string, name: TrickCardName, suit: CardSuit = CardSuit.HEART, value = 7): any {
    return card(id, name, suit, value, CardCategory.TRICK, { trickType: 'instant' })
}

function baseSetup(humanIds: string[], seed: number, activeIdx = 3) {
    const s = build(humanIds, ['caocao', 'zhenji', 'guojia'], seed)
    s.pendingResponseQueue = []
    s.turnSerial = 10
    s.actionPhaseSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = activeIdx
    return s
}

// ── ⑥：张布·惩凶：使用锦囊仅指定其他角色后询问，X 含本牌 ────
{
    const s = baseSetup(['zhangbu', 'huatuo', 'sunquan'], 9405, 3)
    const zhangbu = s.generals[3]
    const target = s.generals[4]
    zhangbu.hand = [trick('zb-trick', TrickCardName.DISMANTLE, CardSuit.HEART),
        basic('zb-extra', BasicCardName.DODGE, CardSuit.HEART)] as never
    target.hand = [basic('red-card', BasicCardName.ATTACK, CardSuit.HEART, 5),
        basic('black-card', BasicCardName.ATTACK, CardSuit.SPADE, 6)] as never
    target.hp = 4
    zhangbu.cardsUsedPhaseCount = 0
    handleUseCard(s, zhangbu.playerId, { cardId: 'zb-trick', targetIndices: [4] } as any)
    s.negateWindow = undefined
    const ask = findPending(s, 'zhangbu_chengxiong')
    check('惩凶：使用仅指定其他角色的锦囊后询问，X 为本阶段用牌数（含本牌）',
        !!ask && (ask.context as any).zhangbu_chengxiong_x === 1, { queue: queue(s), ctx: ask?.context })
    handleRespond(s, zhangbu.playerId, { action: 'confirm' } as any)
    const choose = findPending(s, 'zhangbu_chengxiong')
    const cands = ((choose?.context as any)?.candidateIndices ?? []) as number[]
    check('惩凶：可选择牌数大于等于 X 的角色',
        !!choose && choose.type === ResponseType.SKILL_CHOOSE_TARGET && cands.includes(4) && cands.includes(3),
        { cands, queue: queue(s) })
    handleRespond(s, zhangbu.playerId, { targetIndex: 4 } as any)
    const askDiscard = findPending(s, 'zhangbu_chengxiong_discard')
    check('惩凶：选择目标后询问是否弃置其一张牌',
        !!askDiscard && askDiscard.type === ResponseType.SKILL_ACTIVATE_CONFIRM, queue(s))
    // 队里已有其它响应时，选牌询问必须插到它们之前（原来的 push 排到队尾：轮到它时目标那张牌已被用掉 → 「只能选择该角色的牌」）
    const zbDummy: any = { type: ResponseType.DODGE, targetGeneralIndex: 4, context: {} }
    s.pendingResponseQueue.push(zbDummy)
    handleRespond(s, zhangbu.playerId, { action: 'confirm' } as any)
    const pick = findPending(s, 'zhangbu_chengxiong_discard')
    check('惩凶：由张布选择目标的一张牌（手牌/装备）',
        !!pick && pick.type === ResponseType.SKILL_PICK_CARD
            && ((pick.context as any)?.candidateCardIds ?? []).includes('red-card')
            && ((pick.context as any)?.candidateCardIds ?? []).includes('black-card'),
        { queue: queue(s), ctx: pick?.context })
    check('惩凶：选牌询问插队首（排在已入队的其它响应之前）',
        !!pick && s.pendingResponseQueue[0] === pick, queue(s))
    s.pendingResponseQueue = s.pendingResponseQueue.filter((p: any) => p !== zbDummy)
    handleRespond(s, zhangbu.playerId, { cardId: 'red-card' } as any)
    check('惩凶：弃置同颜色牌后对目标造成1点伤害',
        target.hp === 3 && !target.hand.some((c: any) => c.id === 'red-card'),
        { hp: target.hp, hand: target.hand.map((c: any) => c.id) })
}

// ── ⑦：张布·惩凶：颜色不同不造成伤害；X 升高后筛掉牌数不足者 ──
{
    const s = baseSetup(['zhangbu', 'huatuo', 'sunquan'], 9406, 3)
    const zhangbu = s.generals[3]
    const target = s.generals[4]
    zhangbu.hand = [trick('zb-trick2', TrickCardName.DISMANTLE, CardSuit.HEART)] as never
    target.hand = [basic('black-only', BasicCardName.ATTACK, CardSuit.SPADE, 6)] as never
    target.hp = 4
    zhangbu.cardsUsedPhaseCount = 1 // 本牌使用后 X=2；目标只有1张牌，不是候选
    handleUseCard(s, zhangbu.playerId, { cardId: 'zb-trick2', targetIndices: [4] } as any)
    s.negateWindow = undefined
    handleRespond(s, zhangbu.playerId, { action: 'confirm' } as any)
    check('惩凶：没有牌数达到 X 的角色时不进入选目标',
        !s.pendingResponseQueue.some((p: any) => (p.context as any)?.skillId === 'zhangbu_chengxiong'
            && p.type === ResponseType.SKILL_CHOOSE_TARGET),
        queue(s))

    const s2 = baseSetup(['zhangbu', 'huatuo', 'sunquan'], 9407, 3)
    const zb2 = s2.generals[3]
    const t2 = s2.generals[4]
    zb2.hand = [trick('zb-trick3', TrickCardName.DISMANTLE, CardSuit.HEART)] as never
    t2.hand = [basic('t2-black', BasicCardName.ATTACK, CardSuit.CLUB, 6),
        basic('t2-black2', BasicCardName.ATTACK, CardSuit.CLUB, 7)] as never
    t2.hp = 4
    zb2.cardsUsedPhaseCount = 0
    handleUseCard(s2, zb2.playerId, { cardId: 'zb-trick3', targetIndices: [4] } as any)
    s2.negateWindow = undefined
    handleRespond(s2, zb2.playerId, { action: 'confirm' } as any)
    handleRespond(s2, zb2.playerId, { targetIndex: 4 } as any)
    handleRespond(s2, zb2.playerId, { action: 'confirm' } as any)
    handleRespond(s2, zb2.playerId, { cardId: 't2-black' } as any)
    check('惩凶：弃置不同颜色牌不造成伤害',
        t2.hp === 4 && !t2.hand.some((c: any) => c.id === 't2-black'),
        { hp: t2.hp, hand: t2.hand.map((c: any) => c.id) })
}
}

// ── 势贺齐·绮胄：判定区/装备区进牌标记“应机”，【杀】触发下次摸两张标记，回合结束清理 ──
{
    const s = build(['heqi_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9421)
    s.pendingResponseQueue = []
    s.turnSerial = 21
    s.activeGeneralIndex = 3
    const hq = s.generals[3]
    const target = s.generals[4]
    hq.hand = [] as never
    target.hand = [
        card('qz-slash', BasicCardName.ATTACK, CardSuit.HEART, 7, CardCategory.BASIC),
        card('qz-dodge', BasicCardName.DODGE, CardSuit.HEART, 2, CardCategory.BASIC),
    ] as never
    s.deck = [
        card('qz-d1', BasicCardName.PEACH, CardSuit.HEART, 3, CardCategory.BASIC),
        card('qz-d2', BasicCardName.PEACH, CardSuit.HEART, 4, CardCategory.BASIC),
    ] as never
    syncCardState(s)
    hq.equip.weapon = card('qz-eq1', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 1, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.WEAPON }) as never
    syncCardState(s)
    const ask1 = findPending(s, 'heqi_shi_qizhou')
    check('绮胄：牌进入装备区后询问发动', !!ask1, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('绮胄：确认后选择一名有手牌的角色', !!findPending(s, 'heqi_shi_qizhou_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    check('绮胄：选择其一张手牌标记', !!findPending(s, 'heqi_shi_qizhou_pick')
        && ((findPending(s, 'heqi_shi_qizhou_pick')!.context as any).candidateCardIds ?? []).includes('qz-slash'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'qz-slash' } as any)
    const marked = target.hand.find((c: any) => c.id === 'qz-slash') as any
    check('绮胄：标记为“应机”牌；为【杀】时下次发动后摸两张并标记',
        !!marked?.yingji && hq.heqiShiQizhouBonus === true,
        { marked: !!marked?.yingji, bonus: hq.heqiShiQizhouBonus })

    // 第二次：装备区再进牌（护甲槽），这次标记非【杀】，消耗上次加成摸两张并标记
    hq.equip.armor = card('qz-eq2', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2, CardCategory.EQUIPMENT,
        { equipSlot: EquipSlot.ARMOR }) as never
    syncCardState(s)
    const ask2 = findPending(s, 'heqi_shi_qizhou')
    check('绮胄：第二张牌进入装备区后再次询问', !!ask2, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'qz-dodge' } as any)
    const drawnYingji = hq.hand.filter((c: any) => c.yingji)
    check('绮胄：上次标到【杀】后本次发动摸两张牌并标记为“应机”牌',
        drawnYingji.length >= 2 && hq.heqiShiQizhouBonus === false
            && (target.hand.find((c: any) => c.id === 'qz-dodge') as any)?.yingji === true,
        { hand: hq.hand.map((c: any) => ({ id: c.id, y: !!c.yingji })), bonus: hq.heqiShiQizhouBonus })
    clearHeqiYingjiAtTurnEnd(s)
    check('绮胄：回合结束后所有角色手牌中的“应机”牌置入弃牌堆',
        [...hq.hand, ...target.hand].every((c: any) => !c.yingji)
            && s.discard.some((c: any) => c.id === 'qz-slash')
            && s.discard.some((c: any) => c.id === 'qz-dodge'),
        { hq: hq.hand.map((c: any) => c.id), target: target.hand.map((c: any) => c.id), discard: s.discard.map((c: any) => c.id) })
}

// ── 势贺齐·绮胄②：摸牌阶段额外摸两张并标记 ──
{
    const s = build(['heqi_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9422)
    s.pendingResponseQueue = []
    s.turnSerial = 22
    s.activeGeneralIndex = 3
    const hq = s.generals[3]
    s.deck = [
        card('qz-draw1', BasicCardName.DODGE, CardSuit.HEART, 1, CardCategory.BASIC),
        card('qz-draw2', BasicCardName.DODGE, CardSuit.HEART, 2, CardCategory.BASIC),
        card('qz-draw3', BasicCardName.DODGE, CardSuit.HEART, 3, CardCategory.BASIC),
        card('qz-draw4', BasicCardName.DODGE, CardSuit.HEART, 4, CardCategory.BASIC),
    ] as never
    const drawn = drawForTurn(s, hq, 2) as Card[]
    check('绮胄：摸牌阶段额外摸两张牌且标记为“应机”牌',
        drawn.length === 4 && drawn.slice(2).every((c: any) => c.yingji === true)
            && drawn.slice(0, 2).every((c: any) => !c.yingji),
        drawn.map((c: any) => ({ id: c.id, y: !!c.yingji })))
}

// ── 势贺齐·绮胄：牌进入判定区也触发 ──
{
    const s = build(['heqi_shi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 9430)
    s.pendingResponseQueue = []
    s.turnSerial = 30
    s.activeGeneralIndex = 3
    const hq = s.generals[3]
    const target = s.generals[4]
    hq.hand = [] as never
    target.hand = [card('qz-ju-card', BasicCardName.DODGE, CardSuit.HEART, 9, CardCategory.BASIC)] as never
    syncCardState(s)
    hq.judgeZone = [card('qz-ju-1', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6, CardCategory.TRICK, { trickType: 'delayed' })] as never
    syncCardState(s)
    check('绮胄：牌进入判定区后也询问发动', !!findPending(s, 'heqi_shi_qizhou'), queue(s))
}

// 继锋（霍弋）：主动按钮入口与锁定拦截一致——【杀】当唯一牌名，或唯一牌名当【无中生有】
{
    const mk = (names: string[], handCard: Card) => {
        const s = build(['huoyi', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 761)
        s.activeGeneralIndex = 3
        s.turnPhase = TurnPhase.ACTION
        s.turnSerial = 61
        s.pendingResponseQueue = []
        s.log = []
        s.deck = [
            card('hy-d1', BasicCardName.DODGE, CardSuit.HEART, 3, CardCategory.BASIC),
            card('hy-d2', BasicCardName.DODGE, CardSuit.HEART, 4, CardCategory.BASIC),
        ] as never
        const hy = s.generals[3]
        hy.huoyiLastNames = names
        hy.hand = [handCard] as never
        syncCardState(s)
        return { s, hy }
    }
    // 【杀】当唯一需要使用的牌（两次记录为闪/无中生有，出牌阶段唯一需要的是无中生有）
    {
        const { s, hy } = mk([BasicCardName.DODGE, TrickCardName.DRAW_TWO],
            card('hy-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7, CardCategory.BASIC))
        const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'huoyi_jifeng', cardIds: ['hy-slash'], targetIndices: [] } as any)
        check('继锋：点技能按钮可用【杀】当唯一牌名【无中生有】并进入结算',
            !(res && 'error' in (res as any))
                && !hy.hand.some((c: any) => c.id === 'hy-slash')
                && s.log.some((l: any) => String(l.text ?? l).includes('继锋') && String(l.text ?? l).includes('无中生有')),
            { res: res ?? null, hand: hy.hand.map((c: any) => c.id), log: s.log.slice(-3) })
    }
    // 唯一牌名当【无中生有】
    {
        const { s, hy } = mk([BasicCardName.DODGE, TrickCardName.DISMANTLE],
            card('hy-dismantle', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: TrickType.INSTANT }))
        const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'huoyi_jifeng', cardIds: ['hy-dismantle'], targetIndices: [] } as any)
        check('继锋：点技能按钮可将唯一牌名【过河拆桥】当【无中生有】使用',
            !(res && 'error' in (res as any))
                && !hy.hand.some((c: any) => c.id === 'hy-dismantle')
                && s.log.some((l: any) => String(l.text ?? l).includes('继锋') && String(l.text ?? l).includes('无中生有')),
            { res: res ?? null, hand: hy.hand.map((c: any) => c.id), log: s.log.slice(-3) })
    }
    // 不满足唯一牌名时明确报错、不消耗手牌
    {
        const { s, hy } = mk([BasicCardName.DODGE, BasicCardName.DODGE],
            card('hy-slash2', BasicCardName.ATTACK, CardSuit.SPADE, 8, CardCategory.BASIC))
        const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'huoyi_jifeng', cardIds: ['hy-slash2'], targetIndices: [] } as any)
        check('继锋：没有唯一需要使用的牌名时拒绝发动且不消耗牌',
            !!res && 'error' in (res as any) && hy.hand.length === 1 && hy.hand[0].id === 'hy-slash2',
            { res: res ?? null, hand: hy.hand.map((c: any) => c.id) })
    }
}

// 竭御（霍峻）：主动按钮入口与锁定转化一致——无目标当【无中生有】，选其他角色当【杀】
{
    const mkHj = (targetIndices: number[], budget = 1) => {
        const s = build(['huojun', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 762)
        s.activeGeneralIndex = 3
        s.turnPhase = TurnPhase.ACTION
        s.turnSerial = 62
        s.pendingResponseQueue = []
        s.log = []
        s.deck = [
            card('hj-d1', BasicCardName.DODGE, CardSuit.HEART, 3, CardCategory.BASIC),
            card('hj-d2', BasicCardName.DODGE, CardSuit.HEART, 4, CardCategory.BASIC),
        ] as never
        const hj = s.generals[3]
        hj.huojunJieyuValue = budget
        hj.hand = [card('hj-src', BasicCardName.DODGE, CardSuit.HEART, 7, CardCategory.BASIC)] as never
        s.generals[4].hand = [card('hj-tgt', BasicCardName.DODGE, CardSuit.SPADE, 2, CardCategory.BASIC)] as never
        syncCardState(s)
        return { s, hj, targetIndices }
    }
    {
        const { s, hj, targetIndices } = mkHj([])
        const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'huojun_jieyu', cardIds: ['hj-src'], targetIndices } as any)
        check('竭御：点技能按钮不选目标时可将手牌当【无中生有】使用',
            !(res && 'error' in (res as any))
                && !hj.hand.some((c: any) => c.id === 'hj-src')
                && s.log.some((l: any) => String(l.text ?? l).includes('竭御') && String(l.text ?? l).includes('无中生有')),
            { res: res ?? null, hand: hj.hand.map((c: any) => c.id), log: s.log.slice(-3) })
    }
    {
        const { s, hj, targetIndices } = mkHj([4])
        const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'huojun_jieyu', cardIds: ['hj-src'], targetIndices } as any)
        check('竭御：点技能按钮选择其他角色时可将手牌当【杀】使用',
            !(res && 'error' in (res as any))
                && !hj.hand.some((c: any) => c.id === 'hj-src')
                && s.log.some((l: any) => String(l.text ?? l).includes('竭御') && String(l.text ?? l).includes('杀')),
            { res: res ?? null, hand: hj.hand.map((c: any) => c.id), log: s.log.slice(-3) })
    }
    {
        const { s, hj, targetIndices } = mkHj([4], 0.5)
        const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'huojun_jieyu', cardIds: ['hj-src'], targetIndices } as any)
        check('竭御：本轮次数不足时拒绝发动且不消耗手牌',
            !!res && 'error' in (res as any) && hj.hand.length === 1 && hj.hand[0].id === 'hj-src',
            { res: res ?? null, hand: hj.hand.map((c: any) => c.id) })
    }
}

// 火计（界卧龙诸葛）：主动按钮入口不应落到「未知技能」
{
    const s = build(['wolong_jie', 'sunquan', 'huatuo'], ['zhangfei', 'machao', 'lvmeng_jie'], 763)
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.turnSerial = 63
    s.pendingResponseQueue = []
    s.log = []
    const wl = s.generals[3]
    wl.hand = [card('wl-red', BasicCardName.PEACH, CardSuit.HEART, 7, CardCategory.BASIC)] as never
    s.generals[4].hand = [card('wl-tgt', BasicCardName.DODGE, CardSuit.SPADE, 2, CardCategory.BASIC)] as never
    syncCardState(s)
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wolong_jie_huoji', cardIds: ['wl-red'], targetIndices: [4] } as any)
    check('火计：界卧龙诸葛点技能按钮可用红色手牌当【火攻】使用',
        !(res && 'error' in (res as any)) && !wl.hand.some((c: any) => c.id === 'wl-red'),
        { res: res ?? null, hand: wl.hand.map((c: any) => c.id) })
}

finishChecks('乱斗池机制断言：用牌目标响应与牌堆装备')
