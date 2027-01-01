/**
 * 单机引擎回归检查：npm run check --workspace=client
 * 全部用例使用固定随机种子，失败时退出码非 0。
 */
import { Faction, SeatRole, TurnPhase, CardSuit, CardCategory, BasicCardName, TrickCardName, TrickType, EquipSlot, EquipmentCardName, ResponseType, SkillType } from 'sgsoffline-shared'
import { pendingCtx } from '../../src/engine/pending-context'
import { createGeneralInstance, getHandLimit, getAttackRange, toClientView } from '../../src/engine/game-state'
import { getGeneralById, getSkillDefById, BRAWL_POOL_IDS } from '../../src/engine/generals'
import { positionRoleOf } from '../../src/engine/position-roles'
import { dealDamage, handleRespond, handleUseCard, handleUseSkill, processAutoExecutePending, maybeZongxuan, syncCardState, triggerZhimeng, triggerQiluan, xiaofanCardUsable } from '../../src/engine/game-actions'
import { applyFieldMove, currentPhaseKey, discardCardsOf, markCentralCard } from '../../src/engine/game-actions/base'
import { resolvePindian } from '../../src/engine/game-actions/pindian'
import { maybeChendengZhouxuanOnCard } from '../../src/engine/game-actions/huanjie-skills'
import { HUMAN_PLAYER_ID, AI_PLAYER_ID } from '../../src/engine/local-match'
import { createLandlordMatch, setupLandlordPlay } from '../../src/modes/FightTheLandlord/landlord-match'
import { finishJudgePhaseAndContinue, runTurnStart, handleDiscard, handleEndTurn } from '../../src/engine/turn-manager'
import { generalHasSkill } from '../../src/engine/skill-state'
import { runEndPhaseSkills } from '../../src/engine/turn-end-phase'
import { aiRespond } from '../../src/engine/local-ai'
import { respondSkillActivateConfirm } from '../../src/engine/ai-respond-branches'
import { pickSkillOption } from '../../src/engine/ai-skill-option'
import { GENERAL_IMAGE } from '../../src/data/generalImages'
import { getSkillHandler } from '../../src/engine/skill-registry'
import { maybeCaoshuangShanzhuanEnd, maybeKuangbiEnd, maybeKuangbiStart, maybeSunjianShanJuelie, maybeZhujunCuipo, maybeZhurongMouYalian, maybeZhujunShanJujiang } from '../../src/engine/game-actions/wangyun-zu-skills'
import { maybeLiujinQixinOnDraw, maybeZhongyuZhidui, maybeZhurongSpTanluanNegated } from '../../src/engine/game-actions/liujinliupei-skills'
import { initXujingShangyuState, maybeXujingShangyuPass, maybeXujingSpCaixia, noteXujingSpCaixiaCardUsed } from '../../src/engine/game-actions/xujing-sp-skills'
import { applyPindiChain, maybeCaoyingLingrenUse, maybeQiaoshiEndPhase, noteYanyuSlashLost, yanyuDisabledThisTurn } from '../../src/engine/game-actions/caoying-skills'
import { notifyRecast } from '../../src/engine/game-actions/recast-hooks'
import { duduanAtBoundary, duduanAtTurnEnd, maybeDuduanTurnStart } from '../../src/engine/turn-duduan'
import { enterDyingState, handleDeath } from '../../src/engine/game-actions/dying'
import { clearHongyiMarksOf } from '../../src/engine/game-actions/yanghuiyu-hongyi-skills'
import { maybeWangyuanjiShiyuTurnStart, maybeWangyuanjiShuaijian, resolveWangyuanjiShiyuAtTurnEnd, shiyuLimitThisRound } from '../../src/engine/game-actions/wangyuanji-skills'
import { applyQiangwuOnSlash, maybeMachaoSpZhuiji, maybeShichouResolved, maybeXujingBoming, maybeXujingEjian, maybeZhangliaoXingWeifeng, noteShichouSlash, qiangwuFreeOfLimit, sweepXujingEjianLoss, triggerBinglueDiscard, triggerZhangxingcaiShenxian } from '../../src/engine/game-actions/zhanghe-xing-skills'
import { buildMatch as build, card, check, findPending, finishChecks, queue } from '../harness'
import { beginActionPhase } from '../../src/engine/turn-action-phase'
import { triggerHongyanChoose } from '../../src/engine/game-actions/setup'

console.log('[界韩当：弓骑同花色杀不计入次数限制 + 首轮解烦复原]')
{
    const s = build(['handang_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 921)
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const hd = s.generals[3]
    hd.hand = [
        card('gq-cost', TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('gq-s1', BasicCardName.ATTACK, CardSuit.CLUB, 7),
        card('gq-s2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
        card('gq-s3', BasicCardName.ATTACK, CardSuit.HEART, 9),
    ]
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'handang_gongqi', cardIds: ['gq-cost'] } as any)
    check('弓骑：记录弃置牌花色并令攻击范围无限',
        !(res && 'error' in res) && hd.gongqiSuit === CardSuit.CLUB && hd.infiniteRangePhase === true,
        { res, suit: hd.gongqiSuit })
    const first = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'gq-s1', targetIndices: [0] } as any)
    check('弓骑：第一张同花色杀可以使用', !(first && 'error' in first), first)
    s.pendingResponseQueue = []
    s.attackUsedThisTurn = 1
    const second = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'gq-s2', targetIndices: [0] } as any)
    check('弓骑：同花色杀不计次数限制', !(second && 'error' in second), second)
    s.pendingResponseQueue = []
    const third = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'gq-s3', targetIndices: [0] } as any)
    check('弓骑：其他花色仍受次数限制', !!third && 'error' in third, third)

    const s2 = build(['handang_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 922)
    s2.turnSerial = 1
    s2.turnPhase = TurnPhase.ACTION
    s2.activeGeneralIndex = 3
    s2.roundState = { roundNumber: 1, firstMover: Faction.WARM, currentActionStep: 3 }
    const hd2 = s2.generals[3]
    const jf = handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'handang_jiefan', targetIndices: [0] } as any)
    check('解烦：第一轮发动后标记待复原',
        !(jf && 'error' in jf) && hd2.usedLimitedSkills.includes('handang_jiefan')
        && hd2.jiefanRestoreTurn === 1, { jf, restore: hd2.jiefanRestoreTurn })
    runEndPhaseSkills(s2, hd2)
    check('解烦：回合结束时复原',
        !hd2.usedLimitedSkills.includes('handang_jiefan') && hd2.jiefanRestoreTurn === undefined,
        hd2.usedLimitedSkills)
}

console.log('[不计入次数限制：先出这种【杀】不再吃掉常规的那一次]')
{
    const s = build(['handang_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9261)
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const hd = s.generals[3]
    s.generals[0].hand = []
    s.generals[1].hand = []
    hd.hand = [
        card('q-cost', TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('q-free', BasicCardName.ATTACK, CardSuit.CLUB, 7),
        card('q-normal1', BasicCardName.ATTACK, CardSuit.HEART, 8),
        card('q-normal2', BasicCardName.ATTACK, CardSuit.HEART, 9),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'handang_gongqi', cardIds: ['q-cost'] } as any)
    // 弓骑同花色的【杀】「不计入次数限制」：出完后本回合的常规出杀次数仍然可用
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'q-free', targetIndices: [0] } as any)
    s.pendingResponseQueue = []
    check('不计入次数限制：弓骑同花色杀不占用出杀次数', s.attackUsedThisTurn === 0, s.attackUsedThisTurn)
    check('不计入次数限制：但杀的张数仍然递增（酒的绑定用）', s.slashUsedThisTurn === 1, s.slashUsedThisTurn)
    const normal = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'q-normal1', targetIndices: [0] } as any)
    s.pendingResponseQueue = []
    check('不计入次数限制：之后仍能出常规【杀】', !(normal && 'error' in normal), normal)
    check('不计入次数限制：常规【杀】照常占用次数', s.attackUsedThisTurn === 1, s.attackUsedThisTurn)
    const third = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'q-normal2', targetIndices: [0] } as any)
    check('不计入次数限制：常规次数用完后再出被拒', !!third && 'error' in third, third)
}

console.log('[酒的加成只对一张【杀】生效：不计入次数限制的杀也不会重复吃酒]')
{
    const s = build(['handang_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 9262)
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const hd = s.generals[3]
    const victim = s.generals[0]
    victim.hand = []
    s.generals[1].hand = []
    hd.hand = [
        card('w-cost', TrickCardName.DISMANTLE, CardSuit.CLUB, 3, CardCategory.TRICK, { trickType: 'instant' }),
        card('w-free1', BasicCardName.ATTACK, CardSuit.CLUB, 7),
        card('w-free2', BasicCardName.ATTACK, CardSuit.CLUB, 8),
    ]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'handang_gongqi', cardIds: ['w-cost'] } as any)
    hd.wineDrunk = true
    const hpBefore = victim.hp
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'w-free1', targetIndices: [0] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: [] } as any)
    check('酒+免次杀：第一张造成2点伤害', victim.hp === hpBefore - 2, { hp: victim.hp, before: hpBefore })
    const hpMid = victim.hp
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'w-free2', targetIndices: [0] } as any)
    handleRespond(s, AI_PLAYER_ID, { cardIds: [] } as any)
    check('酒+免次杀：第二张只造成1点伤害（酒已耗尽）', victim.hp === hpMid - 1, { hp: victim.hp, mid: hpMid })
}

console.log('[毌丘俭：征荣 / 鸿举 / 清侧]')
{
    // 征荣：使用伤害牌指定目标后，可挑一名「手牌数不小于你」的目标，取走其一张牌（由毌丘俭选）
    const s = build(['guanqiujian', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 923)
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const gq = s.generals[3]
    const ally = s.generals[4]
    ally.hand = [
        card('zr-a1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zr-a2', BasicCardName.DODGE, CardSuit.CLUB, 5),
    ]
    gq.hand = [
        card('zr-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zr-d1', BasicCardName.DODGE, CardSuit.HEART, 9),
    ]
    gq.slashLimitDelta = 3
    handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'zr-s1', targetIndices: [4] } as any)
    const zrAsk = findPending(s, 'guanqiujian_zhengrong')
    check('征荣：第一张伤害牌指定目标后就询问（不再等偶数张）', !!zrAsk, queue(s))
    if (zrAsk) {
        check('征荣：候选只含手牌数不小于自己的目标',
            JSON.stringify((zrAsk.context as any)?.candidateIndices ?? []) === JSON.stringify([4]),
            (zrAsk.context as any)?.candidateIndices)
        s.pendingResponseQueue = [zrAsk]
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
        const zrPick = findPending(s, 'guanqiujian_zhengrong')
        check('征荣：选完角色再问取哪一张牌',
            !!zrPick && (zrPick.context as any)?.trickType === 'zhengrong', queue(s))
        if (zrPick) {
            s.pendingResponseQueue = [zrPick]
            handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand', cardId: 'zr-a1' } as any)
            check('征荣：指定的那张牌被置于武将牌上（不是随机、也不进弃牌堆）',
                (gq.generalPile?.length ?? 0) === 1
                && gq.generalPile?.[0]?.id === 'zr-a1'
                && ally.hand.length === 1,
                { pile: gq.generalPile?.map(c => c.id), hand: ally.hand.map(c => c.id) })
        }
    }

    // 反例：目标手牌数小于自己 → 不给询问
    const sNeg = build(['guanqiujian', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 925)
    sNeg.turnSerial = 1
    sNeg.turnPhase = TurnPhase.ACTION
    sNeg.activeGeneralIndex = 3
    const gqNeg = sNeg.generals[3]
    const allyNeg = sNeg.generals[4]
    allyNeg.hand = []
    gqNeg.hand = [
        card('zn-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zn-d1', BasicCardName.DODGE, CardSuit.HEART, 9),
        card('zn-d2', BasicCardName.DODGE, CardSuit.CLUB, 10),
    ]
    gqNeg.slashLimitDelta = 3
    handleUseCard(sNeg, HUMAN_PLAYER_ID, { cardId: 'zn-s1', targetIndices: [4] } as any)
    check('征荣：目标手牌数小于自己时不询问',
        !findPending(sNeg, 'guanqiujian_zhengrong'), queue(sNeg))

    const s2 = build(['guanqiujian', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 924)
    s2.turnSerial = 1
    s2.activeGeneralIndex = 3
    const gq2 = s2.generals[3]
    gq2.hand = [
        card('hj-a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('hj-b', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    gq2.generalPile = [
        card('hj-r1', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('hj-r2', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('hj-r3', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    s2.deck = Array.from({ length: 8 }, (_, i) => card('hjd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    s2.generals[0].alive = false
    runTurnStart(s2)
    const hjAsk = findPending(s2, 'guanqiujian_hongju')
    check('鸿举：有角色阵亡且“荣”≥3 时询问', !!hjAsk, queue(s2))
    if (hjAsk) {
        s2.pendingResponseQueue = [hjAsk]
        handleRespond(s2, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const hjPick = findPending(s2, 'guanqiujian_hongju')
        check('鸿举：先摸“荣”数张牌再询问替换', !!hjPick && gq2.hand.length === 5,
            { hand: gq2.hand.length })
        check('鸿举：替换询问要求至少 1 张（若干张）',
            hjPick?.type === ResponseType.SKILL_PICK_CARD && (hjPick.context as any)?.minCount === 1,
            JSON.stringify(hjPick?.context ?? null))
        if (hjPick) {
            s2.pendingResponseQueue = [hjPick]
            const hjZero = handleRespond(s2, HUMAN_PLAYER_ID, { cardIds: [] } as any)
            check('鸿举：若干张≥1，选 0 张被拒绝（不替换须点放弃）',
                !!hjZero && 'error' in hjZero, JSON.stringify(hjZero))
            check('鸿举：拒绝 0 张后询问仍在、未觉醒',
                !!findPending(s2, 'guanqiujian_hongju') && !gq2.awakened,
                `queue=${queue(s2)} awakened=${gq2.awakened}`)
            handleRespond(s2, HUMAN_PLAYER_ID, { cardIds: ['hj-a'] } as any)
            check('鸿举：替换后觉醒并获得清侧',
                gq2.awakened === true && gq2.maxHp === 3 && gq2.acquiredSkills.includes('guanqiujian_qingce')
                && (gq2.generalPile?.length ?? 0) === 3,
                { awakened: gq2.awakened, maxHp: gq2.maxHp, pile: gq2.generalPile?.length })
        }
    }
    gq2.skillsUsedThisTurn = []
    s2.turnPhase = TurnPhase.ACTION
    s2.activeGeneralIndex = 3
    const qcRes = handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'guanqiujian_qingce' } as any)
    check('清侧：移去一张“荣”并询问弃置场上的牌',
        !(qcRes && 'error' in qcRes) && (gq2.generalPile?.length ?? 0) === 2
        && !!findPending(s2, 'guanqiujian_qingce'), { qcRes: qcRes as any, pile: gq2.generalPile?.length })
}

{
    // 鸿举：点「放弃」不替换手牌 → 直接觉醒，不能再次摸牌/再次询问
    const s3 = build(['guanqiujian', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 927)
    s3.turnSerial = 1
    s3.activeGeneralIndex = 3
    const gq3 = s3.generals[3]
    gq3.hand = [card('hj3-a', BasicCardName.DODGE, CardSuit.HEART, 2)]
    gq3.generalPile = [
        card('hj3-r1', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('hj3-r2', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('hj3-r3', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    s3.deck = Array.from({ length: 8 }, (_, i) => card('hj3d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    s3.generals[0].alive = false
    runTurnStart(s3)
    const hj3Ask = findPending(s3, 'guanqiujian_hongju')
    if (hj3Ask) {
        s3.pendingResponseQueue = [hj3Ask]
        handleRespond(s3, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const hj3Pick = findPending(s3, 'guanqiujian_hongju')
        if (hj3Pick) {
            s3.pendingResponseQueue = [hj3Pick]
            const hjDecline = handleRespond(s3, HUMAN_PLAYER_ID, { action: 'decline' } as any)
            check('鸿举：放弃替换直接觉醒且不再重复摸牌/询问',
                hjDecline === undefined && gq3.awakened === true && gq3.hand.length === 4
                && !findPending(s3, 'guanqiujian_hongju'),
                { res: JSON.stringify(hjDecline), hand: gq3.hand.length, awakened: gq3.awakened, queue: queue(s3) })
        } else {
            check('鸿举：确认后挂出替换询问', false, queue(s3))
        }
    } else {
        check('鸿举：准备阶段挂出觉醒询问', false, queue(s3))
    }
}

console.log('[界朱治：安国连续执行]')
{
    const s = build(['zhuzhi_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 925)
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const zz = s.generals[3]
    zz.hand = []
    s.deck = Array.from({ length: 6 }, (_, i) => card('agd' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhuzhi_anguo', targetIndices: [3] } as any)
    const ask = findPending(s, 'zhuzhi_anguo')
    check('安国：发动后先选一项', !(res && 'error' in res) && !!ask, { res, queue: queue(s) })
    if (ask) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, HUMAN_PLAYER_ID, { action: '3' } as any)
        check('安国：补闪同时自己摸牌共得两张，中断后续护甲',
            zz.hand.length === 2 && (zz.armorPoints ?? 0) === 0,
            { hand: zz.hand.length, armor: zz.armorPoints })
    }

    const s2 = build(['zhuzhi_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 927)
    s2.turnSerial = 1
    s2.turnPhase = TurnPhase.ACTION
    s2.activeGeneralIndex = 3
    const zz2 = s2.generals[3]
    zz2.hand = [card('ag-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s2.deck = [
        card('agd2-a', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('agd2-b', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('agd2-c', BasicCardName.ATTACK, CardSuit.HEART, 4),
        ...Array.from({ length: 3 }, (_, i) => card('agd2-x' + i, BasicCardName.DODGE, CardSuit.HEART, 5 + i)),
    ]
    handleUseSkill(s2, HUMAN_PLAYER_ID, { skillId: 'zhuzhi_anguo', targetIndices: [3] } as any)
    const agAsk = findPending(s2, 'zhuzhi_anguo')
    if (agAsk) {
        s2.pendingResponseQueue = [agAsk]
        handleRespond(s2, HUMAN_PLAYER_ID, { action: '1' } as any)
        const slashAsk = findPending(s2, 'zhuzhi_anguo_slash')
        check('安国：第一项由目标决定是否出杀', !!slashAsk, queue(s2))
        if (slashAsk) {
            const slashOpt = (pendingCtx(slashAsk).options as { action: string }[] | undefined)
                ?.find((o) => o.action.startsWith('slash:'))?.action
            check('安国：出杀选项带上了所选杀与目标', pendingCtx(slashAsk).zhuzhi_anguo_slashCardId === 'ag-slash'
                && !!slashOpt,
                { id: pendingCtx(slashAsk).zhuzhi_anguo_slashCardId, options: pendingCtx(slashAsk).options })
            s2.pendingResponseQueue = [slashAsk]
            const slRes = slashOpt ? handleRespond(s2, HUMAN_PLAYER_ID, { action: slashOpt } as any) : undefined
            check('安国：出杀后进入闪避结算',
                s2.pendingResponseQueue[0]?.type === ResponseType.DODGE,
                { res: slRes as any, queue: queue(s2) })
            const dodgeIdx = s2.pendingResponseQueue[0]?.targetGeneralIndex ?? -1
            handleRespond(s2, s2.generals[dodgeIdx]?.playerId ?? AI_PLAYER_ID, {} as any)
            processAutoExecutePending(s2)
            check('安国：杀结算后继续补杀，摸到3张即停止后续项',
                zz2.hand.length === 3 && zz2.hand.some((c) => c.name === BasicCardName.ATTACK)
                && (zz2.armorPoints ?? 0) === 0,
                { hand: zz2.hand.map((c) => c.name), queue: queue(s2) })
        }
    }
}

console.log('[界孙休：宴诛的“诛”与技能修改]')
{
    const s = build(['sunxiu_jie', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 926)
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const sx = s.generals[3]
    const foe = s.generals[0]
    foe.hand = [card('yz-foe', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunxiu_yanzhu', targetIndices: [0] } as any)
    const ask = findPending(s, 'sunxiu_yanzhu')
    check('宴诛：令目标选择一项', !(res && 'error' in res) && !!ask, { res: res as any, queue: queue(s) })
    if (ask && !(res && 'error' in res)) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, AI_PLAYER_ID, { action: 'discard' } as any)
        const pick = findPending(s, 'sunxiu_yanzhu')
        if (pick) {
            s.pendingResponseQueue = [pick]
            handleRespond(s, AI_PLAYER_ID, { cardIds: ['yz-foe'] } as any)
        }
        check('宴诛：弃牌后获得“诛”', foe.yanzhuMarked === true, foe.yanzhuMarked)
        const hpBefore = foe.hp
        dealDamage(s, sx, foe, 1)
        check('诛：受到伤害时移去并令伤害+1',
            foe.yanzhuMarked !== true && foe.hp === hpBefore - 2,
            { hp: foe.hp, marked: foe.yanzhuMarked })
    }
    sx.skillsUsedThisTurn = []
    sx.yanzhuModified = true
    const res2 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunxiu_yanzhu', targetIndices: [1] } as any)
    check('宴诛（修改后）：直接令目标获得“诛”',
        !(res2 && 'error' in res2) && s.generals[1].yanzhuMarked === true,
        { res2, marked: s.generals[1].yanzhuMarked })
}

console.log('[鲁肃-竞：定州交牌后获得对方场上的所有牌]')
{
    // 文本：交给一名场上有牌的其他角色 X 张牌（X 为其场上的牌数），然后获得其场上的所有牌。
    // 旧实现只发交牌询问，交完之后没有结算——这条断言就是那个「后半段」。
    const s = build(['lusu_shen', 'huatuo', 'zhenji'], ['caocao', 'guojia', 'sunquan'], 929)
    s.turnSerial = 1
    const dz = s.generals[3]
    const foe = s.generals[0]
    dz.hand = [
        card('dz-a', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('dz-b', BasicCardName.ATTACK, CardSuit.CLUB, 6),
        card('dz-c', BasicCardName.PEACH, CardSuit.DIAMOND, 9),
    ]
    foe.equip.weapon = card('dz-w', EquipmentCardName.QINGGANG_SWORD, CardSuit.SPADE, 6, CardCategory.EQUIPMENT)
    foe.judgeZone = [card('dz-le', TrickCardName.OVERINDULGENCE, CardSuit.HEART, 3, CardCategory.TRICK, { trickType: 'delayed' })]
    const dzUsed = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'lusu_jing_dingzhou', targetIndices: [0] } as any)
    check('定州：交出「其场上牌数」张牌（装备 1 + 判定区 1 = 2 张）',
        !(dzUsed && 'error' in dzUsed) && !!findPending(s, 'lusu_jing_dingzhou'), { dzUsed, queue: queue(s) })
    const dzGive = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['dz-a', 'dz-b'] } as any)
    check('定州：交牌后获得对方场上的武器与判定区【乐不思蜀】',
        !(dzGive && 'error' in dzGive)
        && dz.hand.some((c) => c.id === 'dz-w') && dz.hand.some((c) => c.id === 'dz-le')
        && dz.hand.some((c) => c.id === 'dz-c')
        && !foe.equip.weapon && foe.judgeZone.length === 0
        && foe.hand.some((c) => c.id === 'dz-a') && foe.hand.some((c) => c.id === 'dz-b'),
        {
            dzHand: dz.hand.map((c) => c.id), foeHand: foe.hand.map((c) => c.id),
            weapon: foe.equip.weapon?.id, zone: foe.judgeZone.map((c) => c.id),
        })
}


{
    const s = build(['lusu_shen', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 928)
    s.turnSerial = 1
    const ls = s.generals[3]
    const ally = s.generals[4]
    ls.hand = [
        card('zm-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zm-b', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('zm-c', BasicCardName.PEACH, CardSuit.CLUB, 3),
    ]
    ally.hand = [card('zm-x', BasicCardName.DODGE, CardSuit.HEART, 5)]
    triggerZhimeng(s, ls)
    const ask = findPending(s, 'lusu_jing_zhimeng')
    check('智盟：回合结束后询问', !!ask, queue(s))
    if (ask) {
        s.pendingResponseQueue = [ask]
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const pick = findPending(s, 'lusu_jing_zhimeng')
        check('智盟：可选择手牌数不大于自己+1的其他角色', !!pick, queue(s))
        if (pick) {
            s.pendingResponseQueue = [pick]
            const sw = handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
            check('智盟：双方交换全部手牌',
                !(sw && 'error' in sw) && ls.hand.length === 1 && ls.hand[0].id === 'zm-x'
                && ally.hand.length === 3 && ally.hand.every((c) => c.id.startsWith('zm-')),
                { ls: ls.hand.map((c) => c.id), ally: ally.hand.map((c) => c.id) })
        }
    }
}

console.log('[鲁肃-竞：智盟AI优先与敌人换牌]')
{
    const s = build(['caocao', 'guojia', 'zhenji'], ['lusu_shen', 'huatuo', 'sunquan'], 930)
    s.turnSerial = 1
    const ls = s.generals[0]
    const foe = s.generals[3]
    const ally = s.generals[1]
    ls.hand = [
        card('zm-j1', BasicCardName.WINE, CardSuit.SPADE, 9),
        card('zm-j2', BasicCardName.WINE, CardSuit.CLUB, 9),
        card('zm-j3', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    foe.hand = [
        card('zm-f1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zm-f2', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('zm-f3', BasicCardName.DODGE, CardSuit.HEART, 6),
        card('zm-f4', BasicCardName.ATTACK, CardSuit.SPADE, 10),
    ]
    ally.hand = [card('zm-a1', BasicCardName.DODGE, CardSuit.HEART, 7)]
    triggerZhimeng(s, ls)
    for (let i = 0; i < 4 && s.pendingResponseQueue.length > 0; i++) aiRespond(s, AI_PLAYER_ID)
    check('智盟AI：把废牌换给手牌更值钱的敌人',
        ls.hand.length === 4 && ls.hand.every((c: any) => c.id.startsWith('zm-f'))
        && foe.hand.length === 3 && foe.hand.every((c: any) => c.id.startsWith('zm-j')),
        { ls: ls.hand.map((c: any) => c.id), foe: foe.hand.map((c: any) => c.id), queue: queue(s) })
}
{
    const s = build(['caocao', 'guojia', 'zhenji'], ['lusu_shen', 'huatuo', 'sunquan'], 931)
    s.turnSerial = 1
    const ls = s.generals[0]
    const foe = s.generals[3]
    ls.hand = [
        card('zm-k1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('zm-k2', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('zm-k3', BasicCardName.DODGE, CardSuit.HEART, 6),
    ]
    foe.hand = [card('zm-n1', BasicCardName.DODGE, CardSuit.DIAMOND, 9)]
    s.generals[1].hand = [card('zm-n2', BasicCardName.DODGE, CardSuit.CLUB, 9)]
    triggerZhimeng(s, ls)
    for (let i = 0; i < 4 && s.pendingResponseQueue.length > 0; i++) aiRespond(s, AI_PLAYER_ID)
    check('智盟AI：换亏时放弃',
        ls.hand.length === 3 && ls.hand.every((c: any) => c.id.startsWith('zm-k'))
        && foe.hand.length === 1 && foe.hand[0].id === 'zm-n1',
        { ls: ls.hand.map((c: any) => c.id), foe: foe.hand.map((c: any) => c.id), queue: queue(s) })
}

console.log('[界曹叡：明鉴后首次造成伤害可发动恢拓]')
{
    const s = build(['caorui', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 929)
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    const cr = s.generals[3]
    const ally = s.generals[4]
    const foe = s.generals[0]
    cr.hand = [card('mj-a', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.deck = Array.from({ length: 8 }, (_, i) => card('mjd' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'caorui_mingjian', targetIndices: [4] } as any)
    check('明鉴：给出全部手牌并记录恢拓来源',
        !(res && 'error' in res) && ally.mingjianBonus === true && ally.mingjianHuituoOwner === 3,
        { res: res as any, bonus: ally.mingjianBonus, owner: ally.mingjianHuituoOwner })
    s.pendingResponseQueue = []
    dealDamage(s, ally, foe, 1)
    check('明鉴：不在其回合内造成伤害不触发恢拓',
        !findPending(s, 'caorui_huituo') && ally.mingjianHuituoOwner === 3, queue(s))
    s.activeGeneralIndex = 4
    dealDamage(s, ally, foe, 1)
    const ht = findPending(s, 'caorui_huituo')
    check('明鉴：其回合首次造成伤害后由界曹叡发动恢拓',
        !!ht && ht.targetGeneralIndex === 3 && pendingCtx(ht).caorui_huituo_amount === 1, queue(s))
    check('明鉴：恢拓只询问一次', ally.mingjianHuituoOwner === undefined, ally.mingjianHuituoOwner)
    if (ht) {
        const sentinel = {
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: 0,
            context: { skillId: 'test_sentinel', skillName: '队列哨兵' },
        } as any
        s.pendingResponseQueue = [ht, sentinel]
        const conf = handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const pick = findPending(s, 'caorui_huituo')
        check('明鉴：恢拓确认后选择判定角色',
            !(conf && 'error' in conf) && !!pick && pick.type === ResponseType.SKILL_CHOOSE_TARGET,
            queue(s))
        check('明鉴：恢拓确认不误删队列后续待响应',
            s.pendingResponseQueue.includes(sentinel), queue(s))
    }
}

console.log('[乱斗池：界小乔 / 界法正 / 羊祜]')
{
    check('乱斗池：小乔与法正已替换为界版',
        BRAWL_POOL_IDS.includes('xiaoqiao_jie') && BRAWL_POOL_IDS.includes('fazheng_jie')
        && !BRAWL_POOL_IDS.includes('xiaoqiao'))
    check('羊祜体力上限为4', getGeneralById('yanghu')?.maxHp === 4, getGeneralById('yanghu')?.maxHp)
}

{
    // 红颜：②「装备区♥牌令手牌上限=体力上限」已删除，装备区花色不再影响手牌上限
    const s = build(['xiaoqiao_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 970)
    const xq = s.generals[3]
    xq.hp = 1
    xq.equip.weapon = card('hy-heart', BasicCardName.ATTACK, CardSuit.HEART, 7,
        CardCategory.EQUIPMENT, { attackRange: 2 })
    check('红颜：♥装备不再把上限提到体力上限', getHandLimit(xq) === 1,
        `${getHandLimit(xq)}/${xq.maxHp}`)
    xq.equip.weapon = card('hy-spade', BasicCardName.ATTACK, CardSuit.SPADE, 8,
        CardCategory.EQUIPMENT, { attackRange: 2 })
    check('红颜：♠装备同样不提上限（♠只视为♥，不参与上限）', getHandLimit(xq) === 1, getHandLimit(xq))
}

{
    // 界小乔天香：可弃装备区的♥牌转移伤害
    const s = build(['xiaoqiao_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 971)
    const xq = s.generals[3]
    const atk = s.generals[0]
    xq.hand = []
    xq.equip.weapon = card('tx-heart', BasicCardName.ATTACK, CardSuit.HEART, 6,
        CardCategory.EQUIPMENT, { attackRange: 2 })
    s.pendingResponseQueue = []
    dealDamage(s, atk, xq, 1)
    check('天香（界）：装备区♥牌可触发', !!findPending(s, 'xiaoqiao_jie_tianxiang'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const pick = findPending(s, 'xiaoqiao_jie_tianxiang')
    check('天香（界）：确认后选择弃置的♥牌',
        pick?.type === ResponseType.SKILL_PICK_CARD && pendingCtx(pick).allowEquip === true, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['tx-heart'] } as any)
    const choose = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_TIANXIANG_CHOOSE)
    check('天香（界）：弃牌后选择转移目标', !!choose, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    const opt = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_TIANXIANG_OPTION)
    check('天香（界）：选目标后选择后续效果', !!opt, queue(s))
    const victimHp = s.generals[4].hp
    if (opt) handleRespond(s, HUMAN_PLAYER_ID, { action: 'lose' } as any)
    check('天香（界）：目标失去1点体力并获得弃置牌',
        s.generals[4].hp === victimHp - 1 && s.generals[4].hand.some(c => c.id === 'tx-heart'),
        `${s.generals[4].hp}/${s.generals[4].hand.map(c => c.id)}`)
    check('天香（界）：小乔未受到伤害', xq.hp === xq.maxHp, xq.hp)
}

console.log('[界小乔：红颜②开局选择获得其他男性角色的含花色技能]')
{
    const s = build(['xiaoqiao_jie', 'sunquan', 'huatuo'], ['guanyu', 'ganning', 'zhenji'], 972)
    s.pendingResponseQueue = []
    const xq = s.generals.find((g) => g.generalId === 'xiaoqiao_jie')!
    triggerHongyanChoose(s)
    const ask = findPending(s, 'xiaoqiao_jie_hongyan')
    check('红颜：开局询问获得技能', !!ask, queue(s))
    const opts = ((pendingCtx(ask).options ?? []) as { action: string; desc?: string }[])
    const maleSkillIds = new Set<string>()
    const femaleSkillIds = new Set<string>()
    for (const g of s.generals) {
        if (g === xq) continue
        const def = getGeneralById(g.generalId)
        if (!def) continue
        const bag = def.gender === 'male' ? maleSkillIds : femaleSkillIds
        for (const sk of def.skills) bag.add(sk.id)
    }
    check('红颜：候选全部来自其他男性角色的技能',
        opts.length > 0 && opts.every((o) => maleSkillIds.has(o.action.slice(5))),
        { opts: opts.map((o) => o.action), male: [...maleSkillIds] })
    check('红颜：女性角色的技能不在候选里',
        opts.every((o) => !femaleSkillIds.has(o.action.slice(5))), [...femaleSkillIds])
    check('红颜：候选技能描述都涉及颜色或花色',
        opts.every((o) => /[♥♦♣♠]|红桃|方块|梅花|黑桃|红色|黑色|颜色|花色/.test(o.desc ?? '')),
        opts.map((o) => `${o.action}: ${o.desc}`))
    if (ask) {
        const picked = opts[0].action.slice(5)
        handleRespond(s, HUMAN_PLAYER_ID, { action: opts[0].action } as any)
        check('红颜：选定后获得该技能', generalHasSkill(xq, picked), xq.acquiredSkills)
        check('红颜：开局询问已结算', xq.hongyanSkillPicked === true, xq.hongyanSkillPicked)
        check('红颜：不再重复询问', !findPending(s, 'xiaoqiao_jie_hongyan'), queue(s))
    }
}

{
    // 界法正眩惑：交两张手牌 → 令其视为使用【杀】或交出所有手牌
    const s = build(['fazheng_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 973)
    const fz = s.generals[3]
    s.turnSerial = 5
    fz.hand = [
        card('xh1', BasicCardName.DODGE, CardSuit.CLUB, 4),
        card('xh2', BasicCardName.ATTACK, CardSuit.SPADE, 9),
    ]
    s.deck = [card('xh-d1', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('xh-d2', BasicCardName.PEACH, CardSuit.HEART, 6)]
    s.pendingResponseQueue = []
    finishJudgePhaseAndContinue(s, fz, false, false)
    const ask = findPending(s, 'fazheng_jie_xuanhuo')
    check('眩惑（界）：摸牌阶段结束时询问', !!ask, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const give = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_CHOOSE_TARGET
        && pendingCtx(p).skillId === 'fazheng_jie_xuanhuo')
    check('眩惑（界）：选择交牌对象', !!give && pendingCtx(give).fazheng_jie_xuanhuo_stage === 'give', queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 5 } as any)
    const givePick = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_PICK_CARD
        && pendingCtx(p).skillId === 'fazheng_jie_xuanhuo')
    check('眩惑（界）：选择两张手牌交给对方', !!givePick, queue(s))
    const allyHandBefore = s.generals[5].hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['xh1', 'xh2'] } as any)
    check('眩惑（界）：两张手牌交给受牌者',
        s.generals[5].hand.length === allyHandBefore + 2, s.generals[5].hand.map(c => c.id))
    const targetAsk = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_CHOOSE_TARGET
        && pendingCtx(p).skillId === 'fazheng_jie_xuanhuo')
    check('眩惑（界）：再选另一名其他角色', !!targetAsk && pendingCtx(targetAsk).fazheng_jie_xuanhuo_stage === 'target',
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 4 } as any)
    const choice = findPending(s, 'fazheng_jie_xuanhuo_choice')
    const choiceActions = ((pendingCtx(choice).options ?? []) as { action: string }[]).map(o => o.action)
    check('眩惑（界）：受牌者获得视为使用【杀】/交出所有手牌的选项',
        !!choice && choiceActions.includes('attack') && choiceActions.includes('giveAll'), choiceActions)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'giveAll' } as any)
    check('眩惑（界）：交出所有手牌后法正获得这些牌',
        s.generals[5].hand.length === 0 && fz.hand.length >= 2, fz.hand.map(c => c.id))
}

{
    // 恩怨②（界法正）：交来的手牌不为♥时法正摸一张
    const s = build(['fazheng_jie', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 974)
    const fz = s.generals[3]
    const atk = s.generals[0]
    fz.hand = []
    atk.hand = [card('ey-club', BasicCardName.DODGE, CardSuit.CLUB, 6)]
    s.deck = [card('ey-draw', BasicCardName.PEACH, CardSuit.HEART, 7)]
    s.pendingResponseQueue = []
    dealDamage(s, atk, fz, 1)
    const ask = findPending(s, 'fazheng_enyuan')
    check('恩怨②（界）：受伤后询问来源', !!ask && ask.targetGeneralIndex === 0, queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'give' } as any)
    const giveAsk = s.pendingResponseQueue.find(p => p.type === ResponseType.SKILL_GIVE_CARDS)
    check('恩怨②（界）：来源选择交一张手牌', !!giveAsk, queue(s))
    const fzHandBefore = fz.hand.length
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['ey-club'] } as any)
    check('恩怨②（界）：非♥牌交给法正后法正摸一张',
        fz.hand.length === fzHandBefore + 2, fz.hand.map(c => c.id))
}

console.log('[新增武将]')
{
    const newIds = [
        'wangyun_zu', 'sunjian_shan', 'zhujun', 'zhujun_shan', 'caoshuang',
        'zhurong_mou', 'wangguan', 'wangai', 'qinlang_sp', 'wolong_jie', 'sundeng_jie',
    ]
    check('新增武将均有定义且在乱斗池',
        newIds.every((id) => !!getGeneralById(id) && BRAWL_POOL_IDS.includes(id)),
        newIds.filter((id) => !getGeneralById(id) || !BRAWL_POOL_IDS.includes(id)))
    check('卧龙诸葛 / 孙登已由界版接替',
        BRAWL_POOL_IDS.includes('wolong_jie') && !BRAWL_POOL_IDS.includes('wolong')
        && BRAWL_POOL_IDS.includes('sundeng_jie') && !BRAWL_POOL_IDS.includes('sundeng'))
    check('乱斗池用文聘-竞并获得【守御】',
        BRAWL_POOL_IDS.includes('wenpin_jing')
        && !BRAWL_POOL_IDS.includes('wenpin')
        && getSkillDefById('wenpin_yushou')?.name === '守御')
    check('界孙登为 4 体力', getGeneralById('sundeng_jie')!.maxHp === 4)
    const handlers = [
        'wangyun_zu_jiexuan', 'wangyun_zu_mingjie', 'sunjian_shan_pingtao',
        'zhurong_mou_renche', 'wangguan_miaoyan',
    ]
    check('新主动技均已注册结算入口',
        handlers.every((id) => getSkillHandler(id) !== undefined),
        handlers.filter((id) => !getSkillHandler(id)))
}

{
    // 摧破（朱儁）：本回合第 X 张牌（X 为牌名字数），伤害牌加 X、否则摸 X 张
    const s = build(['zhujun', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1210)
    const zj = s.generals[3]
    zj.hand = []
    s.deck = Array.from({ length: 5 }, (_, i) => card('zj-d' + i, BasicCardName.PEACH, CardSuit.CLUB, (i % 9) + 1))
    zj.cardsUsedThisTurn = 0
    const zjSha = card('zj-sha', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    maybeZhujunCuipo(s, zj, zjSha)
    check('摧破：本回合第 1 张【杀】标记伤害+1',
        zj.cuipoBonus?.cardId === zjSha.id && zj.cuipoBonus?.amount === 1, zj.cuipoBonus)
    zj.cardsUsedThisTurn = 0
    maybeZhujunCuipo(s, zj, card('zj-peach', BasicCardName.PEACH, CardSuit.HEART, 3))
    check('摧破：非伤害牌改为摸 X 张（【桃】1 字摸 1）', zj.hand.length === 1, zj.hand.length)
    zj.cardsUsedThisTurn = 1
    const zjDuel = card('zj-duel', TrickCardName.DUEL, CardSuit.CLUB, 6, CardCategory.TRICK, { trickType: 'instant' })
    maybeZhujunCuipo(s, zj, zjDuel)
    check('摧破：第 X 张牌按牌名字数加伤（【决斗】两字 +2）',
        zj.cuipoBonus?.cardId === zjDuel.id && zj.cuipoBonus?.amount === 2, zj.cuipoBonus)
}

{
    // 平讨（闪孙坚）：目标交给其一张牌后，本回合下一张【杀】可多指定一个目标
    const s = build(['sunjian_shan', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1211)
    const pt = s.generals[3]
    const victim = s.generals[0]
    victim.hand = [card('pt-v1', BasicCardName.PEACH, CardSuit.HEART, 4)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunjian_shan_pingtao', targetIndices: [0] } as any)
    check('平讨：目标收到二选一询问', !!findPending(s, 'sunjian_shan_pingtao_choice'), queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'give' } as any)
    const ptGive = findPending(s, 'sunjian_shan_pingtao_give')
    check('平讨：目标选交牌后由目标自己挑要交的牌（人工选牌窗口，不自动代选）',
        !!ptGive && pt.pingtaoExtraTargets === undefined,
        `ask=${!!ptGive} extra=${pt.pingtaoExtraTargets}`)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['pt-v1'] } as any)
    check('平讨：目标交牌后下一张【杀】可多指定一个目标',
        pt.pingtaoExtraTargets === 1 && pt.pingtaoTurn === s.turnSerial && pt.hand.length === 1,
        `${pt.pingtaoExtraTargets}/${pt.hand.length} turn=${pt.pingtaoTurn}/${s.turnSerial}`)
}

{
    // 绝烈（闪孙坚）：弃至多五张，目标弃等量；牌型较大（同花顺 > 高牌）→ 此【杀】伤害+1
    const s = build(['sunjian_shan', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1212)
    const p = s.generals[3]
    p.hp = 1
    p.hand = [
        card('jl-1', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('jl-2', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('jl-3', BasicCardName.PEACH, CardSuit.HEART, 7),
        card('jl-4', BasicCardName.PEACH, CardSuit.HEART, 8),
        card('jl-5', BasicCardName.PEACH, CardSuit.HEART, 9),
    ]
    const target = s.generals[0]
    target.hand = [
        card('jl-t1', BasicCardName.DODGE, CardSuit.SPADE, 1),
        card('jl-t2', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('jl-t3', BasicCardName.DODGE, CardSuit.SPADE, 7),
        card('jl-t4', BasicCardName.DODGE, CardSuit.CLUB, 9),
        card('jl-t5', BasicCardName.DODGE, CardSuit.SPADE, 12),
    ]
    const jlSha = card('jl-sha', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    maybeSunjianShanJuelie(s, p, jlSha, [target])
    check('绝烈：使用【杀】指定目标后询问是否弃牌', !!findPending(s, 'sunjian_shan_juelie'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const jlPick = s.pendingResponseQueue.find((q) =>
        q.type === ResponseType.SKILL_PICK_CARD
        && pendingCtx(q).skillId === 'sunjian_shan_juelie_pick')
    check('绝烈：确认后进入选牌', !!jlPick, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['jl-1', 'jl-2', 'jl-3', 'jl-4', 'jl-5'] } as any)
    const tPick = findPending(s, 'sunjian_shan_juelie_target_pick')
    check('绝烈：目标需弃置等量牌', !!tPick, queue(s))
    if (tPick) {
        handleRespond(s, AI_PLAYER_ID, { cardIds: ['jl-t1', 'jl-t2', 'jl-t3', 'jl-t4', 'jl-t5'] } as any)
    }
    check('绝烈：你的牌型较大则此【杀】伤害+1', (p.juelieBonusTargets ?? []).includes(0), String(p.juelieBonusTargets))
    check('绝烈：目标共弃置等量牌', target.hand.length === 0, target.hand.length)
}

{
    // 绝烈（闪孙坚）可直接发起：确认时一并带上要弃的牌，就不再弹第二次选牌
    const s = build(['sunjian_shan', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1213)
    const p = s.generals[3]
    p.hp = 1
    p.hand = [card('jl2-1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const target = s.generals[0]
    target.hand = [card('jl2-t1', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    const jl2Sha = card('jl2-sha', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    maybeSunjianShanJuelie(s, p, jl2Sha, [target])
    const cardIds = (toClientView(s, HUMAN_PLAYER_ID) as any).pendingResponse?.context ?? {}
    check('绝烈：激活询问给出选牌入口',
        cardIds.cardSelectOnActivate === true && cardIds.maxCards === 1, cardIds)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['jl2-1'] } as any)
    check('绝烈：确认时带牌即直接结算，不再进入选牌',
        !findPending(s, 'sunjian_shan_juelie_pick'), queue(s))
    check('绝烈：牌型相同（均为高牌）则不加伤、改摸一张',
        (p.juelieBonusTargets ?? []).length === 0 && p.juelieBonusCardId === undefined,
        `${p.juelieBonusTargets} | ${p.juelieBonusCardId}`)
}

{
    // 绝烈（闪孙坚）：目标没有牌可弃（未弃置任何牌）→ 无牌型，闪孙坚的牌型视为较大
    const s = build(['sunjian_shan', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1214)
    const p = s.generals[3]
    p.hp = 1
    p.hand = [card('jl3-1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    const target = s.generals[0]
    target.hand = []
    target.equip = {} as any
    target.judgeZone = []
    maybeSunjianShanJuelie(s, p, card('jl3-sha', BasicCardName.ATTACK, CardSuit.SPADE, 8), [target])
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['jl3-1'] } as any)
    const jl3Log = s.log.map((l: any) => String(l.text ?? '')).join('\n')
    check('绝烈：目标无牌未弃置 → 无牌型，闪孙坚牌型较大（此【杀】伤害+1、不摸牌）',
        (p.juelieBonusTargets ?? []).includes(0) && !jl3Log.includes('牌型相同') && jl3Log.includes('未弃置牌'),
        jl3Log)
    check('绝烈：目标无牌时不进入目标选牌询问', !findPending(s, 'sunjian_shan_juelie_target_pick'), queue(s))
}

{
    // 绝烈（闪孙坚）：询问顺序——「使用【杀】指定目标后」的询问必须排在目标的【闪】询问之前。
    // 旧实现把询问放在 handleBasicCard 之前，被【杀】自身的 DODGE unshift 挤到后面，
    // 表现为“先结算【杀】再问【绝烈】”（自对弈种子 2783780442 报出的问题）。
    const s = build(['sunjian_shan', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1231)
    const p = s.generals[3]
    const victim = s.generals[4]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.attackUsedThisTurn = 0
    s.pendingResponseQueue = []
    p.hp = 2
    // 手里要留一张牌：绝烈的 X = min(体力值, 手牌+装备) 在【杀】离开手牌后计算，
    // 只剩这一张【杀】时 X=0 不会询问，就测不到顺序
    p.hand = [card('jl-ord-sha', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('jl-ord-spare', BasicCardName.PEACH, CardSuit.HEART, 5)]
    victim.hand = [card('jl-ord-dodge', BasicCardName.DODGE, CardSuit.DIAMOND, 9)]
    const jlRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jl-ord-sha', targetIndices: [4] } as any) as
        { error?: string } | undefined
    check('绝烈：用【杀】本身不报错', !jlRes?.error, jlRes)
    const jlHead = s.pendingResponseQueue[0]
    check('绝烈：使用【杀】后队首就是【绝烈】询问',
        jlHead?.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && pendingCtx(jlHead).skillId === 'sunjian_shan_juelie', queue(s))
    const jlDodgeIdx = s.pendingResponseQueue.findIndex((q) => q.type === ResponseType.DODGE)
    check('绝烈：询问排在【闪】询问之前（先问绝烈再结算杀）', jlDodgeIdx > 0, queue(s))
}

{
    // 擅专②（曹爽）：本回合未造成过伤害，结束阶段先询问，确认后摸一张
    const s = build(['caoshuang', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1213)
    const cs = s.generals[3]
    cs.hand = []
    cs.damageDealtThisTurn = 0
    s.deck = Array.from({ length: 5 }, (_, i) => card('cs-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    maybeCaoshuangShanzhuanEnd(s, cs)
    check('擅专②：结束阶段先询问是否发动',
        !!findPending(s, 'caoshuang_shanzhuan_end') && cs.hand.length === 0, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('擅专②：确认后摸一张', cs.hand.length === 1, cs.hand.length)
}

{
    // 擅专①（曹爽）：造成伤害后先询问，确认才把目标一张牌置于其判定区
    const s = build(['caoshuang', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1214)
    const cs = s.generals[3]
    const tgt = s.generals[0]
    s.pendingResponseQueue = []
    tgt.judgeZone = []
    tgt.equip = {}
    tgt.hand = [card('sz-1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    dealDamage(s, cs, tgt, 1)
    check('擅专①：造成伤害后先询问是否发动', !!findPending(s, 'caoshuang_shanzhuan'), queue(s))
    check('擅专①：未确认前不动目标的牌', tgt.hand.length === 1 && tgt.judgeZone.length === 0, tgt.hand.length)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('擅专①：确认后弹出区域选牌窗（由发动者选牌，不随机代选）',
        !!findPending(s, 'caoshuang_shanzhuan_pick'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: '__random_hand__' } as any)
    check('擅专①：确认后目标一张牌进入判定区',
        tgt.hand.length === 0 && tgt.judgeZone.length === 1, `${tgt.hand.length}/${tgt.judgeZone.length}`)
    check('擅专①：置入判定区的牌不同时留在弃牌堆（移动不是弃置）',
        tgt.judgeZone[0]?.id === 'sz-1' && !s.discard.some((c: any) => c.id === 'sz-1'),
        `judge=${tgt.judgeZone.map((c: any) => c.id)} discard=${s.discard.map((c: any) => c.id)}`)
}

{
    // 擅专①：发动者可明确挑选目标的装备牌（装备是明牌，逐张可选；不再由引擎随机挑）
    const s = build(['caoshuang', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1216)
    const cs = s.generals[3]
    const tgt = s.generals[0]
    s.pendingResponseQueue = []
    tgt.judgeZone = []
    tgt.hand = [card('sz2-hand', BasicCardName.DODGE, CardSuit.HEART, 2)]
    tgt.equip = {
        weapon: card('sz2-weapon', 'zhuge_crossbow', CardSuit.CLUB, 1, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 1 }),
    } as any
    dealDamage(s, cs, tgt, 1)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('擅专①：区域选牌窗给出（可指定装备）', !!findPending(s, 'caoshuang_shanzhuan_pick'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'sz2-weapon' } as any)
    check('擅专①：明确选中装备后移走的是该装备且手牌保留',
        !tgt.equip?.weapon && tgt.hand.length === 1 && tgt.judgeZone.length === 1
        && tgt.judgeZone[0]?.id === 'sz2-weapon',
        { weapon: tgt.equip?.weapon?.id, hand: tgt.hand.map((c: any) => c.id), judge: tgt.judgeZone.map((c: any) => c.id) })
}

{
    // 领戍②（谋淳于琼）：首次造成伤害后先询问，确认才获得本回合进弃牌堆的牌
    const s = build(['chunyuqiong_mou', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1215)
    const cyq = s.generals[3]
    const tgt = s.generals[0]
    s.pendingResponseQueue = []
    s.turnSerial = 9
    cyq.hand = []
    cyq.lingshuTurn = undefined
    const gain = card('ls-gain', BasicCardName.PEACH, CardSuit.HEART, 3)
    gain.discardTurn = 9
    s.discard = [gain]
    markCentralCard(s, gain)
    dealDamage(s, cyq, tgt, 1)
    check('领戍②：首次伤害后先询问是否发动', !!findPending(s, 'chunyuqiong_mou_lingshu'), queue(s))
    check('领戍②：未确认前不拿牌', cyq.hand.length === 0, cyq.hand.length)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('领戍②：确认后获得本回合进弃牌堆的牌',
        cyq.hand.length === 1 && cyq.hand[0].id === 'ls-gain', cyq.hand.map((c: any) => c.id))
}

{
    // 托孤（曹爽）：其他角色死亡时先询问，确认后获得所选技能
    const s = build(['caoshuang', 'sunquan', 'huatuo'], ['liubei', 'huatuo', 'zhenji'], 1706)
    s.pendingResponseQueue = []
    const cs = s.generals[3]
    const dead = s.generals[5]
    const deadSkills = (getGeneralById(dead.generalId)?.skills ?? []).map(sk => sk.id)
    handleDeath(s, null, dead)
    const ask = findPending(s, 'caoshuang_tuogu')
    check('托孤：死亡结算先询问是否发动', !!ask, queue(s))
    check('托孤：未确认前不获得技能', !cs.acquiredSkills?.includes(deadSkills[0]), cs.acquiredSkills)
    const opt = (pendingCtx(ask!).options as { action: string }[])[0]
    handleRespond(s, HUMAN_PLAYER_ID, { action: opt.action } as any)
    check('托孤：确认后获得所选技能',
        cs.acquiredSkills?.includes(opt.action) && cs.tuoguSkillId === opt.action, cs.acquiredSkills)
}

{
    // 界卧龙诸葛【藏拙】：游戏开始时记录牌名（斗地主固定阵容）
    const st = createLandlordMatch('landlord', 4242, false)
    const defs = ['wolong_jie', 'sunjian_shan', 'zhujun'].map((id) => getGeneralById(id)!)
    st.landlordPick!.pools = defs.map((def) => [def])
    st.landlordPick!.picked = defs.map((def) => def.id)
    setupLandlordPlay(st)
    check('藏拙：游戏开始时询问记录牌名',
        !!st.pendingResponseQueue.find((q) => pendingCtx(q).skillId === 'wolong_jie_cangzhuo'),
        queue(st))
    const wl = st.generals.find((g) => g.generalId === 'wolong_jie')!
    handleRespond(st, wl.playerId, { action: 'attack' } as any)
    check('藏拙：记录至多己方阵营人数个牌名',
        (wl.cangzhuoNames ?? []).length === 1 && wl.cangzhuoNames![0] === 'attack',
        wl.cangzhuoNames)
    // 放弃开局询问，确认新武将的开局询问可以正常清理
    for (let i = 0; i < 60 && st.pendingResponseQueue.length > 0; i++) {
        const head = st.pendingResponseQueue[0]
        const responder = st.generals[head.targetGeneralIndex]
        const res = handleRespond(st, responder.playerId, { action: 'decline' } as any)
        if (res && 'error' in res) break
    }
    check('新武将开局：询问队列可以逐条放弃', st.pendingResponseQueue.length === 0,
        queue(st))
}

{
    // 匡弼（界孙登）：出牌阶段开始时询问 → 选目标 → 目标选牌置上 → 阶段结束归还
    const s = build(['sundeng_jie', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1214)
    const sd = s.generals[3]
    const giver = s.generals[0]
    giver.hand = [
        card('kb-1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('kb-2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    maybeKuangbiStart(s, sd)
    check('匡弼：出牌阶段开始时询问是否发动', !!findPending(s, 'sundeng_jie_kuangbi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'use' } as any)
    const kbTarget = s.pendingResponseQueue.find((q) =>
        q.type === ResponseType.SKILL_CHOOSE_TARGET && pendingCtx(q).skillId === 'sundeng_jie_kuangbi_target')
    check('匡弼：进入选目标', !!kbTarget, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const kbPick = s.pendingResponseQueue.find((q) =>
        q.type === ResponseType.SKILL_PICK_CARD && pendingCtx(q).skillId === 'sundeng_jie_kuangbi_pick')
    check('匡弼：由目标选择置牌', !!kbPick, queue(s))
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['kb-1', 'kb-2'] } as any)
    check('匡弼：牌进入武将牌上',
        (sd.generalPile ?? []).length === 2 && (sd.kuangbiJieCardIds ?? []).length === 2,
        sd.generalPile?.map((c) => c.id))
    maybeKuangbiEnd(s, sd)
    check('匡弼：阶段结束归还原角色',
        (sd.generalPile ?? []).length === 0 && giver.hand.length === 2,
        `${(sd.generalPile ?? []).length}/${giver.hand.length}`)
}

{
    // 牙镰（谋祝融）：阶段结束时，若此阶段失去过【杀】（不因使用）先人工确认，确认后再由玩家选任意名目标
    const s = build(['zhurong_mou', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1215)
    s.turnSerial = 1215
    const zrm = s.generals[3]
    const lost = card('yl-1', BasicCardName.ATTACK, CardSuit.SPADE, 8)
    lost.discardTurn = s.turnSerial
    lost.usedTurnSerial = undefined
    s.discard.push(lost)
    markCentralCard(s, lost)
    s.generals[0].hand = [card('yl-t1', BasicCardName.PEACH, CardSuit.HEART, 3)]
    for (let i = 1; i < s.generals.length; i++) {
        if (s.generals[i] !== zrm) {
            s.generals[i].hand = [
                card(`yl-h${i}a`, BasicCardName.DODGE, CardSuit.DIAMOND, 4),
                card(`yl-h${i}b`, BasicCardName.DODGE, CardSuit.CLUB, 5),
            ]
        }
    }
    maybeZhurongMouYalian(s, zrm, 'action')
    const yaConfirm = findPending(s, 'zhurong_mou_yalian')
    check('牙镰：失去过【杀】的阶段结束先挂确认询问', !!yaConfirm, queue(s))
    check('牙镰：未确认前不自动视为使用火【杀】',
        !s.pendingResponseQueue.some((q) => q.type === ResponseType.DODGE), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    const yaTarget = findPending(s, 'zhurong_mou_yalian_target')
    check('牙镰：确认后进入人工选目标窗口',
        !!yaTarget && Array.isArray((yaTarget.context as any)?.candidateIndices)
        && (yaTarget.context as any).candidateIndices.join(',') === '0', queue(s))
    check('牙镰：选目标前仍不自动使用火【杀】',
        !s.pendingResponseQueue.some((q) => q.type === ResponseType.DODGE), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [0] } as any)
    check('牙镰：玩家选定目标后才视为对其使用火【杀】',
        s.pendingResponseQueue.some((q) => q.type === ResponseType.DODGE), queue(s))
    // 本阶段已结算过：同一阶段键不再重复触发
    const queuedBefore = s.pendingResponseQueue.length
    maybeZhurongMouYalian(s, zrm, 'action')
    check('牙镰：同一阶段只结算一次', s.pendingResponseQueue.length === queuedBefore)
    // 取消分支：确认后选择不发动，不自动结算
    const s2 = build(['zhurong_mou', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1216)
    s2.turnSerial = 1216
    const zrm2 = s2.generals[3]
    const lost2 = card('yl-2', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    lost2.discardTurn = s2.turnSerial
    lost2.usedTurnSerial = undefined
    s2.discard.push(lost2)
    markCentralCard(s2, lost2)
    s2.generals[0].hand = [card('yl-t2', BasicCardName.PEACH, CardSuit.HEART, 3)]
    maybeZhurongMouYalian(s2, zrm2, 'action')
    handleRespond(s2, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('牙镰：点「不发动」不进入选目标、不使用火【杀】',
        !findPending(s2, 'zhurong_mou_yalian_target')
        && !s2.pendingResponseQueue.some((q) => q.type === ResponseType.DODGE), queue(s2))
}

console.log('[技能实现：契心 / 智对 / 探乱]')
{
    // 契心②：一次性摸两张后，由玩家挑一张基本牌真正使用（不再自动视为杀）
    const s = build(['liujinliupei', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1310)
    s.turnSerial = 1310
    const lj = s.generals[3]
    lj.hand = [
        card('qx-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('qx-dodge', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    maybeLiujinQixinOnDraw(s, lj, 2)
    const ask = findPending(s, 'liujinliupei_qixin_use')
    check('契心②：一次性摸两张后询问是否使用一张基本牌', !!ask, queue(s))
    check('契心②：候选是可用基本牌（排除【闪】）',
        pendingCtx(ask).candidateCardIds?.length === 1
        && pendingCtx(ask).candidateCardIds?.[0] === 'qx-slash',
        pendingCtx(ask)?.candidateCardIds)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('契心②：确认后进入选牌', !!findPending(s, 'liujinliupei_qixin_pick'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['qx-slash'] } as any)
    const tgt = findPending(s, 'liujinliupei_qixin_target')
    check('契心②：选【杀】后进入选目标', !!tgt, queue(s))
    const targetIdx = (pendingCtx(tgt).candidateIndices as number[])[0]
    const hpBefore = s.generals[targetIdx].hp
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: targetIdx } as any)
    check('契心②：【杀】真正离开手牌',
        !lj.hand.some(c => c.id === 'qx-slash'), lj.hand.map(c => c.id))
    check('契心②：契心自己用的牌不再触发契心①', !findPending(s, 'liujinliupei_qixin'), queue(s))
    handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
    check('契心②：目标未出闪受到伤害', s.generals[targetIdx].hp === hpBefore - 1,
        `${s.generals[targetIdx].hp}/${s.generals[targetIdx].maxHp}`)
}

{
    // 纠思（刘衿刘佩）：视为使用的【杀】占配额。额度用完时不能先把翻面烧掉（seed 6111）
    const s = build(['liujinliupei', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1312)
    s.turnSerial = 1312
    const lj = s.generals[3]
    lj.flipped = false
    lj.jiusiTurn = undefined
    lj.hand = [card('js-own', BasicCardName.PEACH, CardSuit.HEART, 4)]
    s.attackUsedThisTurn = 1
    const jsResult = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'liujinliupei_jiusi', targetIndices: [0] } as any)
    check('纠思：配额用完时拒绝发动', !!jsResult && 'error' in jsResult,
        `${JSON.stringify(jsResult)} ${queue(s)}`)
    check('纠思：被拒后不翻面（翻面是发动代价，不能白付）', lj.flipped === false, String(lj.flipped))
    check('纠思：被拒后不记本回合已发动', lj.jiusiTurn !== 1312, String(lj.jiusiTurn))
}

{
    // 智对：“上一张被使用的牌”是全场的，别人刚用的牌也算
    const s = build(['zhongyu', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1311)
    s.turnSerial = 1311
    const zy = s.generals[3]
    const other = s.generals[0]
    s.deck = [
        card('zd-a', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('zd-b', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('zd-c', BasicCardName.DODGE, CardSuit.CLUB, 5),
        card('zd-d', BasicCardName.DODGE, CardSuit.SPADE, 6),
    ]
    // 别的角色先用一张 2 字基本牌，再轮到自己用同字同类别的牌
    maybeZhongyuZhidui(s, other, card('zd-o1', BasicCardName.ATTACK, CardSuit.SPADE, 8))
    const before = zy.hand.length
    maybeZhongyuZhidui(s, zy, card('zd-o2', BasicCardName.ATTACK, CardSuit.HEART, 9))
    const zdPending = findPending(s, 'zhongyu_zhidui')
    const zdOpts = ((zdPending?.context as any)?.options ?? []).map((o: any) => o.action)
    check('智对：同字同类别先弹出“摸两张/不计入次数”二选一窗口，不自动摸牌',
        !!zdPending && zy.hand.length === before
        && zdOpts.includes('draw2') && zdOpts.includes('nocount'),
        `${queue(s)} hand=${zy.hand.length}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'draw2' } as any)
    check('智对：选择摸两张牌后摸两张', zy.hand.length === before + 2, `${before}→${zy.hand.length}`)
    // 选择“令此牌不计入次数”：回退出杀额度并清掉此杀已计次标记
    const sZdN = build(['zhongyu', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 13114)
    sZdN.turnSerial = 13114
    sZdN.turnPhase = TurnPhase.ACTION
    sZdN.activeGeneralIndex = 3
    const zyN = sZdN.generals[3]
    const zyOtherN = sZdN.generals[0]
    const zdUsedSlash = card('zd-n-sha', BasicCardName.ATTACK, CardSuit.SPADE, 8, CardCategory.BASIC, { attackCountedThisTurn: true })
    sZdN.discard.push(zdUsedSlash)
    sZdN.attackUsedThisTurn = 1
    zyN.hand = [card('zd-n-next', BasicCardName.ATTACK, CardSuit.HEART, 9)]
    maybeZhongyuZhidui(sZdN, zyOtherN, card('zd-n-o1', BasicCardName.ATTACK, CardSuit.CLUB, 7))
    maybeZhongyuZhidui(sZdN, zyN, zdUsedSlash)
    check('智对：不同状态再次触发二选一询问', !!findPending(sZdN, 'zhongyu_zhidui'), queue(sZdN))
    handleRespond(sZdN, HUMAN_PLAYER_ID, { action: 'nocount' } as any)
    check('智对：选择不计入次数后出杀额度退回、此杀标记清除',
        sZdN.attackUsedThisTurn === 0 && zdUsedSlash.attackCountedThisTurn === false,
        `${sZdN.attackUsedThisTurn}/${zdUsedSlash.attackCountedThisTurn}`)
    // AI：已到出杀次数上限且手里还有【杀】时选“不计入次数”，否则摸两张
    const sZdAi = build(['sunquan', 'zhenji', 'guojia'], ['zhongyu', 'caocao', 'huatuo'], 13115)
    sZdAi.attackUsedThisTurn = 1
    const zdAiSlash = card('zd-ai-sha', BasicCardName.ATTACK, CardSuit.SPADE, 8, CardCategory.BASIC, { attackCountedThisTurn: true })
    sZdAi.discard.push(zdAiSlash)
    sZdAi.generals[0].hand = [card('zd-ai-next', BasicCardName.ATTACK, CardSuit.HEART, 9)]
    const zdAiPayload: any = {}
    respondSkillActivateConfirm(sZdAi, AI_PLAYER_ID, {
        skillId: 'zhongyu_zhidui',
        options: [{ action: 'draw2' }, { action: 'nocount' }],
        zhongyu_zhidui_card_id: zdAiSlash.id,
    } as any, 0, zdAiPayload)
    check('智对 AI：到出杀上限且仍有杀可出时选“不计入次数”', zdAiPayload.action === 'nocount', zdAiPayload)
    const sZdAi2 = build(['sunquan', 'zhenji', 'guojia'], ['zhongyu', 'caocao', 'huatuo'], 13116)
    sZdAi2.attackUsedThisTurn = 1
    sZdAi2.discard.push(card('zd-ai2-sha', BasicCardName.ATTACK, CardSuit.SPADE, 8, CardCategory.BASIC, { attackCountedThisTurn: true }))
    const zdAi2Payload: any = {}
    respondSkillActivateConfirm(sZdAi2, AI_PLAYER_ID, {
        skillId: 'zhongyu_zhidui',
        options: [{ action: 'draw2' }, { action: 'nocount' }],
        zhongyu_zhidui_card_id: 'zd-ai2-sha',
    } as any, 0, zdAi2Payload)
    check('智对 AI：没有后续【杀】时选摸两张', zdAi2Payload.action === 'draw2', zdAi2Payload)
    // 牌名字数与类别都不同 → 本回合失效
    maybeZhongyuZhidui(s, zy, card('zd-e', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON }))
    check('智对：与上一张均不同则本回合失效', zy.zhiduiDisabledTurn === s.turnSerial, zy.zhiduiDisabledTurn)
    // 智对：二选一窗口可放弃——不摸牌、不回退出杀额度、不写本回合失效
    const sZdD = build(['zhongyu', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 13117)
    sZdD.turnSerial = 13117
    sZdD.turnPhase = TurnPhase.ACTION
    sZdD.activeGeneralIndex = 3
    const zyD = sZdD.generals[3]
    const zdUsedD = card('zd-d-sha', BasicCardName.ATTACK, CardSuit.SPADE, 8, CardCategory.BASIC, { attackCountedThisTurn: true })
    sZdD.discard.push(zdUsedD)
    sZdD.attackUsedThisTurn = 1
    zyD.hand = [card('zd-d-next', BasicCardName.ATTACK, CardSuit.HEART, 9)]
    maybeZhongyuZhidui(sZdD, zyD, zdUsedD)
    handleRespond(sZdD, HUMAN_PLAYER_ID, { action: 'decline' } as any)
    check('智对：放弃二选一不摸牌且不改出杀额度',
        zyD.hand.length === 1 && sZdD.attackUsedThisTurn === 1
        && zdUsedD.attackCountedThisTurn === true && zyD.zhiduiDisabledTurn === undefined,
        `hand=${zyD.hand.length} attackUsed=${sZdD.attackUsedThisTurn}/${zdUsedD.attackCountedThisTurn} disabled=${zyD.zhiduiDisabledTurn}`)
}

console.log('[探乱：被无懈抵消后蛮后复位]')
{
    // 探乱：被【无懈可击】抵消同样令“蛮后”视为未发动过
    const s = build(['zhurong_sp', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1312)
    s.turnSerial = 1312
    const zr = s.generals[3]
    zr.manhouTurn = s.turnSerial
    zr.tanluanCardId = 'tl-1'
    zr.tanluanCardTurn = s.turnSerial
    maybeZhurongSpTanluanNegated(s, 3, 'tl-1')
    check('探乱：使用的牌被【无懈可击】抵消后“蛮后”复位', zr.manhouTurn === undefined, zr.manhouTurn)
    zr.manhouTurn = s.turnSerial
    zr.tanluanCardId = 'tl-2'
    zr.tanluanCardTurn = s.turnSerial
    maybeZhurongSpTanluanNegated(s, 3, 'other-card')
    check('探乱：抵消的不是探乱那张牌则不复位', zr.manhouTurn === s.turnSerial, zr.manhouTurn)
}

{
    // 蛮后：摸几张、弃自己的哪张、弃谁的哪张都由玩家自己选，不是引擎代选
    const s = build(['zhurong_sp', 'huatuo', 'guojia'], ['caocao', 'sunquan', 'zhenji'], 1313)
    s.turnSerial = 1313
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    const zr = s.generals[3]
    zr.playerId = HUMAN_PLAYER_ID
    zr.hand = [card('mh-own1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('mh-own2', BasicCardName.DODGE, CardSuit.HEART, 8)]
    s.deck = [
        card('mh-d1', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('mh-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
        card('mh-d3', BasicCardName.DODGE, CardSuit.CLUB, 4),
    ]
    s.generals[0].hand = [card('mh-enemy', BasicCardName.PEACH, CardSuit.DIAMOND, 5)]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhurong_sp_manhou' } as any)
    const mhAsk = findPending(s, 'zhurong_sp_manhou')
    check('蛮后：摸几张由玩家自己选（不是引擎按体力代选）',
        !!mhAsk && ((pendingCtx(mhAsk).options as any[]) ?? []).length === 4,
        pendingCtx(mhAsk)?.options)
    handleRespond(s, HUMAN_PLAYER_ID, { action: '3' } as any)
    const mhDiscard = findPending(s, 'zhurong_sp_manhou_discard')
    check('蛮后：②弃置自己的哪张手牌由玩家自己选',
        !!mhDiscard && ((pendingCtx(mhDiscard).candidateCardIds as string[]) ?? []).includes('mh-own1'),
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'mh-own1' } as any)
    const mhTarget = findPending(s, 'zhurong_sp_manhou_target')
    check('蛮后：③弃置谁的牌由玩家自己选', !!mhTarget, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    const mhField = findPending(s, 'zhurong_sp_manhou_field')
    check('蛮后：③弃置目标的哪张牌由玩家自己选',
        !!mhField && ((pendingCtx(mhField).candidateCardIds as string[]) ?? []).includes('mh-enemy'),
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'mh-enemy' } as any)
    check('蛮后：所选牌确实被弃置',
        s.discard.some(c => c.id === 'mh-own1') && s.discard.some(c => c.id === 'mh-enemy'),
        s.discard.map(c => c.id))
}

console.log('[技能实现：独断 / 英略 / 盟势 / 凌人 / 界夏侯氏 / 界陈群]')
{
    // 独断：回合开始询问 → 摸一张、跳过阶段并交换另外两个阶段
    const s = build(['lusu_mou', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1401)
    s.turnSerial = 1401
    s.turnPhase = TurnPhase.TURN_START
    s.activeGeneralIndex = 3
    const ls = s.generals[3]
    ls.hand = []
    s.deck = [card('dd-d1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    check('独断：回合开始时询问', maybeDuduanTurnStart(s), queue(s))
    const ask = findPending(s, 'lusu_mou_duduan')
    check('独断：提供四个跳过选项', ((pendingCtx(ask).options as any[]) ?? []).length === 5,
        pendingCtx(ask)?.options)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'skip:judge' } as any)
    check('独断：发动后摸一张牌', ls.hand.length === 1, ls.hand.map((c) => c.id))
    const swapAsk = findPending(s, 'lusu_mou_duduan_swap')
    check('独断：跳过阶段后询问交换顺序', !!swapAsk, queue(s))
    check('独断：交换候选只剩另外三个阶段的两两组合',
        ((pendingCtx(swapAsk).candidateIndices ?? pendingCtx(swapAsk).options ?? []) as any[]).length === 3,
        pendingCtx(swapAsk)?.options)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'swap:draw:action' } as any)
    check('独断：计划里已剔除判定阶段，且摸牌与出牌互换',
        JSON.stringify(ls.duduanPlan?.order) === JSON.stringify(['action', 'draw', 'discard']),
        ls.duduanPlan?.order)
    check('独断：同一回合不再重复询问', !maybeDuduanTurnStart(s), queue(s))
}

{
    // 独断：边界插桩按计划改道（计划下一步与默认阶段不同时接管）
    const s = build(['lusu_mou', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1402)
    s.turnSerial = 1402
    s.activeGeneralIndex = 3
    const ls = s.generals[3]
    ls.duduanPlan = { order: ['discard', 'judge', 'draw'], idx: 0 }
    check('独断：默认该进摸牌阶段时改去弃牌阶段', duduanAtBoundary(s, ls, 'draw'), queue(s))
    check('独断：默认该进弃牌阶段时与计划一致则放行', !(ls.duduanPlan && duduanAtBoundary(s, ls, 'discard')),
        queue(s))
    ls.duduanPlan = { order: ['judge', 'draw'], idx: 2 }
    check('独断：计划跑完后不再接管', !duduanAtTurnEnd(s, ls) && ls.duduanPlan === undefined, ls.duduanPlan)
}

{
    // 英略：①令目标失去体力并挂上摸牌+2；②令目标摸两张并挂上弃牌上限-2
    const s = build(['lusu_mou', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1403)
    s.turnSerial = 1403
    s.turnPhase = TurnPhase.ACTION
    s.actionPhaseSerial = 1
    const ls = s.generals[3]
    ls.hand = [card('yl-h', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const foe = s.generals[2]
    const hpBefore = foe.hp
    const r1 = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'lusu_mou_yinglue', targetIndices: [2], extra: { mode: 'hp' } } as any)
    check('英略①：可令目标失去1点体力', !(r1 && 'error' in r1), r1)
    check('英略①：目标因失去体力扣血', foe.hp === hpBefore - 1, `${foe.hp}/${foe.maxHp}`)
    check('英略①：挂上下个摸牌阶段+2', foe.yinglueDrawBonus === 2, foe.yinglueDrawBonus)
    const r2 = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'lusu_mou_yinglue', targetIndices: [2], extra: { mode: 'hp' } } as any)
    check('英略：同一项本阶段只能发动一次', !!r2 && 'error' in r2, r2)
    const ally = s.generals[4]
    s.deck = [
        card('yl-d1', BasicCardName.PEACH, CardSuit.HEART, 2),
        card('yl-d2', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    const allyHand = ally.hand.length
    const r3 = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'lusu_mou_yinglue', targetIndices: [4], extra: { mode: 'draw' } } as any)
    check('英略②：可令目标摸两张', !(r3 && 'error' in r3), r3)
    check('英略②：目标摸到两张牌', ally.hand.length === allyHand + 2, `${allyHand}→${ally.hand.length}`)
    check('英略②：挂上下个弃牌阶段手牌上限-2', ally.yinglueDiscardPenalty === 2, ally.yinglueDiscardPenalty)
}

{
    // 盟势：调平两名角色的体力，并挂上持续效果
    const s = build(['lusu_mou', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1404)
    s.turnSerial = 1404
    s.turnPhase = TurnPhase.ACTION
    const ls = s.generals[3]
    const low = s.generals[2]
    const high = s.generals[4]
    ls.hp = 3
    low.hp = 1
    high.hp = 4
    const r = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'lusu_mou_mengshi', targetIndices: [2, 4] } as any)
    check('盟势：可发动调平体力', !(r && 'error' in r), r)
    check('盟势：体力较少者回复X点（至多体力上限）', low.hp === low.maxHp, `${low.hp}/${low.maxHp}`)
    check('盟势：体力较多者失去X点', high.hp === 1, `${high.hp}/${high.maxHp}`)
    check('盟势：自己失去X点体力', ls.hp === 0, `${ls.hp}/${ls.maxHp}`)
    check('盟势：进入持续状态并记录两名角色', ls.mengshiActive === true
        && JSON.stringify(ls.mengshiTargets) === JSON.stringify([2, 4]), ls.mengshiTargets)
    check('盟势：限定技已花费', ls.usedLimitedSkills.includes('lusu_mou_mengshi'), ls.usedLimitedSkills)
    const again = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'lusu_mou_mengshi', targetIndices: [2, 4] } as any)
    check('盟势：限定技不能再次发动', !!again && 'error' in again, again)
}

{
    // 凌人：猜测目标手牌类别，猜对≥1 加伤、≥2 摸两张、三项临时获得奸雄/行殇
    const s = build(['caoying', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1405)
    s.turnSerial = 1405
    s.turnPhase = TurnPhase.ACTION
    s.actionPhaseSerial = 1
    s.deck = [
        card('lr-d0', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('lr-d1', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    const cy = s.generals[3]
    const target = s.generals[2]
    target.hand = [
        card('lr-basic', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('lr-trick', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: TrickType.INSTANT }),
        card('lr-equip', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON }),
    ]
    maybeCaoyingLingrenUse(s, cy, card('lr-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7), [target])
    check('凌人：使用【杀】指定目标后询问第一项', !!findPending(s, 'caoying_lingren_1'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
    check('凌人：依次询问第二项', !!findPending(s, 'caoying_lingren_2'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'no' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'no' } as any)
    check('凌人：猜对一项即给此牌挂上加伤', cy.lingrenBonusCardId === 'lr-slash'
        && cy.lingrenBonusTargetIndex === 2, `${cy.lingrenBonusCardId}@${cy.lingrenBonusTargetIndex}`)
    check('凌人：只猜对一项不摸牌、不授予技能',
        (cy.lingrenGranted ?? []).length === 0, cy.lingrenGranted)
    check('凌人：出牌阶段限一次', (() => {
        maybeCaoyingLingrenUse(s, cy, card('lr-slash2', BasicCardName.ATTACK, CardSuit.SPADE, 8), [target])
        return !findPending(s, 'caoying_lingren_1')
    })(), queue(s))
}

{
    // 凌人：三项全中 → 摸两张并获得奸雄/行殇
    const s = build(['caoying', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1406)
    s.turnSerial = 1406
    s.turnPhase = TurnPhase.ACTION
    s.actionPhaseSerial = 1
    s.deck = [
        card('lr-d1', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('lr-d2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
    ]
    const cy = s.generals[3]
    const target = s.generals[2]
    target.hand = [
        card('lr2-b', BasicCardName.DODGE, CardSuit.HEART, 5),
        card('lr2-t', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK, { trickType: TrickType.INSTANT }),
        card('lr2-e', EquipmentCardName.CROSSBOW, CardSuit.CLUB, 1, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON }),
    ]
    const handBefore = cy.hand.length
    maybeCaoyingLingrenUse(s, cy, card('lr-trick', TrickCardName.DUEL, CardSuit.SPADE, 9, CardCategory.TRICK,
        { trickType: TrickType.INSTANT }), [target])
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
    check('凌人：三项全中摸两张', cy.hand.length === handBefore + 2, `${handBefore}→${cy.hand.length}`)
    check('凌人：三项全中获得奸雄与行殇',
        (cy.acquiredSkills ?? []).includes('caocao_jianxiong')
        && (cy.acquiredSkills ?? []).includes('caoying_xingshang'), cy.acquiredSkills)
}

{
    // 凌人：伤害结算是按牌 id + 目标下标加伤
    const s = build(['caoying', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1407)
    s.turnSerial = 1407
    const cy = s.generals[3]
    const target = s.generals[2]
    cy.lingrenBonusCardId = 'lr-hit'
    cy.lingrenBonusTargetIndex = 2
    const hpBefore = target.hp
    dealDamage(s, cy, target, 1, 'lr-hit')
    check('凌人：猜对的牌对该目标伤害+1', target.hp === hpBefore - 2, `${target.hp}/${target.maxHp}`)
    const other = s.generals[4]
    const otherHp = other.hp
    dealDamage(s, cy, other, 1, 'lr-hit')
    check('凌人：加伤只对猜测的目标生效', other.hp === otherHp - 1, `${other.hp}/${other.maxHp}`)
}

{
    // 界夏侯氏·樵拾：每个结束阶段都可发动，手牌数不相等则本轮失效
    const s = build(['xiahoushi', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1408)
    s.turnSerial = 1408
    s.roundSerial = 3
    const xs = s.generals[3]
    const turnOwner = s.generals[0]
    xs.hand = []
    turnOwner.hand = [
        card('qs-o1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('qs-o2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('qs-o3', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    s.deck = [
        card('qs-d1', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('qs-d2', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    maybeQiaoshiEndPhase(s, turnOwner)
    const ask = findPending(s, 'xiahoushi_qiaoshi')
    check('樵拾：每个结束阶段都可发动（含其他角色的）', !!ask && ask.targetGeneralIndex === 3, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('樵拾：双方各摸一张', xs.hand.length === 1 && turnOwner.hand.length === 4,
        `${xs.hand.length}/${turnOwner.hand.length}`)
    check('樵拾：手牌数不相等则本轮失效', xs.qiaoshiDisabledRound === 3, xs.qiaoshiDisabledRound)
    maybeQiaoshiEndPhase(s, turnOwner)
    check('樵拾：本轮失效后不再询问', !findPending(s, 'xiahoushi_qiaoshi'), queue(s))
}

{
    // 界夏侯氏·燕语：失去过两张【杀】才触发（重铸 / 弃置 / 使用都算）
    const s = build(['xiahoushi', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1409)
    s.turnSerial = 1409
    s.turnPhase = TurnPhase.ACTION
    s.actionPhaseSerial = 1
    const xs = s.generals[3]
    xs.yanyuLostSlashes = 0
    noteYanyuSlashLost(s, xs, card('yy-s1', BasicCardName.ATTACK, CardSuit.SPADE, 7))
    check('燕语：失去一张【杀】计数为1', xs.yanyuLostSlashes === 1, xs.yanyuLostSlashes)
    noteYanyuSlashLost(s, xs, card('yy-p', BasicCardName.PEACH, CardSuit.HEART, 3))
    check('燕语：非【杀】不计入', xs.yanyuLostSlashes === 1, xs.yanyuLostSlashes)
    noteYanyuSlashLost(s, xs, card('yy-s2', BasicCardName.FIRE_SLASH, CardSuit.DIAMOND, 8, CardCategory.BASIC,
        { nature: 'fire' }))
    check('燕语：火【杀】同样计入，达到两张门槛', xs.yanyuLostSlashes === 2, xs.yanyuLostSlashes)
}

{
    // 界夏侯氏·燕语：重铸【杀】记为失去【杀】；第三次重铸非【杀】后本回合失效（含结束阶段）
    const s = build(['xiahoushi', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1411)
    s.turnSerial = 1411
    s.turnPhase = TurnPhase.ACTION
    s.actionPhaseSerial = 1
    const xs = s.generals[3]
    xs.yanyuLostSlashes = 0
    xs.yanyuNonSlashRecasts = 0
    xs.yanyuDisabledTurn = undefined
    xs.hand = [card('yy-r1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.deck = [card('yy-d1', BasicCardName.PEACH, CardSuit.HEART, 2)]
    const rYy1 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xiahoushi_yanyu', targetIndices: [], cardIds: ['yy-r1'] } as any)
    check('燕语：重铸【杀】成功并记入失去【杀】', !(rYy1 && 'error' in rYy1) && xs.yanyuLostSlashes === 1,
        `${JSON.stringify(rYy1)}/${xs.yanyuLostSlashes}`)
    notifyRecast(s, xs, card('yy-g1', BasicCardName.PEACH, CardSuit.HEART, 10))
    check('燕语：通用重铸非【杀】不计入失效计数', (xs.yanyuNonSlashRecasts ?? 0) === 0, xs.yanyuNonSlashRecasts)
    xs.hand = [
        card('yy-n1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('yy-n2', TrickCardName.IRON_CHAIN, CardSuit.SPADE, 4),
        card('yy-n3', BasicCardName.DODGE, CardSuit.DIAMOND, 5),
    ]
    s.deck.push(
        card('yy-d2', BasicCardName.PEACH, CardSuit.HEART, 6),
        card('yy-d3', BasicCardName.PEACH, CardSuit.HEART, 7),
        card('yy-d4', BasicCardName.PEACH, CardSuit.HEART, 8),
    )
    const rn1 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xiahoushi_yanyu', targetIndices: [], cardIds: ['yy-n1'] } as any)
    const rn2 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xiahoushi_yanyu', targetIndices: [], cardIds: ['yy-n2'] } as any)
    check('燕语：前两次以此法重铸非【杀】尚未失效',
        !(rn1 && 'error' in rn1) && !(rn2 && 'error' in rn2) && xs.yanyuNonSlashRecasts === 2 && !yanyuDisabledThisTurn(s, xs),
        `${JSON.stringify(rn1)}/${JSON.stringify(rn2)}/${xs.yanyuNonSlashRecasts}/${yanyuDisabledThisTurn(s, xs)}`)
    const rn3 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xiahoushi_yanyu', targetIndices: [], cardIds: ['yy-n3'] } as any)
    check('燕语：第三次以此法重铸非【杀】后本回合失效',
        !(rn3 && 'error' in rn3) && xs.yanyuNonSlashRecasts === 3 && yanyuDisabledThisTurn(s, xs),
        `${JSON.stringify(rn3)}/${xs.yanyuNonSlashRecasts}/${yanyuDisabledThisTurn(s, xs)}`)
    xs.hand.push(card('yy-r2', BasicCardName.ATTACK, CardSuit.SPADE, 9))
    s.deck.push(card('yy-d5', BasicCardName.PEACH, CardSuit.HEART, 9))
    const rYy2 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'xiahoushi_yanyu', targetIndices: [], cardIds: ['yy-r2'] } as any)
    check('燕语：失效后不能再重铸【杀】', !!rYy2 && 'error' in rYy2 && String(rYy2.error).includes('失效'), rYy2)
    xs.yanyuLostSlashes = 2
    xs.hand = []
    handleEndTurn(s, HUMAN_PLAYER_ID)
    check('燕语：失效后出牌阶段结束也不再询问摸牌目标', !findPending(s, 'xiahoushi_yanyu_end'), queue(s))
}

{
    // 界陈群·品第：可选自己、每阶段每人限一次、已受伤时横置/重置自己
    const s = build(['chenqun', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1410)
    s.turnSerial = 1410
    s.turnPhase = TurnPhase.ACTION
    s.actionPhaseSerial = 1
    const cq = s.generals[3]
    s.deck = [card('pd-d1', BasicCardName.PEACH, CardSuit.HEART, 2)]
    cq.hand = [
        card('pd-h1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('pd-h2', BasicCardName.DODGE, CardSuit.DIAMOND, 4),
        card('pd-h3', BasicCardName.ATTACK, CardSuit.SPADE, 5),
    ]
    const selfBefore = cq.hand.length - 1
    const r1 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'chenqun_pindi', targetIndices: [3], cardIds: ['pd-h1'] } as any)
    check('品第：可以对自己发动', !(r1 && 'error' in r1), r1)
    check('品第：弃置一张牌后手牌减少', cq.hand.length === selfBefore, cq.hand.length)
    const r2 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'chenqun_pindi', targetIndices: [3], cardIds: ['pd-h2'] } as any)
    check('品第：同一阶段不能对同一角色再次发动', !!r2 && 'error' in r2, r2)
    cq.hand.push(card('pd-h4', TrickCardName.DISMANTLE, CardSuit.SPADE, 6, CardCategory.TRICK,
        { trickType: TrickType.INSTANT }))
    const r3 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'chenqun_pindi', targetIndices: [2], cardIds: ['pd-h4'] } as any)
    check('品第：可换一名角色发动', !(r3 && 'error' in r3), r3)
    const r4 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'chenqun_pindi', targetIndices: [4], cardIds: ['pd-h4'] } as any)
    check('品第：每种类别的牌每回合限一次', !!r4 && 'error' in r4, r4)
}

{
    // 品第横置分支：目标已受伤且自己未横置 → 横置；已横置 → 重置
    const s = build(['chenqun', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1411)
    const cq = s.generals[3]
    const wounded = s.generals[2]
    wounded.hp = Math.max(1, wounded.hp - 1)
    applyPindiChain(s, cq, wounded)
    check('品第：目标受伤且自己未横置则横置', cq.chained === true, cq.chained)
    applyPindiChain(s, cq, wounded)
    check('品第：自己已横置则改为重置', cq.chained === false, cq.chained)
    const healthy = s.generals[4]
    healthy.hp = healthy.maxHp
    applyPindiChain(s, cq, healthy)
    check('品第：目标未受伤则不处理横置', cq.chained === false, cq.chained)
}

console.log('[技能实现：知略 / 威风 / 甚贤 / 枪舞 / 追击 / 誓仇 / 飞军 / 兵略 / 博名 / 恶荐]')

{
    // 知略（星张郃）：移动场上一张牌；同阶段第二次发动手牌上限+1并失去1点体力
    const s = build(['zhanghe_xing', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1500)
    s.turnSerial = 1500
    s.turnPhase = TurnPhase.ACTION
    const zh = s.generals[3]
    s.generals[0].equip[EquipSlot.WEAPON] = card('zl-w', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    const r1 = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhanghe_xing_zhilue', extra: { mode: 'move' } } as any)
    const pick = findPending(s, 'zhanghe_xing_zhilue_pick')
    check('知略：移动模式进入选牌', !(r1 && 'error' in r1) && !!pick, `${r1} ${queue(s)}`)
    if (pick) {
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['zl-w'] } as any)
        const dest = findPending(s, 'zhanghe_xing_zhilue_target')
        check('知略：选牌后进入获得方选择', !!dest, queue(s))
        if (dest) {
            handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
            check('知略：装备被移动到目标装备区',
                zh.equip[EquipSlot.WEAPON]?.id === 'zl-w' && !s.generals[0].equip[EquipSlot.WEAPON],
                `${zh.equip[EquipSlot.WEAPON]?.id}`)
            check('知略：原角色本回合计为失去过牌（绝策可选中）',
                s.generals[0].lostCardTurn === s.turnSerial, s.generals[0].lostCardTurn)
        }
    }
    const hpBefore = zh.hp
    const limitBefore = getHandLimit(zh)
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhanghe_xing_zhilue', extra: { mode: 'slash' } } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('知略：第二次发动手牌上限+1且失去1点体力',
        zh.handLimitDelta === 1 && zh.hp === hpBefore - 1 && getHandLimit(zh) >= limitBefore,
        `${zh.handLimitDelta}/${zh.hp}/${getHandLimit(zh)}`)
}

{
    // 知略（星张郃）：玩家直接点技能按钮时不会自带 mode，必须先问「选哪一项」。
    // 旧实现直接回错误「请选择一项」，询问条上没有选项可点（种子 1798779873 的实机现象）。
    const s = build(['zhanghe_xing', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1501)
    s.turnSerial = 1501
    s.turnPhase = TurnPhase.ACTION
    s.generals[3].hand = [
        card('zl-h1', BasicCardName.ATTACK, CardSuit.SPADE, 5),
        card('zl-h2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.generals[0].equip[EquipSlot.WEAPON] = card('zl-w2', EquipmentCardName.CROSSBOW, CardSuit.SPADE, 1,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON })
    const r = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhanghe_xing_zhilue' } as any)
    const ask = findPending(s, 'zhanghe_xing_zhilue')
    const opts = (ask ? pendingCtx(ask).options as Array<{ action: string }> : []) ?? []
    check('知略：不带 mode 点击时给出两项询问（而不是回错误）',
        !(r && 'error' in r) && !!ask && opts.length === 2, `${r} ${queue(s)}`)
    // 选项询问本身就是「选哪一项」，不该再要求先点目标 / 先点手牌：
    // 修复前 activation-preselect 把本技能同时登记进「先选目标」和「先选牌」两份清单，
    // 界面上两项都会被置灰，玩家点不动（种子 3280522102 的实机现象）。
    const zlView = toClientView(s, HUMAN_PLAYER_ID)
    const zlViewCtx = (zlView.pendingResponse?.context ?? {}) as Record<string, unknown>
    check('知略：选项询问不要求先选目标/手牌（两项按钮可直接点）',
        !zlViewCtx.targetSelectOnActivate && !zlViewCtx.cardSelectOnActivate,
        JSON.stringify({
            targetSelectOnActivate: zlViewCtx.targetSelectOnActivate,
            cardSelectOnActivate: zlViewCtx.cardSelectOnActivate,
        }))
    if (ask) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'move' } as any)
        check('知略：选「移动」后进入选牌', !!findPending(s, 'zhanghe_xing_zhilue_pick'), queue(s))
    }
}

{
    // 移牌共用结算（巧变/尊嫡/知略同一份 base.applyFieldMove）：
    // 判定区的牌被移走也算「回合外失去牌」，邓艾要能开【屯田】
    const s = build(['dengai', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1503)
    s.turnSerial = 77
    s.deck = [card('tt_deck', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    s.pendingResponseQueue = []
    s.activeGeneralIndex = 0
    const dengai = s.generals[3]
    s.generals[3].judgeZone = [card('tt_leo', TrickCardName.OVERINDULGENCE, CardSuit.SPADE, 6,
        CardCategory.TRICK, { trickType: TrickType.DELAYED })]
    applyFieldMove(s, s.generals[4], 3, 0, 'tt_leo', '巧变')
    check('移牌：判定区的牌被移走后开启屯田（回合外失去牌）',
        !!findPending(s, 'dengai_tuntian') && dengai.judgeZone.length === 0, queue(s))
}

{
    // 屯田（界邓艾）在弃牌阶段里弃【杀】：判定回来后必须把弃牌阶段收尾。
    // 修复前的现象：玩家弃完牌、屯田判定结束，界面停在「还需弃 0 张」，只剩一个禁用的「弃置所选」，
    // 引擎侧也再没有任何收尾入口，对局就此卡死。断言放在“确认/放弃”两个分支之前，先看询问是否带收尾标记。
    const s = build(['dengai', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1504)
    const tuntianDengai = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.DISCARD
    s.deck = [
        card('ttt_judge1', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('ttt_judge2', BasicCardName.ATTACK, CardSuit.CLUB, 3),
        card('ttt_judge3', BasicCardName.ATTACK, CardSuit.DIAMOND, 4),
    ]
    const limit = getHandLimit(tuntianDengai)
    tuntianDengai.hand = [
        card('ttt_slash', BasicCardName.ATTACK, CardSuit.CLUB, 3),
        ...Array.from({ length: limit }, (_, i) =>
            card(`ttt_fill_${i}`, BasicCardName.PEACH, CardSuit.HEART, i + 2)),
    ]
    syncCardState(s) // 界面刷新，建立“失去牌”基线
    handleDiscard(s, HUMAN_PLAYER_ID, ['ttt_slash'])
    const tuntianAsk = findPending(s, 'dengai_tuntian')
    check('屯田：弃牌阶段弃【杀】后询问判定，并标记需要收尾弃牌阶段',
        !!tuntianAsk && pendingCtx(tuntianAsk).dengai_tuntian_discardPhase === true, queue(s))
    check('屯田：判定前仍停在弃牌阶段等响应',
        s.turnPhase === TurnPhase.DISCARD && s.activeGeneralIndex === 3,
        `phase=${s.turnPhase} active=${s.activeGeneralIndex}`)
    // 确认发动：判定完手牌已不超上限，回合应直接交给下一位
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('屯田：判定结算后弃牌阶段收尾（不再停在还需弃 0 张）',
        s.activeGeneralIndex !== 3,
        `active=${s.activeGeneralIndex} phase=${s.turnPhase} queue=${queue(s)}`)
}

{
    // 威风（星张辽）：阳面令目标下次受到的伤害+1，伤害后清除
    const s = build(['zhangliao_xing', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1501)
    const zl = s.generals[3]
    const foe = s.generals[0]
    zl.zhangliao_xing_weifeng_yang = true
    const slash = card('wf-s', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    maybeZhangliaoXingWeifeng(s, zl, slash, [foe])
    const ask = findPending(s, 'zhangliao_xing_weifeng')
    check('威风：使用伤害牌后询问', !!ask, queue(s))
    if (ask) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', targetIndices: [0] } as any)
        check('威风：阳面对目标挂上加伤标记', foe.weifengBonus === 3, foe.weifengBonus)
        const hpBefore = foe.hp
        dealDamage(s, zl, foe, 1, slash.id, { fromSlash: true } as any)
        check('威风：加伤生效且仅一次', foe.hp === hpBefore - 2 && foe.weifengBonus === undefined,
            `${foe.hp}/${hpBefore}/${foe.weifengBonus}`)
    }
}

{
    // 甚贤（张星彩）：有角色的基本牌因弃置进入弃牌堆后摸一张
    const s = build(['zhangxingcai', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1502)
    const zxc = s.generals[3]
    s.deck = Array.from({ length: 6 }, (_, i) => card('sx-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const handBefore = zxc.hand.length
    triggerZhangxingcaiShenxian(s, s.generals[0], [
        card('sx-1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('sx-2', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('sx-3', TrickCardName.DISMANTLE, CardSuit.CLUB, 5, CardCategory.TRICK, { trickType: TrickType.INSTANT }),
    ])
    check('甚贤：同批两张基本牌被弃置只摸一张', zxc.hand.length === handBefore + 1,
        `${zxc.hand.length}/${handBefore}`)
}

{
    // 枪舞（张星彩）：点数相同的【杀】无距离/不可响应/不计次数，并触发乘势加伤
    const s = build(['zhangxingcai', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1503)
    const zxc = s.generals[3]
    s.turnSerial = 1503
    s.turnPhase = TurnPhase.ACTION
    zxc.hand = [card('qw-1', BasicCardName.DODGE, CardSuit.HEART, 5)]
    s.deck = Array.from({ length: 4 }, (_, i) => card('qw-d' + i, BasicCardName.DODGE, CardSuit.HEART, 6))
    const qwRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhangxingcai_qiangwu', cardIds: ['qw-1'] } as any)
    check('枪舞：弃置一张牌记录点数', !(qwRes && 'error' in qwRes) && zxc.qiangwuValue === 5, `${qwRes}/${zxc.qiangwuValue}`)
    const same = card('qw-s1', BasicCardName.ATTACK, CardSuit.SPADE, 5)
    const high = card('qw-s2', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    applyQiangwuOnSlash(s, zxc, same)
    check('枪舞：点数相同的【杀】无距离且不可响应',
        same.noRange === true && same.unavoidable === true && same.noAttackLimit === true
        && zxc.qiangwuBonusCardId === 'qw-s1',
        `${same.noRange}/${same.unavoidable}/${same.noAttackLimit}/${zxc.qiangwuBonusCardId}`)
    check('枪舞：点数大于弃置牌的【杀】不计次数', qiangwuFreeOfLimit(zxc, high) && high.noRange !== true,
        `${qiangwuFreeOfLimit(zxc, high)}/${high.noRange}`)
    // 乘势：多个分支只满足一个时只结算那一支，不加伤
    const low = card('qw-s3', BasicCardName.ATTACK, CardSuit.SPADE, 3)
    zxc.qiangwuBonusCardId = undefined
    applyQiangwuOnSlash(s, zxc, low)
    check('枪舞：只满足“无距离/不可响应”一支时不触发乘势',
        low.noRange === true && low.unavoidable === true && low.noAttackLimit !== true
        && zxc.qiangwuBonusCardId === undefined,
        `${low.noRange}/${low.unavoidable}/${low.noAttackLimit}/${zxc.qiangwuBonusCardId}`)
    const both = card('qw-s4', BasicCardName.ATTACK, CardSuit.SPADE, 5)
    zxc.qiangwuBonusCardId = undefined
    applyQiangwuOnSlash(s, zxc, both)
    check('枪舞：两个分支同时满足才加伤（乘势）',
        both.noRange === true && both.unavoidable === true && both.noAttackLimit === true
        && zxc.qiangwuBonusCardId === 'qw-s4', zxc.qiangwuBonusCardId)
}

{
    // 追击（SP马超）：弃置目标所有与此【杀】同花色的牌
    const s = build(['machao_sp', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1504)
    const mc = s.generals[3]
    const foe = s.generals[0]
    foe.hand = [
        card('zj-1', BasicCardName.DODGE, CardSuit.SPADE, 2),
        card('zj-2', BasicCardName.ATTACK, CardSuit.HEART, 3),
        card('zj-3', BasicCardName.PEACH, CardSuit.SPADE, 4),
    ]
    maybeMachaoSpZhuiji(s, mc, card('zj-s', BasicCardName.ATTACK, CardSuit.SPADE, 9), [foe])
    check('追击：同花色手牌被全部弃置',
        !foe.hand.some((c: any) => c.suit === CardSuit.SPADE) && foe.hand.length === 1,
        foe.hand.map((c: any) => c.id).join(','))
}

{
    // 誓仇（SP马超）：结算后累计伤害不小于已损体力则摸一张
    const s = build(['machao_sp', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1505)
    const mc = s.generals[3]
    mc.hp = Math.max(1, mc.maxHp - 1)
    s.deck = Array.from({ length: 6 }, (_, i) => card('sc-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    const slash = card('sc-s', BasicCardName.ATTACK, CardSuit.SPADE, 6)
    noteShichouSlash(s, mc, slash)
    dealDamage(s, mc, s.generals[0], 1, slash.id, { fromSlash: true } as any)
    const handBefore = mc.hand.length
    maybeShichouResolved(s, slash)
    check('誓仇：伤害不小于已损体力则摸一张', mc.hand.length === handBefore + 1,
        `${mc.hand.length}/${handBefore}`)
    check('誓仇：结算后清空记录', mc.shichouCardId === undefined, mc.shichouCardId)
}

{
    // 飞军（王平）：弃任意张牌，①获得牌 ②弃装备 ③非上次目标摸两张
    const s = build(['wangping', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1506)
    const wp = s.generals[3]
    s.turnSerial = 1506
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 8 }, (_, i) => card('fj-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    wp.hand = [
        card('fj-1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('fj-2', BasicCardName.DODGE, CardSuit.DIAMOND, 3),
    ]
    const foe = s.generals[0]
    foe.hand = [
        card('fj-e1', BasicCardName.PEACH, CardSuit.HEART, 4),
        card('fj-e2', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('fj-e3', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    const wpHandBefore = wp.hand.length
    const fjRes = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'wangping_feijun', cardIds: ['fj-1', 'fj-2'], targetIndices: [0] } as any)
    check('飞军：弃两张后手牌数按①②③结算',
        !(fjRes && 'error' in fjRes) && wp.hand.length === wpHandBefore - 2 + 1 + 2,
        `${fjRes}/${wp.hand.length}/${wpHandBefore}`)
    check('飞军：记录本次目标', wp.feijunLastTarget === 0, wp.feijunLastTarget)
    const again = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'wangping_feijun', cardIds: [wp.hand[0].id], targetIndices: [0] } as any)
    check('飞军：同一阶段不能再次发动', !!again && 'error' in again, again)
}

{
    // 飞军：弃置范围是「任意张牌」，含装备区（前端 EQUIP_SKILL_FILTER 放行后引擎必须收下）
    const s = build(['wangping', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1508)
    const wp = s.generals[3]
    s.turnSerial = 1508
    s.turnPhase = TurnPhase.ACTION
    s.deck = Array.from({ length: 8 }, (_, i) => card('fj2-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    wp.hand = [card('fj2-h', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    wp.equip[EquipSlot.WEAPON] = card('fj2-w', 'qinggang_sword', CardSuit.SPADE, 6, CardCategory.EQUIPMENT)
    const fj2 = handleUseSkill(s, HUMAN_PLAYER_ID,
        { skillId: 'wangping_feijun', cardIds: ['fj2-h', 'fj2-w'], targetIndices: [0] } as any)
    check('飞军：可弃置装备区的牌（任意张牌）',
        !(fj2 && 'error' in fj2) && !wp.equip[EquipSlot.WEAPON] && wp.hand.length === 2,
        `${fj2}/${wp.hand.length}/${!!wp.equip[EquipSlot.WEAPON]}`)
}

{
    // 兵略（王平）：一次性弃置恰好体力值张同名牌后可选目标造成1点伤害
    const s = build(['wangping', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1507)
    const wp = s.generals[3]
    wp.hp = 2
    triggerBinglueDiscard(s, wp, [
        card('bl-1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('bl-2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ])
    const ask = findPending(s, 'wangping_binglue')
    check('兵略：弃置恰好体力值张同名牌后询问', !!ask, queue(s))
    if (ask) {
        const hpBefore = s.generals[0].hp
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        check('兵略：对目标造成1点伤害', s.generals[0].hp === hpBefore - 1,
            `${s.generals[0].hp}/${hpBefore}`)
    }
    triggerBinglueDiscard(s, wp, [
        card('bl-3', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('bl-4', BasicCardName.ATTACK, CardSuit.HEART, 5),
    ])
    check('兵略：牌名不同则不触发', !findPending(s, 'wangping_binglue'), queue(s))
}

{
    // 博名（许靖）：获得过牌的回合结束展示手牌，与上次展示相同的牌数决定可摸牌人数
    const s = build(['xujing', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1508)
    const xj = s.generals[3]
    xj.gainedCardsThisTurn = 2
    xj.hand = [
        card('bm-1', BasicCardName.ATTACK, CardSuit.SPADE, 2),
        card('bm-2', BasicCardName.DODGE, CardSuit.HEART, 3),
    ]
    xj.bomingLastNames = [String(BasicCardName.ATTACK), String(BasicCardName.DODGE)]
    s.deck = Array.from({ length: 6 }, (_, i) => card('bm-d' + i, BasicCardName.DODGE, CardSuit.HEART, (i % 9) + 1))
    maybeXujingBoming(s, xj)
    const ask = findPending(s, 'xujing_boming')
    check('博名：展示后进入选目标', !!ask, queue(s))
    if (ask) {
        const before = s.generals.map((g: any) => g.hand.length)
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [3, 0] } as any)
        check('博名：所选角色各摸一张',
            s.generals[3].hand.length === before[3] + 1 && s.generals[0].hand.length === before[0] + 1,
            `${s.generals[3].hand.length}/${s.generals[0].hand.length}`)
        check('博名：恰好 X 名角色摸牌后可使用手牌', !!findPending(s, 'xujing_boming_pick'), queue(s))
    }
}

{
    // 恶荐（许靖）：使用锦囊后令目标获得黑桃牌；失去最后一张该牌后其失去1点体力、许靖摸一张
    const s = build(['xujing', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1509)
    const xj = s.generals[3]
    s.deck = [card('ej-d1', BasicCardName.DODGE, CardSuit.SPADE, 5)]
    maybeXujingEjian(s, xj, card('ej-t', TrickCardName.DISMANTLE, CardSuit.SPADE, 3, CardCategory.TRICK,
        { trickType: TrickType.INSTANT }), [s.generals[0]])
    const ask = findPending(s, 'xujing_ejian')
    check('恶荐：使用锦囊后询问目标', !!ask, queue(s))
    if (ask) {
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
        const target = s.generals[0]
        const got = target.hand.find((c: any) => c.id === 'ej-d1')
        check('恶荐：目标获得牌堆中的黑桃牌', !!got && (target.ejianCardIds ?? []).includes('ej-d1'),
            `${got?.id}/${target.ejianCardIds}`)
        s.deck = [card('ej-d2', BasicCardName.DODGE, CardSuit.HEART, 6)]
        const hpBefore = target.hp
        const xjHandBefore = xj.hand.length
        const idx = target.hand.findIndex((c: any) => c.id === 'ej-d1')
        if (idx >= 0) target.hand.splice(idx, 1)
        sweepXujingEjianLoss(s)
        check('恶荐：失去最后一张后目标失去1点体力且许靖摸一张',
            target.hp === hpBefore - 1 && xj.hand.length === xjHandBefore + 1,
            `${target.hp}/${hpBefore}/${xj.hand.length}/${xjHandBefore}`)
    }
}

console.log('[技能实现：SP许靖 / 摧破 / 体力与改名]')
{
    const xjs = getGeneralById('xujing_sp')!
    check('SP许靖：3 体力，赏誉（锁定技）+ 才瑕',
        xjs.maxHp === 3 && xjs.skills.length === 2
        && xjs.skills[0].id === 'xujing_sp_shangyu' && xjs.skills[0].type === SkillType.LOCKED
        && xjs.skills[1].id === 'xujing_sp_caixia', xjs.skills.map((s) => `${s.id}/${s.type}`))
    check('SP许靖 / SP赵俨在乱斗池；李通 / 丁奉 移出但保留实现；界曹彰 已删除；张曼成 为新技能',
        BRAWL_POOL_IDS.includes('xujing_sp') && BRAWL_POOL_IDS.includes('zhaoyan_sp')
        && ['litong', 'dingfeng']
            .every((id) => !BRAWL_POOL_IDS.includes(id) && !!getGeneralById(id))
        && !getGeneralById('caozhang_jie')
        && !!getGeneralById('zhangmancheng') && BRAWL_POOL_IDS.includes('zhangmancheng'))
    check('SP赵俨：武将 id 与技能 id 一并改名，旧 id 不再存在',
        getGeneralById('zhaoyan_sp')!.name === 'SP赵俨'
        && !!getSkillDefById('zhaoyan_sp_funing') && !!getSkillDefById('zhaoyan_sp_bingji')
        && getSkillDefById('zhaoyan_jing_funing') === undefined
        && !getGeneralById('zhaoyan_jing'))
    check('阳球 4 体力、吕布-竞 4 体力',
        getGeneralById('yangqiu')!.maxHp === 4 && getGeneralById('lvbu_jing')!.maxHp === 4)
    check('摧破按牌名字数加伤 / 摸牌',
        getSkillDefById('zhujun_cuipo')!.description.includes('此牌造成的伤害+X')
        && getSkillDefById('zhujun_cuipo')!.description.includes('你摸X张牌'))
}

{
    // 秉纪（SP赵俨）可直接发起：先点目标、再点「桃」/「杀」即结算，不再追问目标
    const s = build(['zhaoyan_sp', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1214)
    const p = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    p.hand = [card('bj-1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('bj-2', BasicCardName.PEACH, CardSuit.HEART, 4)]
    const wounded = s.generals[0]
    wounded.hp = Math.max(1, wounded.maxHp - 1)
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'zhaoyan_sp_bingji' } as any)
    const bjCtx = (toClientView(s, HUMAN_PLAYER_ID) as any).pendingResponse?.context ?? {}
    const peachTargets = (bjCtx.optionTargetCandidates?.peach ?? []) as number[]
    check('秉纪：询问带出「桃」这一项的目标清单', peachTargets.includes(0), bjCtx.optionTargetCandidates)
    const woundHp = wounded.hp
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'peach', targetIndices: [0] } as any)
    check('秉纪：点选项时已带目标就不再追问目标',
        !s.pendingResponseQueue.some(q => pendingCtx(q).skillId === 'zhaoyan_sp_bingji_target'), queue(s))
    check('秉纪：视为使用【桃】直接回血', wounded.hp === woundHp + 1, `${woundHp}→${wounded.hp}`)
}

{
    // 制衡（SP孙权）可直接发起：点「弃至」时先把牌点好，选项即结算
    const s = build(['sunquan_sp', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1215)
    const p = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    p.hand = [
        card('zh-keep', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('zh-1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
        card('zh-2', BasicCardName.DODGE, CardSuit.CLUB, 3),
        card('zh-3', BasicCardName.ATTACK, CardSuit.SPADE, 4),
    ]
    s.discard = [{ ...card('zh-pile', BasicCardName.DODGE, CardSuit.HEART, 7), discardTurn: s.turnSerial }]
    markCentralCard(s, s.discard[0])
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'sunquan_sp_zhiheng' } as any)
    const zhCtx = (toClientView(s, HUMAN_PLAYER_ID) as any).pendingResponse?.context ?? {}
    check('制衡：「弃至」这一项要求先点 3 张牌',
        zhCtx.optionCardCounts?.zhiheng_down === 3, zhCtx.optionCardCounts)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'zhiheng_down', cardIds: ['zh-1', 'zh-2', 'zh-3'] } as any)
    check('制衡：带够牌就直接弃置，不再进入选牌',
        !s.pendingResponseQueue.some(q => pendingCtx(q).skillId === 'sunquan_sp_zhiheng_pick'), queue(s))
    check('制衡：手牌数弃至弃牌堆张数',
        p.hand.length === 1 && p.hand[0].id === 'zh-keep', p.hand.map(c => c.id).join(','))
}

{
    // 矫诏（司马懿-竞·修改二）：声明牌名时已点好目标，就当场结算，不再追问目标
    const s = build(['simayi_jing', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1216)
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: {
            skillId: 'jiaozhao_declare',
            skillName: '矫诏',
            options: [{ action: 'dismantle', label: '过河拆桥' }],
            simayi_jing_jiaozhao_ownerIndex: 3,
            simayi_jing_jiaozhao_virtual: true,
        },
    }]
    // 过河拆桥要有牌可拆：先给每个其他角色一张手牌，目标清单才有内容
    for (const [i, g] of s.generals.entries()) {
        if (i !== 3 && g.alive) g.hand = [card(`jz-h${i}`, BasicCardName.DODGE, CardSuit.CLUB, 2 + i)]
    }
    const jzCtx = (toClientView(s, HUMAN_PLAYER_ID) as any).pendingResponse?.context ?? {}
    const jzTargets = (jzCtx.optionTargetCandidates?.dismantle ?? []) as number[]
    check('矫诏：声明询问按牌名给出目标清单', jzTargets.length > 0, jzCtx.optionTargetCandidates)
    const jzTarget = jzTargets[0]
    s.generals[jzTarget].hand = [card('jz-t1', BasicCardName.DODGE, CardSuit.HEART, 6)]
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'dismantle', targetIndices: [jzTarget] } as any)
    check('矫诏：已点好目标就不再追问选目标',
        !s.pendingResponseQueue.some(q => pendingCtx(q).skillId === 'jiaozhao_virtual'), queue(s))
    const jzLog = s.log.slice(-2).map(l => l.text).join(' | ')
    check('矫诏：视为使用的【过河拆桥】落到点好的目标上',
        jzLog.includes('过河拆桥') && jzLog.includes(getGeneralById(s.generals[jzTarget].generalId)!.name),
        `${jzTarget}: ${jzLog}`)
}

{
    // 矫诏（司马懿-竞·非修改二）：展示的实体牌即使是【影】，声明【杀】后也应按声明牌结算
    const s = build(['simayi_jing', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1217)
    const jz = s.generals[3]
    s.activeGeneralIndex = 3
    s.turnPhase = TurnPhase.ACTION
    s.attackUsedThisTurn = 0
    jz.hand = [{ ...card('jz-shadow', BasicCardName.SHADOW, CardSuit.NONE, 1), isShadow: true }]
    jz.jiaozhaoCardId = 'jz-shadow'
    jz.jiaozhaoAs = 'attack'
    const shRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'jz-shadow', targetIndices: [2] } as any)
    check('矫诏：展示【影】声明【杀】不被「影没有效果」误拒',
        !(shRes && 'error' in shRes) && !jz.hand.some((c: any) => c.id === 'jz-shadow')
        && s.pendingResponseQueue.some((p: any) => p.type === ResponseType.DODGE),
        shRes ?? `${jz.hand.map((c: any) => c.name)} / ${queue(s)}`)
}

{
    // 赏誉：开局取出并标记一张【杀】，交由许靖选择给谁
    const s = build(['xujing_sp', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1601)
    s.turnSerial = 1601
    s.deck = [
        card('sy-peach', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('sy-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('sy-d1', BasicCardName.DODGE, CardSuit.DIAMOND, 2),
    ]
    const xs = s.generals[3]
    xs.hand = []
    initXujingShangyuState(s)
    check('赏誉：游戏开始时取出并标记一张【杀】',
        s.shangyuCardId === 'sy-slash' && xs.hand.some((c) => c.id === 'sy-slash'),
        `${s.shangyuCardId}/${xs.hand.map((c) => c.id)}`)
    check('赏誉：询问交给一名角色', !!findPending(s, 'xujing_sp_shangyu_target'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('赏誉：标记的【杀】交到选定角色手上',
        s.generals[0].hand.some((c) => c.id === 'sy-slash') && !xs.hand.some((c) => c.id === 'sy-slash'),
        s.generals[0].hand.map((c) => c.id))
}

{
    // 赏誉①：标记的【杀】造成伤害后，许靖与使用者各摸一张牌
    const s = build(['xujing_sp', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1602)
    s.turnSerial = 1602
    const xs = s.generals[3]
    const atk = s.generals[0]
    const victim = s.generals[1]
    xs.hand = []
    atk.hand = []
    s.deck = [
        card('sy2-d1', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('sy2-d2', BasicCardName.PEACH, CardSuit.HEART, 4),
    ]
    // 标记的是【杀】，需要真实造成伤害：用【决斗】牌名挂同一牌 id 也能命中判定
    s.shangyuCardId = 'sy2-slash'
    s.shangyuTurn = 1602
    dealDamage(s, atk, victim, 1, 'sy2-slash')
    check('赏誉①：标记的【杀】造成伤害后双方各摸一张',
        xs.hand.length === 1 && atk.hand.length === 1,
        `${xs.hand.length}/${atk.hand.length}`)
    // 同一张牌对第二个目标再造成伤害，仍各摸一张（文本未限一次）
    s.deck.push(
        card('sy2-d3', BasicCardName.PEACH, CardSuit.HEART, 5),
        card('sy2-d4', BasicCardName.PEACH, CardSuit.HEART, 6),
    )
    dealDamage(s, atk, s.generals[2], 1, 'sy2-slash')
    check('赏誉①：下一次伤害同样各摸一张', xs.hand.length === 2 && atk.hand.length === 2,
        `${xs.hand.length}/${atk.hand.length}`)
}

{
    // 赏誉②：标记的【杀】进入弃牌堆后，交给本回合未以此法获得过它的角色
    const s = build(['xujing_sp', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1603)
    s.turnSerial = 1603
    const xs = s.generals[3]
    for (const g of s.generals) g.hand = []
    s.shangyuCardId = 'sy3-slash'
    s.shangyuTurn = 1603
    s.shangyuRecipients = [3]
    s.discard = [card('sy3-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    maybeXujingShangyuPass(s)
    const holder = s.generals.findIndex((g) => g.hand.some((c) => c.id === 'sy3-slash'))
    check('赏誉②：进入弃牌堆后交给本回合未拿到过的角色',
        holder >= 0 && holder !== 3 && !s.discard.some((c) => c.id === 'sy3-slash'),
        `${holder}/${queue(s)}`)
    s.shangyuRecipients = s.generals.map((_, i) => i)
    s.discard.push(card('sy3-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7))
    maybeXujingShangyuPass(s)
    check('赏誉②：全部角色本回合都拿过时留在弃牌堆',
        s.discard.some((c) => c.id === 'sy3-slash'))
}

{
    // 才瑕：造成或受到伤害后摸至多 X 张（X 为游戏人数，至多 5），之后累计使用等量张牌前失效
    const s = build(['xujing_sp', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1604)
    s.turnSerial = 1604
    const xs = s.generals[3]
    const atk = s.generals[0]
    xs.hand = []
    s.deck = Array.from({ length: 8 }, (_, i) =>
        card('cx-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    dealDamage(s, atk, xs, 1)
    const ask = findPending(s, 'xujing_sp_caixia')
    const opts = ((ask ? pendingCtx(ask).options : []) as { action: string }[] | undefined) ?? []
    check('才瑕：受到伤害后询问摸牌张数（至多 5 张 + 不发动）',
        !!ask && opts.length === 6 && opts[0].action === '1' && opts[5].action === 'decline',
        `${queue(s)}/${opts.map((o) => o.action)}`)
    handleRespond(s, HUMAN_PLAYER_ID, { action: '2' } as any)
    check('才瑕：摸两张后进入累计用牌倒计时',
        xs.hand.length === 2 && xs.caixiaRemaining === 2,
        `${xs.hand.length}/${xs.caixiaRemaining}`)
    maybeXujingSpCaixia(s, xs)
    check('才瑕：失效期间不再询问', !findPending(s, 'xujing_sp_caixia'), queue(s))
    noteXujingSpCaixiaCardUsed(xs)
    noteXujingSpCaixiaCardUsed(xs)
    check('才瑕：累计用满等量张牌后恢复', xs.caixiaRemaining === 0, xs.caixiaRemaining)
}

{
    // 赏誉在斗地主开局：与藏拙一样是开局询问，队列能逐条清空
    const st = createLandlordMatch('landlord', 4300, false)
    const defs = ['xujing_sp', 'sunjian_shan', 'zhujun'].map((id) => getGeneralById(id)!)
    st.landlordPick!.pools = defs.map((def) => [def])
    st.landlordPick!.picked = defs.map((def) => def.id)
    setupLandlordPlay(st)
    check('赏誉：斗地主开局询问交给谁',
        !!st.pendingResponseQueue.find((q) => pendingCtx(q).skillId === 'xujing_sp_shangyu_target'),
        queue(st))
    for (let i = 0; i < 60 && st.pendingResponseQueue.length > 0; i++) {
        const head = st.pendingResponseQueue[0]
        const responder = st.generals[head.targetGeneralIndex]
        const res = handleRespond(st, responder.playerId, { action: 'decline' } as any)
        if (res && 'error' in res) break
    }
    check('赏誉：开局询问队列可以清空', st.pendingResponseQueue.length === 0, queue(st))
    check('赏誉：放弃选人时标记的【杀】留在许靖手里',
        !!st.shangyuCardId
        && st.generals.some((g) => g.generalId === 'xujing_sp' && g.hand.some((c) => c.id === st.shangyuCardId)),
        st.shangyuCardId)
}

console.log('[技能实现：羊徽瑜 / 奋剑 / 董承]')
{
    // 定义与池
    const yhDef = getGeneralById('yanghuiyu')!
    check('羊徽瑜：3 体力、弘仪 + 劝封',
        yhDef.maxHp === 3 && yhDef.gender === 'female'
        && yhDef.skills.map((s) => s.name).join('/') === '弘仪/劝封',
        yhDef.skills.map((s) => s.name))
    check('羊徽瑜：劝封是限定技', yhDef.skills.find((s) => s.name === '劝封')?.type === SkillType.LIMITED,
        yhDef.skills.find((s) => s.name === '劝封')?.type)
    check('羊徽瑜：加入乱斗池', BRAWL_POOL_IDS.includes('yanghuiyu'))
    check('羊徽瑜：原画映射', GENERAL_IMAGE['yanghuiyu'] === '/generals/yanghuiyu.webp',
        GENERAL_IMAGE['yanghuiyu'])
    check('董承：体力上限 4', getGeneralById('dongcheng')!.maxHp === 4, getGeneralById('dongcheng')!.maxHp)
}

{
    // 弘仪：出牌阶段限一次，标记其他角色；黑色判定令伤害-1
    const s = build(['yanghuiyu', 'zhangfei', 'huatuo'], ['sunquan', 'huatuo', 'zhenji'], 1701)
    s.turnSerial = 1701
    s.pendingResponseQueue = []
    const yh = s.generals[3]
    const foe = s.generals[0]
    const victim = s.generals[4]
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'yanghuiyu_hongyi', targetIndices: [0] } as any)
    check('弘仪：可标记一名其他角色', !(res && 'error' in res), res)
    check('弘仪：标记记在造成伤害的角色身上', foe.hongyiOwnerIndex === 3, foe.hongyiOwnerIndex)
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'yanghuiyu_hongyi', targetIndices: [4] } as any)
    check('弘仪：出牌阶段限一次', !!(again && 'error' in again), again)
    clearHongyiMarksOf(s, 3)
    foe.hongyiOwnerIndex = 3
    s.deck = [
        card('hy-b1', BasicCardName.PEACH, CardSuit.SPADE, 5),
        card('hy-b2', BasicCardName.PEACH, CardSuit.CLUB, 6),
    ]
    const hpBefore = victim.hp
    dealDamage(s, foe, victim, 2)
    check('弘仪：判定黑色此伤害-1', victim.hp === hpBefore - 1, `${hpBefore}→${victim.hp}`)
    check('弘仪：判定牌进入弃牌堆', s.discard.some((c) => c.id === 'hy-b1'), s.discard.map((c) => c.id))
}

{
    // 弘仪：红色判定令受伤角色摸一张牌，伤害照常
    const s = build(['yanghuiyu', 'zhangfei', 'huatuo'], ['sunquan', 'huatuo', 'zhenji'], 1702)
    s.turnSerial = 1702
    s.pendingResponseQueue = []
    const foe = s.generals[0]
    const victim = s.generals[4]
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'yanghuiyu_hongyi', targetIndices: [0] } as any)
    s.deck = [
        card('hy-r1', BasicCardName.PEACH, CardSuit.HEART, 7),
        card('hy-r2', BasicCardName.DODGE, CardSuit.DIAMOND, 8),
    ]
    const hpBefore = victim.hp
    const handBefore = victim.hand.length
    dealDamage(s, foe, victim, 2)
    check('弘仪：判定红色受伤角色摸一张牌',
        victim.hand.length === handBefore + 1, `${handBefore}→${victim.hand.length}`)
    check('弘仪：判定红色伤害不减少', victim.hp === hpBefore - 2, `${hpBefore}→${victim.hp}`)
    check('弘仪：标记在自己的回合开始时到期', clearHongyiMarksOf(s, 3) === 1 && foe.hongyiOwnerIndex === undefined,
        foe.hongyiOwnerIndex)
}

{
    // 劝封①：其他角色死亡后失去弘仪、获得其技能，加 1 点体力上限并回复 1 点体力
    const s = build(['yanghuiyu', 'sunquan', 'huatuo'], ['liubei', 'huatuo', 'zhenji'], 1703)
    s.turnSerial = 1703
    s.pendingResponseQueue = []
    const yh = s.generals[3]
    const dead = s.generals[5]
    yh.hp = 2
    const maxBefore = yh.maxHp
    handleDeath(s, null, dead)
    check('劝封①：死亡结算先询问是否发动',
        !!findPending(s, 'yanghuiyu_quanfeng_death') && generalHasSkill(yh, 'yanghuiyu_hongyi'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('劝封①：失去【弘仪】',
        !generalHasSkill(yh, 'yanghuiyu_hongyi') && (yh.lostSkills ?? []).includes('yanghuiyu_hongyi'),
        yh.lostSkills)
    const deadSkills = (getGeneralById(dead.generalId)?.skills ?? []).map((sk) => sk.id)
    check('劝封①：获得死亡角色的武将牌上的技能',
        deadSkills.length > 0 && deadSkills.every((id) => generalHasSkill(yh, id)),
        { deadSkills, acquired: yh.acquiredSkills })
    check('劝封①：加 1 点体力上限并回复 1 点体力',
        yh.maxHp === maxBefore + 1 && yh.hp === 3, `${yh.hp}/${yh.maxHp}`)
    check('劝封①：限定技记为已使用', yh.usedLimitedSkills.includes('yanghuiyu_quanfeng'))
}

{
    // 劝封②：濒死时加 2 点体力上限并回复 4 点体力
    const s = build(['yanghuiyu', 'sunquan', 'huatuo'], ['huatuo', 'zhenji', 'sunquan'], 1704)
    s.turnSerial = 1704
    s.pendingResponseQueue = []
    const yh = s.generals[3]
    yh.hp = 0
    const maxBefore = yh.maxHp
    enterDyingState(s, null, yh)
    const ask = findPending(s, 'yanghuiyu_quanfeng')
    check('劝封②：濒死时提供发动窗口', !!ask && s.pendingResponseQueue[0] === ask, queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('劝封②：加 2 点体力上限并回复 4 点体力',
        yh.maxHp === maxBefore + 2 && yh.hp === 4, `${yh.hp}/${yh.maxHp}`)
    check('劝封②：救活后清掉其他救援询问',
        !s.pendingResponseQueue.some((p) => p.type === ResponseType.PEACH_SAVE_ASK), queue(s))
    check('劝封②：限定技记为已使用', yh.usedLimitedSkills.includes('yanghuiyu_quanfeng'))
}

{
    // 奋剑：视为使用的【杀】不计入出杀次数
    const s = build(['chentai_zu', 'huatuo', 'sunquan'], ['caocao', 'guojia', 'zhenji'], 1705)
    s.turnSerial = 1705
    s.pendingResponseQueue = []
    s.generals[4].hand = []
    const before = s.attackUsedThisTurn
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'chentai_zu_fenjian', targetIndices: [4] } as any)
    check('奋剑：可发起', !(res && 'error' in res), res)
    const choice = findPending(s, 'chentai_zu_fenjian_choice')
    const options = ((choice ? pendingCtx(choice).options : []) as { action: string }[] | undefined) ?? []
    check('奋剑：提供攻击范围比较项', options.length > 0, queue(s))
    if (choice) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: options[0].action } as any)
        check('奋剑：视为使用的【杀】不计入次数',
            s.attackUsedThisTurn === before, `${before}→${s.attackUsedThisTurn}`)
    }
}

console.log('[技能实现：王元姬 / SP赵云体力 / 三陈 / 戮连]')
{
    const wyjDef = getGeneralById('wangyuanji')!
    check('王元姬：3 体力女，识预 + 率俭',
        wyjDef.maxHp === 3 && wyjDef.gender === 'female'
        && wyjDef.skills.map((s) => s.name).join('/') === '识预/率俭',
        wyjDef.skills.map((s) => s.name))
    check('王元姬：加入乱斗池 / 流派 / 定位 / 原画',
        BRAWL_POOL_IDS.includes('wangyuanji')
        && positionRoleOf('wangyuanji').role === 'control'
        && GENERAL_IMAGE['wangyuanji'] === '/generals/wangyuanji.webp',
        `${positionRoleOf('wangyuanji').role}/${GENERAL_IMAGE['wangyuanji']}`)
    check('SP赵云：体力上限 4', getGeneralById('zhaoyun_sp')!.maxHp === 4,
        getGeneralById('zhaoyun_sp')!.maxHp)
    check('三陈：类别均不同时“视为未发动”',
        getSkillDefById('duyu_sanchen')!.description.includes('本技能视为未发动'))
    check('戮连：文本按“类别的最后一张牌 + 乘势”重述',
        getSkillDefById('sunchen_shi_lulian')!.description.includes('手牌中某种类别的最后一张牌')
        && getSkillDefById('sunchen_shi_lulian')!.description.includes('乘势'))
}

{
    // 识预：三项猜测 → 回合结束时获得猜对张牌、防止下一次伤害、双方互打猜错次数
    const s = build(['wangyuanji', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1801)
    s.turnSerial = 1801
    s.roundSerial = 5
    s.pendingResponseQueue = []
    const wyj = s.generals[3]
    const foe = s.generals[0]
    wyj.hand = []
    foe.hand = [
        card('sy-a', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('sy-b', BasicCardName.DODGE, CardSuit.HEART, 4),
        card('sy-c', TrickCardName.DISMANTLE, CardSuit.SPADE, 5, CardCategory.TRICK,
            { trickType: TrickType.INSTANT }),
    ]
    maybeWangyuanjiShiyuTurnStart(s, foe)
    check('识预：其他角色的回合开始时询问第一项', !!findPending(s, 'wangyuanji_shiyu_1'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
    check('识预：逐项推进到第二项', !!findPending(s, 'wangyuanji_shiyu_2'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
    check('识预：逐项推进到第三项', !!findPending(s, 'wangyuanji_shiyu_3'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
    check('识预：记下三项猜测（基本/锦囊/装备均押“有”）',
        wyj.shiyuUsedCount === 1
        && JSON.stringify(foe.wangyuanji_shiyu_guesses) === JSON.stringify(['yes', 'yes', 'yes']),
        `${wyj.shiyuUsedCount}/${JSON.stringify(foe.wangyuanji_shiyu_guesses)}`)
    foe.shiyuUsedCategories = ['basic', 'trick']
    s.activeGeneralIndex = 0
    const foeHpBefore = foe.hp
    const wyjHpBefore = wyj.hp
    const queued = resolveWangyuanjiShiyuAtTurnEnd(s)
    check('识预：获得牌由王元姬盲选（压出取牌询问）', queued && !!findPending(s, 'wangyuanji_shiyu_pick'),
        queue(s))
    const blindAsk = findPending(s, 'wangyuanji_shiyu_pick')
    const blindOptions = ((blindAsk ? pendingCtx(blindAsk).options : []) as { action: string; label: string }[] | undefined) ?? []
    check('识预：盲选只给位置、不暴露牌面',
        blindOptions.length === 3 && blindOptions.every((o) => o.action.startsWith('pick:')
            && o.label.includes('未知') && !/[♠♥♣♦]/.test(o.label)),
        blindOptions.map((o) => o.label))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'pick:0' } as any)
    check('识预：第一张取出后继续询问', !!findPending(s, 'wangyuanji_shiyu_pick'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'pick:0' } as any)
    check('识预：猜对 2 项取走其 2 张牌',
        wyj.hand.length === 2 && foe.hand.length === 1,
        `${wyj.hand.map((c) => c.id)} / ${foe.hand.map((c) => c.id)}`)
    check('识预：防止标记先于互伤挂上并被那次伤害用掉',
        s.log.some((l) => l.text.includes('【识预】防止了'))
        && s.log.some((l) => l.text.includes('防止其本轮下一次')),
        s.log.slice(-4).map((l) => l.text))
    check('识预：防止标记先于互伤生效，王元姬不吃猜错伤害',
        wyj.hp === wyjHpBefore && foe.hp === foeHpBefore - 1 && foe.shiyuGuardOwner === undefined,
        `${wyj.hp}/${foe.hp}/${foe.shiyuGuardOwner}`)
    // 防止标记已被上面那次互伤用掉，之后的伤害照常
    dealDamage(s, foe, wyj, 1)
    check('识预：防止只挡一次，之后的伤害照常', wyj.hp === wyjHpBefore - 1, wyj.hp)
}

{
    // 识预：三项全中 → 本轮上限+1
    const s = build(['wangyuanji', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1802)
    s.turnSerial = 1802
    s.roundSerial = 6
    s.pendingResponseQueue = []
    const wyj = s.generals[3]
    const foe = s.generals[0]
    for (const g of s.generals) g.hand = []
    maybeWangyuanjiShiyuTurnStart(s, foe)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'yes' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'no' } as any)
    foe.shiyuUsedCategories = ['basic', 'trick']
    s.activeGeneralIndex = 0
    resolveWangyuanjiShiyuAtTurnEnd(s)
    check('识预：均猜对时本轮次数上限+1',
        shiyuLimitThisRound(wyj, s) === 2 && (wyj.shiyuBonus ?? 0) === 1,
        `${shiyuLimitThisRound(wyj, s)}/${wyj.shiyuBonus}`)
    check('识预：均猜对不造成伤害', wyj.hp === wyj.maxHp && foe.hp === foe.maxHp,
        `${wyj.hp}/${foe.hp}`)
}

{
    // 率俭：手牌区弃至不为最多，然后令一名角色摸等量张
    const s = build(['wangyuanji', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1803)
    s.turnSerial = 1803
    s.pendingResponseQueue = []
    const wyj = s.generals[3]
    const rich = s.generals[0]
    for (const g of s.generals) g.hand = []
    rich.hand = Array.from({ length: 4 }, (_, i) =>
        card('sj-r' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    wyj.hand = [card('sj-w', BasicCardName.DODGE, CardSuit.DIAMOND, 2)]
    s.generals[1].hand = [card('sj-x', BasicCardName.DODGE, CardSuit.DIAMOND, 7)]
    s.deck = Array.from({ length: 6 }, (_, i) =>
        card('sj-d' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 3))
    const res = maybeWangyuanjiShuaijian(s, wyj, 'start')
    check('率俭：回合开始可发动', res && !!findPending(s, 'wangyuanji_shuaijian'), queue(s))
    const mode = findPending(s, 'wangyuanji_shuaijian')
    const modeOptions = ((mode ? pendingCtx(mode).options : []) as { action: string }[] | undefined) ?? []
    check('率俭：提供手牌区选项', modeOptions.some((o) => o.action === 'hand'),
        modeOptions.map((o) => o.action))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand' } as any)
    // 只有 rich 是全场手牌最多（4 张），直接进入受益者询问
    check('率俭：目标弃至不再多于其他人（4 → 1）',
        rich.hand.length === 1, rich.hand.length)
    const reward = findPending(s, 'wangyuanji_shuaijian_draw')
    check('率俭：询问令谁摸等量张牌', !!reward
        && (pendingCtx(reward).wangyuanji_shuaijian_discardCount as number) === 3, queue(s))
    if (reward) {
        handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 3 } as any)
        check('率俭：受益者摸弃置数张牌', wyj.hand.length === 4, wyj.hand.length)
    }
}

{
    // 三陈：类别均不同 → 视为未发动（可再次发动），且本阶段不能再选该目标
    const s = build(['sunquan', 'zhenji', 'huatuo'], ['duyu', 'caocao', 'guojia'], 1804)
    s.turnSerial = 1804
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    const dy = s.generals[0]
    const tgt = s.generals[3]
    s.activeGeneralIndex = 0
    dy.hand = [card('sc-a', BasicCardName.PEACH, CardSuit.HEART, 2)]
    tgt.hand = [
        card('sc-b', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('sc-t', TrickCardName.DISMANTLE, CardSuit.SPADE, 4, CardCategory.TRICK,
            { trickType: TrickType.INSTANT }),
        card('sc-e', EquipmentCardName.KYLIN_BOW, CardSuit.DIAMOND, 5, CardCategory.EQUIPMENT,
            { equipSlot: EquipSlot.WEAPON, attackRange: 5 }),
        card('sc-x', BasicCardName.DODGE, CardSuit.CLUB, 6),
    ]
    s.deck = [card('sc-d', BasicCardName.PEACH, CardSuit.HEART, 9)]
    const first = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'duyu_sanchen', targetIndices: [3] } as any)
    check('三陈：可发动', !(first && 'error' in first), first)
    const pick = s.pendingResponseQueue.find((p) => p.type === ResponseType.SKILL_PICK_CARD
        && pendingCtx(p).skillId === 'duyu_sanchen_discard')
    if (pick) {
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['sc-b', 'sc-t', 'sc-e'] } as any)
        check('三陈：类别均不同 → 次数视为未发动',
            (dy.sanchenUsed ?? 0) === 0 && (dy.sanchenForbidden ?? []).includes(3),
            `${dy.sanchenUsed}/${dy.sanchenForbidden}`)
        const again = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'duyu_sanchen', targetIndices: [4] } as any)
        check('三陈：视为未发动后本阶段可再次发动（换目标）',
            !(again && 'error' in again), again)
        const blocked = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'duyu_sanchen', targetIndices: [3] } as any)
        check('三陈：本阶段不能再选择该目标', !!(blocked && 'error' in blocked), blocked)
    }
}

{
    // 三陈：文本是「弃置三张牌」，装备区的牌也应在候选里（修复前只给手牌）
    const s = build(['sunquan', 'zhenji', 'huatuo'], ['duyu', 'caocao', 'guojia'], 1805)
    s.turnSerial = 1805
    s.pendingResponseQueue = []
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 0
    const dy = s.generals[0]
    const tgt = s.generals[3]
    dy.hand = [card('sc2-dy', BasicCardName.PEACH, CardSuit.HEART, 2)]
    tgt.hand = [
        card('sc2-a', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('sc2-b', BasicCardName.DODGE, CardSuit.CLUB, 6),
    ]
    tgt.equip[EquipSlot.ARMOR] = card('sc2-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    const use = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'duyu_sanchen', targetIndices: [3] } as any)
    check('三陈：可对装备区有牌的角色发动', !(use && 'error' in use), use)
    const pick2 = findPending(s, 'duyu_sanchen_discard')
    const scCands = pick2 ? ((pendingCtx(pick2).candidateCardIds as string[]) ?? []) : []
    check('三陈：弃牌候选含装备区的牌',
        !!pick2 && scCands.includes('sc2-armor') && pendingCtx(pick2).allowEquip === true,
        `${JSON.stringify(scCands)} allowEquip=${pick2 ? pendingCtx(pick2).allowEquip : 'no-pending'}`)
    if (pick2) {
        handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['sc2-a', 'sc2-b', 'sc2-armor'] } as any)
        check('三陈：可弃置装备区的牌',
            !tgt.equip[EquipSlot.ARMOR] && s.discard.some((c: any) => c.id === 'sc2-armor')
            && tgt.hand.length === 0,
            `armor=${tgt.equip[EquipSlot.ARMOR]?.id} hand=${tgt.hand.length}`)
    }
}

console.log('[闪朱儁：分敌展示手牌 / 拒降改为可选]')
{
    // 分敌：使用【杀】指定唯一目标后，询问是否展示其手牌，确认后进入选牌询问
    const s = build(['zhujun_shan', 'huatuo', 'sunquan'], ['zhenji', 'caocao', 'guojia'], 1961)
    s.turnSerial = 1961
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    const sj = s.generals[3]
    const victim = s.generals[0]
    sj.hand = [card('fd-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    sj.equip[EquipSlot.WEAPON] = card('fd-w', EquipmentCardName.KYLIN_BOW, CardSuit.DIAMOND, 5,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.WEAPON, attackRange: 5 })
    victim.hand = [
        card('fd-a', BasicCardName.PEACH, CardSuit.HEART, 3),
        card('fd-b', BasicCardName.PEACH, CardSuit.HEART, 6),
    ]
    const fdRes = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'fd-slash', targetIndices: [0] } as any)
    const fdAsk = findPending(s, 'zhujun_shan_fendi')
    check('分敌：使用【杀】后询问是否展示目标手牌', !!fdAsk, `${queue(s)} / res=${JSON.stringify(fdRes)}`)
    if (fdAsk) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const fdPick = findPending(s, 'zhujun_shan_fendi_pick')
        const fdCands = fdPick ? ((pendingCtx(fdPick).candidateCardIds as string[]) ?? []) : []
        check('分敌：选牌询问给出目标手牌的候选，并记录目标下标',
            !!fdPick && fdCands.length === 2 && pendingCtx(fdPick).zhujun_shan_fendi_targetIndex === 0,
            `queue=${queue(s)} cands=${fdCands.length} idx=${fdPick ? pendingCtx(fdPick).zhujun_shan_fendi_targetIndex : 'none'}`)
        if (fdPick) {
            const pk = handleRespond(s, HUMAN_PLAYER_ID, { cardIds: ['fd-a', 'fd-b'] } as any)
            // 展示询问先于【闪】，展示完再由目标决定是否响应
            const dg = handleRespond(s, AI_PLAYER_ID, { action: 'decline' } as any)
            check('分敌：此【杀】造成伤害后获得展示的牌',
                !(pk && 'error' in pk) && !(dg && 'error' in dg)
                && ['fd-a', 'fd-b'].every(id => sj.hand.some((c: any) => c.id === id))
                && !victim.hand.some((c: any) => ['fd-a', 'fd-b'].includes(c.id)),
                `pk=${JSON.stringify(pk)} dg=${JSON.stringify(dg)} 手牌=${sj.hand.map((c: any) => c.id)}/目标=${victim.hand.map((c: any) => c.id)}`)
        }
    }
}

{
    // 分敌只约束手牌：八卦阵不消耗手牌，「不能使用或打出手牌」不该拦住它
    const s = build(['zhujun_shan', 'huatuo', 'sunquan'], ['zhenji', 'caocao', 'guojia'], 1966)
    s.turnSerial = 1966
    const victim = s.generals[0]
    victim.hand = []
    victim.equip[EquipSlot.ARMOR] = card('fd-bg-armor', EquipmentCardName.EIGHT_TRIGRAMS, CardSuit.SPADE, 2,
        CardCategory.EQUIPMENT, { equipSlot: EquipSlot.ARMOR })
    const zbOwner = s.generals[3]
    zbOwner.fendiSlashId = 'fd-bg-atk'
    zbOwner.zhujun_shan_fendi_targetIndex = 0
    zbOwner.fendiCardIds = []
    s.deck = [card('fd-bg-d1', BasicCardName.ATTACK, CardSuit.SPADE, 9), card('fd-bg-d2', BasicCardName.DODGE, CardSuit.HEART, 8)]
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 0,
        context: {
            attackerGeneralIndex: 3,
            attackCard: card('fd-bg-atk', BasicCardName.ATTACK, CardSuit.SPADE, 6),
            dodgesReceived: 0,
            requiredDodges: 1,
        },
    } as any]
    const bgRes = handleRespond(s, AI_PLAYER_ID, { action: 'eight_trigrams' } as any)
    check('分敌：八卦阵判定不受「只能使用或打出手牌」限制',
        !(bgRes && 'error' in bgRes), `${JSON.stringify(bgRes)} ${queue(s)}`)
}

{
    // 对照：分敌期间真正交出一张没展示过的手牌，仍然要被拒
    const s = build(['zhujun_shan', 'huatuo', 'sunquan'], ['zhenji', 'caocao', 'guojia'], 1967)
    s.turnSerial = 1967
    const victim = s.generals[0]
    victim.hand = [card('fd-bg-hidden', BasicCardName.DODGE, CardSuit.HEART, 5)]
    const zbOwner = s.generals[3]
    zbOwner.fendiSlashId = 'fd-bg-atk2'
    zbOwner.zhujun_shan_fendi_targetIndex = 0
    zbOwner.fendiCardIds = []
    s.pendingResponseQueue = [{
        type: ResponseType.DODGE,
        targetGeneralIndex: 0,
        context: {
            attackerGeneralIndex: 3,
            attackCard: card('fd-bg-atk2', BasicCardName.ATTACK, CardSuit.SPADE, 6),
            dodgesReceived: 0,
            requiredDodges: 1,
        },
    } as any]
    const hiddenRes = handleRespond(s, AI_PLAYER_ID, { cardId: 'fd-bg-hidden' } as any)
    check('对照：分敌期间交未展示的手牌仍被拒',
        !!(hiddenRes && 'error' in hiddenRes), JSON.stringify(hiddenRes))
}

{
    // 拒降：获得牌后先询问，不再自动弃置
    const s = build(['zhujun_shan', 'huatuo', 'sunquan'], ['zhenji', 'caocao', 'guojia'], 1962)
    s.turnSerial = 1962
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    const sj2 = s.generals[3]
    sj2.hand = [card('jj-1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    maybeZhujunShanJujiang(s, sj2, [sj2.hand[0]])
    const jjAsk = findPending(s, 'zhujun_shan_jujiang')
    check('拒降：获得牌后询问是否弃置（不自动发动）',
        !!jjAsk && sj2.hand.some(c => c.id === 'jj-1') && (sj2.extraSlashCount ?? 0) === 0,
        queue(s))
    if (jjAsk) {
        handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
        const cur = s.generals[s.activeGeneralIndex]
        check('拒降：确认后弃置获得的牌，当前回合角色【杀】次数+1',
            sj2.hand.length === 0 && s.discard.some(c => c.id === 'jj-1')
            && (cur.extraSlashCount ?? 0) === 1,
            `${sj2.hand.length}/${cur.extraSlashCount}`)
    }
}

console.log('[技能实现：关银屏体力 / 界马谡散谣]')
{
    const gypDef = getGeneralById('guanyinping')!
    check('关银屏：体力上限 4、初始体力 3',
        gypDef.maxHp === 4 && gypDef.startingHp === 3, `${gypDef.maxHp}/${gypDef.startingHp}`)
    const gypInst = createGeneralInstance(gypDef, HUMAN_PLAYER_ID, Faction.WARM, SeatRole.FLANK_A)
    check('关银屏：开局体力按初始体力 3 结算', gypInst.hp === 3 && gypInst.maxHp === 4,
        `${gypInst.hp}/${gypInst.maxHp}`)
    const masuDef = getGeneralById('masu_jie')!
    check('界马谡：id 改名且旧 id 不再存在',
        masuDef.name === '界马谡' && getGeneralById('masu') === undefined)
    check('界马谡：加入乱斗池，散谣文本按新口径',
        BRAWL_POOL_IDS.includes('masu_jie') && !BRAWL_POOL_IDS.includes('masu')
        && getSkillDefById('masu_sanyao')!.description.includes('弃置若干张牌')
        && getSkillDefById('masu_sanyao')!.description.includes('体力值最大'),
        getSkillDefById('masu_sanyao')!.description)
}

{
    // 散谣：弃 2 张，对两名“体力值最大的其他角色”各 1 点伤害
    const s = build(['masu_jie', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1901)
    s.turnSerial = 1901
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    const my = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    const [a, b, c, d, e] = s.generals
    for (const g of s.generals) g.hand = []
    my.hand = [
        card('sy-1', BasicCardName.DODGE, CardSuit.HEART, 2),
        card('sy-2', BasicCardName.DODGE, CardSuit.HEART, 3),
        card('sy-3', BasicCardName.DODGE, CardSuit.HEART, 4),
    ]
    a.hp = 4
    b.hp = 4
    c.hp = 2
    d.hp = 2
    e.hp = 2
    const before = s.generals.map((g) => g.hp)
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'masu_sanyao', cardIds: ['sy-1', 'sy-2'] } as any)
    check('散谣：可弃任意张牌发动', !(res && 'error' in res), res)
    check('散谣：弃置所选张数',
        my.hand.length === 1 && ['sy-1', 'sy-2'].every((id) => s.discard.some((c: any) => c.id === id)),
        my.hand.map((c: any) => c.id))
    check('散谣：两名体力最高的其他角色各受 1 点伤害',
        a.hp === before[0] - 1 && b.hp === before[1] - 1
        && c.hp === before[2] && d.hp === before[3] && e.hp === before[4],
        s.generals.map((g) => g.hp))
    const again = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'masu_sanyao', cardIds: ['sy-3'] } as any)
    check('散谣：出牌阶段限一次', !!(again && 'error' in again), again)
}

{
    // 散谣：候选多于弃置张数时，由玩家挑选等量目标
    const s = build(['masu_jie', 'sunquan', 'zhenji'], ['caocao', 'huatuo', 'guojia'], 1902)
    s.turnSerial = 1902
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    const my = s.generals[3]
    s.activeGeneralIndex = 3
    s.activePlayerFaction = Faction.WARM
    for (const g of s.generals) g.hand = []
    my.hand = [card('sy2-1', BasicCardName.DODGE, CardSuit.CLUB, 5)]
    s.generals[0].hp = 3
    s.generals[1].hp = 3
    s.generals[2].hp = 3
    s.generals[4].hp = 1
    s.generals[5].hp = 1
    const hpBefore = s.generals.map((g) => g.hp)
    const res = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'masu_sanyao', cardIds: ['sy2-1'] } as any)
    check('散谣：候选多于弃置张数时询问选目标', !(res && 'error' in res)
        && !!findPending(s, 'masu_sanyao_target'), queue(s))
    const ask = findPending(s, 'masu_sanyao_target')
    const cands = ((ask ? pendingCtx(ask).candidateIndices : []) as number[]) ?? []
    check('散谣：候选只含体力值最高的其他角色',
        cands.length === 3 && cands.every((i) => i !== 3), cands)
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndices: [1] } as any)
    check('散谣：只对所选目标造成伤害',
        s.generals[1].hp === hpBefore[1] - 1
        && s.generals[0].hp === hpBefore[0] && s.generals[2].hp === hpBefore[2],
        s.generals.map((g) => g.hp))
}

console.log('[谋夏侯惇：刚烈 / 清俭]')
{
    // 刚烈①：弃置伤害来源的一张黑色牌后，追加对伤害来源造成1点伤害
    const s = build(['xiahoudun_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9401)
    const xd = s.generals[3]
    const src = s.generals[0]
    s.turnSerial = 310
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    xd.hand = [card('gm1', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    src.hand = [card('gm2', BasicCardName.DODGE, CardSuit.CLUB, 2)]
    src.hp = 4
    dealDamage(s, src, xd, 1)
    const gmAsk = findPending(s, 'xiahoudun_mou_ganglie')
    check('刚烈（谋）：受伤后询问，提供两项选择',
        !!gmAsk && ((pendingCtx(gmAsk).options as any[]) ?? []).filter((o: any) => o.action !== 'decline').length === 2,
        queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'ganglie_mou_option1' } as any)
    check('刚烈（谋）：选项1先选弃谁的牌',
        !!findPending(s, 'xiahoudun_mou_ganglie_role'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { targetIndex: 0 } as any)
    check('刚烈（谋）：选中来源后进入选牌',
        !!findPending(s, 'xiahoudun_mou_ganglie'), queue(s))
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hand', cardId: 'gm2' } as any)
    check('刚烈（谋）：弃置黑色牌后追加1点伤害',
        src.hp === 3 && s.discard.some((c: any) => c.id === 'gm2'),
        `${src.hp}/${s.discard.map((c: any) => c.id)}`)
}

{
    // 刚烈②：选项2造成伤害后，手牌数相同则再执行选项1
    const s = build(['xiahoudun_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9402)
    const xd = s.generals[3]
    const src = s.generals[0]
    s.turnSerial = 311
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    xd.hand = [card('gm3', BasicCardName.ATTACK, CardSuit.SPADE, 6)]
    src.hand = [card('gm4', BasicCardName.DODGE, CardSuit.HEART, 3)]
    src.hp = 4
    dealDamage(s, src, xd, 1)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'ganglie_mou_option2' } as any)
    check('刚烈（谋）：选项2造成1点伤害，手牌数相同则再执行选项1',
        src.hp === 3 && !!findPending(s, 'xiahoudun_mou_ganglie_role'),
        `${src.hp} ${queue(s)}`)
}

{
    // 清俭：单张牌被弃置后令其收回，夏侯惇摸一张；每轮每名角色限一次
    const s = build(['xiahoudun_mou', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9403)
    const xd = s.generals[3]
    const victim = s.generals[0]
    s.roundSerial = 5
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 6 }, (_, i) => card('qjd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    victim.hand = []
    const qj1 = card('qj1', BasicCardName.ATTACK, CardSuit.SPADE, 7)
    s.discard.push(qj1)
    maybeZongxuan(s, victim, [qj1])
    check('清俭：仅一张牌被弃置后询问', !!findPending(s, 'xiahoudun_mou_qingjian'), queue(s))
    const handBefore = xd.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm' } as any)
    check('清俭：被弃者收回此牌，夏侯惇摸一张',
        victim.hand.some((c: any) => c.id === 'qj1') && xd.hand.length === handBefore + 1
        && !s.discard.some((c: any) => c.id === 'qj1'),
        `${victim.hand.map((c: any) => c.id)}/${xd.hand.length}`)
    const qj2 = card('qj2', BasicCardName.DODGE, CardSuit.CLUB, 3)
    s.discard.push(qj2)
    maybeZongxuan(s, victim, [qj2])
    check('清俭：每轮每名角色限一次',
        !findPending(s, 'xiahoudun_mou_qingjian'), queue(s))
    const qj3 = card('qj3', BasicCardName.DODGE, CardSuit.DIAMOND, 4)
    const qj4 = card('qj4', BasicCardName.PEACH, CardSuit.HEART, 8)
    s.generals[1].hand = []
    s.discard.push(qj3, qj4)
    maybeZongxuan(s, s.generals[1], [qj3, qj4])
    check('清俭：一次弃置多张不触发',
        !findPending(s, 'xiahoudun_mou_qingjian'), queue(s))
}

console.log('[扫奸 / 佐练 / 伪溃：阶段额度与结算]')
{
    // 夹具约定：build(humanIds, aiIds) 把第二个参数放在 0..2 号位（playerId=ai）、
    // 第一个参数放在 3..5 号位（playerId=human）。扫奸的指定权在发动者手里，发动者放 0 号位。
    const s = build(['sunquan', 'guojia', 'zhenji'], ['yangqiu', 'caocao', 'huatuo'], 9601)
    const yq = s.generals[0]
    const victim = s.generals[1]
    s.turnSerial = 610
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = []
    victim.hand = ['a', 'b', 'c', 'd', 'e', 'f']
        .map((id, i) => card('sj' + id, BasicCardName.DODGE, CardSuit.CLUB, i + 2))
    const sjUse = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'yangqiu_saojian', targetIndices: [1] } as any)
    const sjPick = findPending(s, 'yangqiu_saojian_pick')
    const sjCands = sjPick ? ((pendingCtx(sjPick).candidateCardIds as string[]) ?? []) : []
    check('扫奸：观看目标手牌，候选按手牌顺序给出并记下目标下标',
        !sjUse?.error && !!sjPick && sjCands.length === 6
        && (pendingCtx(sjPick!) as any).yangqiu_saojian_targetIndex === 1 && yq.saojianUsed === true,
        `err=${sjUse?.error} queue=${queue(s)} cands=${sjCands.join(',')}`)
    // 观看手牌：客户端里别人的手牌是脱敏的（只留张数），被观看的这几张必须随询问下发，
    // 否则界面上只有「选择一张牌」而没有牌可点——扫奸就是这样卡住的
    const sjWatchers = sjPick ? ((pendingCtx(sjPick) as any).watchHandCards as { id: string }[] | undefined) : undefined
    check('扫奸：被观看的整手牌随询问下发（watchHandCards / watchHandOwnerIndex）',
        !!sjWatchers && sjWatchers.map((c) => c.id).join(',') === victim.hand.map((c: any) => c.id).join(',')
        && (pendingCtx(sjPick!) as any).watchHandOwnerIndex === 1,
        `watch=${sjWatchers?.map((c) => c.id).join(',')} owner=${(pendingCtx(sjPick ?? ({} as any)) as any).watchHandOwnerIndex}`)
    // 指定第 2 张（下标 1）→ 从手牌[0] 起弃到这张，共弃 2 张
    handleRespond(s, AI_PLAYER_ID, { cardIds: [sjCands[1]] } as any)
    check('扫奸：指定第 2 张，目标从手牌顶弃到这张，共弃 2 张',
        victim.hand.map((c: any) => c.id).join(',') === 'sjc,sjd,sje,sjf'
        && s.discard.filter((c: any) => c.id.startsWith('sj')).length === 2,
        `hand=${victim.hand.map((c: any) => c.id)} disc=${s.discard.filter((c: any) => c.id.startsWith('sj')).length}`)
    // 封顶五张：手牌 6 张时指定最后一张，只弃 5 张
    const s2 = build(['sunquan', 'guojia', 'zhenji'], ['yangqiu', 'caocao', 'huatuo'], 9602)
    const yq2 = s2.generals[0]
    const victim2 = s2.generals[1]
    s2.turnSerial = 611
    s2.activeGeneralIndex = 0
    s2.turnPhase = TurnPhase.ACTION
    s2.pendingResponseQueue = []
    s2.deck = []
    victim2.hand = ['a', 'b', 'c', 'd', 'e', 'f']
        .map((id, i) => card('sk' + id, BasicCardName.DODGE, CardSuit.CLUB, i + 2))
    handleUseSkill(s2, AI_PLAYER_ID, { skillId: 'yangqiu_saojian', targetIndices: [1] } as any)
    const skPick = findPending(s2, 'yangqiu_saojian_pick')
    const skCands = skPick ? ((pendingCtx(skPick).candidateCardIds as string[]) ?? []) : []
    handleRespond(s2, AI_PLAYER_ID, { cardIds: [skCands[5]] } as any)
    check('扫奸：指定最后一张时封顶弃 5 张，目标手牌见底只剩 1 张',
        victim2.hand.map((c: any) => c.id).join(',') === 'skf'
        && s2.discard.filter((c: any) => c.id.startsWith('sk')).length === 5,
        `hand=${victim2.hand.map((c: any) => c.id)} disc=${s2.discard.filter((c: any) => c.id.startsWith('sk')).length}`)
    // 阶段额度：出牌阶段限一次，进入新的出牌阶段必须复位（原来 saojianUsed 整局不清）
    beginActionPhase(s2, yq2)
    check('扫奸：进入新的出牌阶段后额度复位', yq2.saojianUsed === false, `saojianUsed=${yq2.saojianUsed}`)
    s2.pendingResponseQueue = []
    s2.activeGeneralIndex = 0
    s2.generals[2].hand = [card('sx1', BasicCardName.DODGE, CardSuit.HEART, 5)]
    const sjAgain = handleUseSkill(s2, AI_PLAYER_ID, { skillId: 'yangqiu_saojian', targetIndices: [2] } as any)
    check('扫奸：同一回合的第二个出牌阶段可以再发动一次',
        !sjAgain?.error && !!findPending(s2, 'yangqiu_saojian_pick'), `err=${sjAgain?.error} queue=${queue(s2)}`)
}
{
    // 佐练（蔡瑁）：额度同样是「每个出牌阶段」，重置点从回合开始挪到出牌阶段入口
    const s = build(['caimao', 'sunquan', 'huatuo'], ['caocao', 'guojia', 'zhenji'], 9603)
    const cm = s.generals[3]
    s.turnSerial = 612
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    cm.zuolianUsesPhase = 1
    beginActionPhase(s, cm)
    check('佐练：额度按出牌阶段重置，不再跟着整回合走', (cm.zuolianUsesPhase ?? 0) === 0, `uses=${cm.zuolianUsesPhase}`)
}
{
    // 伪溃（SP曹仁）：失去 1 点体力，观看并可以获得目标手牌中的任意一张，然后视为对其使用【杀】
    const s = build(['sunquan', 'guojia', 'zhenji'], ['caoren_sp', 'caocao', 'huatuo'], 9604)
    const cr = s.generals[0]
    const victim = s.generals[1]
    s.turnSerial = 613
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = []
    victim.hand = [
        card('wka', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('wkb', BasicCardName.PEACH, CardSuit.HEART, 3),
    ]
    const hpBefore = cr.hp
    const wkUse = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'caoren_weikui', targetIndices: [1] } as any)
    const wkPick = findPending(s, 'caoren_weikui_pick')
    check('伪溃：失去 1 点体力并询问获得目标一张手牌',
        !wkUse?.error && cr.hp === hpBefore - 1 && !!wkPick
        && (pendingCtx(wkPick!) as any).caoren_weikui_targetIndex === 1,
        `err=${wkUse?.error} hp=${cr.hp} queue=${queue(s)}`)
    handleRespond(s, AI_PLAYER_ID, { cardIds: ['wkb'] } as any)
    check('伪溃：获得指定的那张牌，随后视为对其使用【杀】',
        victim.hand.map((c: any) => c.id).join(',') === 'wka'
        && cr.hand.some((c: any) => c.id === 'wkb')
        && !s.discard.some((c: any) => c.id === 'wkb')
        && s.pendingResponseQueue.some((q: any) => q.type === ResponseType.DODGE),
        `hand=${victim.hand.map((c: any) => c.id)} cr=${cr.hand.map((c: any) => c.id)} queue=${queue(s)}`)
}
console.log('[孤城 / 周旋：阶段额度与结算]')
{
    // 孤城（族陆康）：出牌阶段限一次 + X 按「本阶段拼点次数」。
    // 修复前 guchengPhaseKey 全仓只读不写（限一次形同虚设），guchengCount 也从不清零，
    // 于是 X 会一路累积成整局的拼点总数，X==1 的奖励只在开局第一次拼点出现。
    const s = build(['sunquan', 'guojia', 'zhenji'], ['lukang_zu', 'caocao', 'huatuo'], 9701)
    const lk = s.generals[0]
    s.turnSerial = 700
    s.actionPhaseSerial = 0
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 10 }, (_, i) => card('gkd' + i, BasicCardName.PEACH, CardSuit.HEART, (i % 9) + 1))
    for (const g of s.generals) g.hand = []
    lk.hand = [card('gk-a', BasicCardName.ATTACK, CardSuit.SPADE, 1)]
    s.generals[1].hand = [card('gk-b', BasicCardName.DODGE, CardSuit.HEART, 9)]
    const use1 = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'lukang_zu_gucheng' } as any)
    check('孤城：发动后落到选目标询问，并记下本阶段已发动',
        !(use1 && 'error' in use1) && !!findPending(s, 'lukang_zu_gucheng_target')
        && lk.guchengPhaseKey === currentPhaseKey(s),
        `err=${(use1 as any)?.error} queue=${queue(s)} key=${lk.guchengPhaseKey}`)
    s.pendingResponseQueue = []
    const use2 = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'lukang_zu_gucheng' } as any)
    check('孤城：同一出牌阶段第二次发动被拒',
        !!use2 && String((use2 as any).error).includes('已发动过'), JSON.stringify(use2))
    // 新的出牌阶段（同一回合的第二个）要能再发一次，且拼点次数从 0 重新计
    lk.guchengCount = 5
    lk.hand = [card('gk-c', BasicCardName.ATTACK, CardSuit.SPADE, 2)]
    s.actionPhaseSerial = 1
    const use3 = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'lukang_zu_gucheng' } as any)
    check('孤城：进入新的出牌阶段后额度与拼点次数都复位',
        !(use3 && 'error' in use3) && lk.guchengCount === 0
        && lk.guchengPhaseKey === currentPhaseKey(s),
        `err=${(use3 as any)?.error} count=${lk.guchengCount}`)
}
{
    // X=1 的奖励：摸 1 张（拼点牌已进弃牌堆）、弃对方一张、本回合【杀】不计次数
    const s = build(['sunquan', 'guojia', 'zhenji'], ['lukang_zu', 'caocao', 'huatuo'], 9702)
    const lk = s.generals[0]
    s.turnSerial = 701
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 6 }, (_, i) => card('gx' + i, BasicCardName.PEACH, CardSuit.HEART, 4))
    for (const g of s.generals) g.hand = []
    const lowCard = card('gk-low', BasicCardName.DODGE, CardSuit.CLUB, 2)
    const highCard = card('gk-high', BasicCardName.DODGE, CardSuit.HEART, 12)
    lk.hand = [card('gk-x', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.generals[1].hand = [card('gk-y', BasicCardName.PEACH, CardSuit.DIAMOND, 3)]
    s.pindian = {
        initiatorIndex: 0, opponentIndex: 1,
        skillId: 'lukang_zu_gucheng', skillName: '孤城', stage: 'initiator', extra: {},
    }
    const selfHandBefore = lk.hand.length
    const foeHandBefore = s.generals[1].hand.length
    resolvePindian(s, lowCard, highCard)
    check('孤城：X=1 时摸 1 张并弃对方一张，本回合【杀】不计次数',
        lk.guchengCount === 1 && lk.hand.length === selfHandBefore + 1
        && s.generals[1].hand.length === foeHandBefore - 1
        && (lk.extraSlashCount ?? 0) >= 99,
        `count=${lk.guchengCount} self=${lk.hand.length}(${selfHandBefore}) foe=${s.generals[1].hand.length}(${foeHandBefore}) extra=${lk.extraSlashCount}`)
    // 同一阶段的第二次拼点：X 继续累加到 2，只摸 2 张，不再有 X=1 的弃牌奖励
    s.pindian = {
        initiatorIndex: 0, opponentIndex: 1,
        skillId: 'lukang_zu_gucheng', skillName: '孤城', stage: 'initiator', extra: {},
    }
    const selfHand2 = lk.hand.length
    const foeHand2 = s.generals[1].hand.length
    resolvePindian(s, lowCard, highCard)
    check('孤城：第二次拼点 X=2，只摸 2 张且不再弃对方牌',
        lk.guchengCount === 2 && lk.hand.length === selfHand2 + 2
        && s.generals[1].hand.length === foeHand2,
        `count=${lk.guchengCount} self=${lk.hand.length}(${selfHand2}) foe=${s.generals[1].hand.length}(${foeHand2})`)
}
{
    // 周旋（陈登）：弃一张牌 → 记录 → 目标下一次用到匹配的牌时牌堆顶三张进陈登手牌
    const s = build(['sunquan', 'guojia', 'zhenji'], ['chendeng', 'caocao', 'huatuo'], 9703)
    const cd = s.generals[0]
    s.turnSerial = 702
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 6 }, (_, i) => card('zxd' + i, BasicCardName.PEACH, CardSuit.HEART, 4))
    for (const g of s.generals) g.hand = []
    cd.hand = [
        card('zx-a', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('zx-b', BasicCardName.DODGE, CardSuit.CLUB, 3),
    ]
    s.generals[1].hand = [card('zx-c', BasicCardName.DODGE, CardSuit.DIAMOND, 5)]
    const zxUse = handleUseSkill(s, AI_PLAYER_ID,
        { skillId: 'chendeng_zhouxuan', targetIndices: [1], cardIds: ['zx-b'] } as any)
    const zxAsk = findPending(s, 'chendeng_zhouxuan_record')
    check('周旋：弃一张牌后询问记录，五个选项（两类牌类别 + 三个基本牌名）',
        !(zxUse && 'error' in zxUse) && !!zxAsk
        && ((pendingCtx(zxAsk!) as any).options as any[]).length === 5
        && ((pendingCtx(zxAsk!) as any).chendeng_zhouxuan_targetIndex === 1)
        && s.discard.some((c: any) => c.id === 'zx-b') && cd.hand.length === 1,
        `err=${(zxUse as any)?.error} queue=${queue(s)}`)
    handleRespond(s, AI_PLAYER_ID, { action: 'dodge' } as any)
    check('周旋：记录写进 zhouxuanRecord，目标下标保留',
        cd.zhouxuanRecord === String(BasicCardName.DODGE) && cd.zhouxuanTargetIndex === 1,
        `record=${cd.zhouxuanRecord} target=${cd.zhouxuanTargetIndex}`)
    const cdHandBefore = cd.hand.length
    const totalHandBefore = s.generals.reduce((n: number, g: any) => n + g.hand.length, 0)
    maybeChendengZhouxuanOnCard(s, s.generals[1], card('zx-hit', BasicCardName.DODGE, CardSuit.HEART, 6))
    const zxDist = findPending(s, 'chendeng_zhouxuan_distribute')
    check('周旋：目标打出记录牌后观看牌堆顶三张，弹出逐张分配窗口且尚未自动塞给陈登',
        !!zxDist && cd.hand.length === cdHandBefore && (cd.zhouxuanPendingCards?.length ?? 0) === 3
        && cd.zhouxuanRecord === undefined && cd.zhouxuanTargetIndex === undefined,
        `ask=${!!zxDist} hand=${cd.hand.length}(${cdHandBefore}) pending=${cd.zhouxuanPendingCards?.length}`)
    for (let i = 0; i < 3; i++) handleRespond(s, AI_PLAYER_ID, { action: `to_${i === 0 ? 0 : 2}` } as any)
    const totalHandAfter = s.generals.reduce((n: number, g: any) => n + g.hand.length, 0)
    check('周旋：三张牌按分配窗口逐张给出（可给任意角色），全部发完清理临时区',
        totalHandAfter === totalHandBefore + 3 && (cd.zhouxuanPendingCards?.length ?? 0) === 0
        && !findPending(s, 'chendeng_zhouxuan_distribute'),
        `total=${totalHandAfter}(${totalHandBefore}) pending=${cd.zhouxuanPendingCards?.length}`)
    // 每回合限一次：同一回合再发直接被拒
    cd.hand.push(card('zx-d', BasicCardName.ATTACK, CardSuit.HEART, 8))
    const zxAgain = handleUseSkill(s, AI_PLAYER_ID,
        { skillId: 'chendeng_zhouxuan', targetIndices: [2], cardIds: ['zx-d'] } as any)
    check('周旋：同一回合第二次发动被拒',
        !!zxAgain && String((zxAgain as any).error).includes('已发动'), JSON.stringify(zxAgain))
}
{
    // 探锋（族陆景）：同源漏洞，tanfengPhaseKey 以前也只有读没有写
    const s = build(['sunquan', 'guojia', 'zhenji'], ['lujing_zu', 'caocao', 'huatuo'], 9704)
    const lj = s.generals[0]
    s.turnSerial = 703
    s.actionPhaseSerial = 0
    s.activeGeneralIndex = 0
    s.turnPhase = TurnPhase.ACTION
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    lj.hand = [card('tf-a', BasicCardName.ATTACK, CardSuit.SPADE, 5)]
    const tfUse1 = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'lujing_zu_tanfeng' } as any)
    check('探锋：发动后记下本阶段已发动',
        !(tfUse1 && 'error' in tfUse1) && lj.tanfengPhaseKey === currentPhaseKey(s),
        `err=${(tfUse1 as any)?.error} key=${lj.tanfengPhaseKey}`)
    s.pendingResponseQueue = []
    const tfUse2 = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'lujing_zu_tanfeng' } as any)
    check('探锋：同一出牌阶段第二次发动被拒',
        !!tfUse2 && String((tfUse2 as any).error).includes('已发动过'), JSON.stringify(tfUse2))
    s.actionPhaseSerial = 1
    const tfUse3 = handleUseSkill(s, AI_PLAYER_ID, { skillId: 'lujing_zu_tanfeng' } as any)
    check('探锋：新的出牌阶段可以再发动一次',
        !(tfUse3 && 'error' in tfUse3), JSON.stringify(tfUse3))
}
{
    // 探锋 / 嚣翻：视为【杀】的候选必须按攻击范围过滤。只按「活着」给候选时，
    // AI 会一直挑打不到的残血敌人，被拒一次就重问一次（seed 2970 / 2988 无限重试到超时）。
    const s = build(['lujing_zu', 'caocao', 'huatuo'], ['sunquan', 'guojia', 'zhenji'], 9712)
    s.turnSerial = 712
    s.actionPhaseSerial = 0
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    for (const g of s.generals) g.hand = []
    const tfErr = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'lujing_zu_tanfeng' } as any)
    const tfPending = findPending(s, 'lujing_zu_tanfeng_target')
    const tfCands = (tfPending?.context.candidateIndices as number[]) ?? []
    check('探锋：候选只含攻击范围内的角色',
        !tfErr && tfCands.length > 0
        && tfCands.length < s.generals.filter(g => g.alive).length - 1
        && tfCands.every(i => getAttackRange(s.generals[3], s.generals[i], s.generals).inRange),
        `err=${(tfErr as any)?.error} cands=${tfCands}`)
}
{
    // 嚣翻：出【杀】额度用尽时，牌堆底那张【杀】不能出现在「可使用」选项里
    const s = build(['pengyang', 'caocao', 'huatuo'], ['sunquan', 'guojia', 'zhenji'], 9713)
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    const py = s.generals[3]
    for (const g of s.generals) g.hand = []
    const xfSlash = card('xf-s', BasicCardName.ATTACK, CardSuit.SPADE, 9)
    s.attackUsedThisTurn = 1
    check('嚣翻：出杀额度用尽时【杀】不可选', xiaofanCardUsable(s, py, xfSlash) === false)
    s.attackUsedThisTurn = 0
    check('嚣翻：额度未用尽时【杀】可选', xiaofanCardUsable(s, py, xfSlash) === true)
}
console.log('[戚乱 / 罪论：本回合计数与弃牌标记]')
{
    // 戚乱（何太后）：X = 本回合击杀数×2 + 本回合死亡数。两个量以前只累加、从不清零，
    // 于是 X 会跟着整局的死亡总数一路膨胀。
    const s = build(['sunquan', 'guojia', 'zhenji'], ['hetaihou', 'caocao', 'huatuo'], 9711)
    s.turnSerial = 710
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = []
    s.turnDeathCount = 9
    s.turnKillCounts = [4, 0, 0, 0, 0, 0]
    for (const g of s.generals) g.hand = []
    s.deck = Array.from({ length: 6 }, (_, i) => card('qr' + i, BasicCardName.PEACH, CardSuit.HEART, 4))
    runTurnStart(s)
    check('戚乱：新回合开始时死亡数与击杀数都复位',
        (s.turnDeathCount ?? 0) === 0 && s.turnKillCounts === undefined,
        `deaths=${s.turnDeathCount} kills=${JSON.stringify(s.turnKillCounts)}`)

    // 同一个回合里 1 次击杀 + 1 名角色死亡 ⇒ X=3
    const q = build(['sunquan', 'guojia', 'zhenji'], ['hetaihou', 'caocao', 'huatuo'], 9712)
    q.turnSerial = 711
    q.pendingResponseQueue = []
    for (const g of q.generals) g.hand = []
    q.deck = Array.from({ length: 6 }, (_, i) => card('qq' + i, BasicCardName.PEACH, CardSuit.HEART, 4))
    q.turnDeathCount = 1
    q.turnKillCounts = [1, 0, 0, 0, 0, 0]
    triggerQiluan(q, q.generals[4])
    const qAsk = findPending(q, 'hetaihou_qiluan')
    check('戚乱：本回合 1 杀 1 死时 X=3（1×2+1）',
        !!qAsk && (pendingCtx(qAsk!) as any).hetaihou_qiluan_count === 3,
        `queue=${queue(q)} count=${qAsk ? (pendingCtx(qAsk!) as any).hetaihou_qiluan_count : 'none'}`)
}
{
    // 罪论（诸葛瞻）：选项 2「本回合未弃置过牌」。discardedCardThisTurn 以前只被复位、
    // 从不置位，这个选项恒成立，X 永远多 1。
    const z = build(['sunquan', 'guojia', 'zhenji'], ['zhugezhan', 'caocao', 'huatuo'], 9713)
    const zg = z.generals[0]
    z.turnPhase = TurnPhase.TURN_END
    z.pendingResponseQueue = []
    z.deck = Array.from({ length: 6 }, (_, i) => card('zd' + i, BasicCardName.PEACH, CardSuit.HEART, 4))
    for (const g of z.generals) g.hand = []
    zg.hand = [card('zg1', BasicCardName.ATTACK, CardSuit.SPADE, 7), card('zg2', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    zg.damageDealtThisTurn = 0
    runEndPhaseSkills(z, zg)
    const zAsk = findPending(z, 'zhugezhan_zuilun')
    check('罪论：没弃过牌时「本回合未弃置过牌」成立',
        !!zAsk && ((pendingCtx(zAsk!) as any).zhugezhan_zuilun_met as string[]).includes('本回合未弃置过牌'),
        JSON.stringify(zAsk ? (pendingCtx(zAsk!) as any).zhugezhan_zuilun_met : queue(z)))

    // 同一名角色弃置过牌之后，这个选项必须消失
    const z2 = build(['sunquan', 'guojia', 'zhenji'], ['zhugezhan', 'caocao', 'huatuo'], 9714)
    const zg2 = z2.generals[0]
    z2.turnPhase = TurnPhase.TURN_END
    z2.pendingResponseQueue = []
    z2.deck = Array.from({ length: 6 }, (_, i) => card('ze' + i, BasicCardName.PEACH, CardSuit.HEART, 4))
    for (const g of z2.generals) g.hand = []
    zg2.hand = [card('zf1', BasicCardName.ATTACK, CardSuit.SPADE, 7), card('zf2', BasicCardName.DODGE, CardSuit.CLUB, 4)]
    zg2.damageDealtThisTurn = 0
    discardCardsOf(z2, zg2, [card('zf3', BasicCardName.ATTACK, CardSuit.HEART, 6)])
    runEndPhaseSkills(z2, zg2)
    const z2Ask = findPending(z2, 'zhugezhan_zuilun')
    check('罪论：弃置过牌后「本回合未弃置过牌」不再成立',
        !!z2Ask && !((pendingCtx(z2Ask!) as any).zhugezhan_zuilun_met as string[]).includes('本回合未弃置过牌'),
        JSON.stringify(z2Ask ? (pendingCtx(z2Ask!) as any).zhugezhan_zuilun_met : queue(z2)))
}
{
    // 父荫（诸葛瞻）：旧文本是「每回合第一次」，新文本去掉这个限制——
    // 同一回合第二次成为【决斗】的目标也要无效化。
    const s = build(['sunquan', 'guojia', 'zhenji'], ['zhugezhan', 'caocao', 'huatuo'], 9715)
    const zg = s.generals[3]
    const sq = s.generals[0]
    s.pendingResponseQueue = []
    zg.hand = []
    sq.hand = [
        card('fy1', TrickCardName.DUEL, CardSuit.SPADE, 7, CardCategory.TRICK, { trickType: TrickType.INSTANT }),
        card('fy2', TrickCardName.DUEL, CardSuit.CLUB, 8, CardCategory.TRICK, { trickType: TrickType.INSTANT }),
    ]
    s.activeGeneralIndex = 0
    s.activePlayerFaction = Faction.COOL
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'fy1', targetIndices: [3] } as any)
    const hpAfterFirst = zg.hp
    handleUseCard(s, AI_PLAYER_ID, { cardId: 'fy2', targetIndices: [3] } as any)
    check('父荫：同一回合第二次成为【决斗】目标仍对此牌无效',
        zg.hp === hpAfterFirst && zg.hp === zg.maxHp,
        `hp=${zg.hp}/${zg.maxHp} pending=${queue(s)}`)
}

{
    // 仇决（文鸯）：杀死其他角色后加 1 点体力上限、摸两张牌、本回合【却敌】次数上限 +1
    const s = build(['wenyang', 'sunquan', 'huatuo'], ['liubei', 'huatuo', 'zhenji'], 9811)
    s.turnSerial = 9811
    s.pendingResponseQueue = []
    s.deck = Array.from({ length: 6 }, (_, i) => card('qj' + i, BasicCardName.PEACH, CardSuit.HEART, 4))
    const wy = s.generals[3]
    const dead = s.generals[0]
    const maxBefore = wy.maxHp
    const handBefore = wy.hand.length
    handleDeath(s, wy, dead)
    check('仇决：杀死角色后加 1 点体力上限',
        wy.maxHp === maxBefore + 1, `${maxBefore}→${wy.maxHp}`)
    // 统率模式下杀害边锋另有击杀奖励 2 张，所以总增量是 4（仇决 2 + 击杀奖励 2）
    check('仇决：杀死角色后摸两张（另有统率击杀奖励两张）',
        wy.hand.length === handBefore + 4, `${handBefore}→${wy.hand.length}`)
    check('仇决：本回合【却敌】次数上限 +1',
        wy.quediExtra === 1 && wy.quediTurn === 9811, `${wy.quediExtra}/${wy.quediTurn}`)
}
console.log('[界祝融：烈刃改为「使用【杀】指定目标后」拼点]')

{
    // 时机：指定目标后立刻询问，不再等造成伤害
    const s = build(['zhurong_jie'], ['caocao', 'guojia', 'zhenji'], 9401)
    const zr = s.generals[3]
    s.turnSerial = 1
    s.turnPhase = TurnPhase.ACTION
    s.activeGeneralIndex = 3
    zr.hand = [
        card('lr-slash', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('lr-hi', BasicCardName.DODGE, CardSuit.SPADE, 13),
    ]
    s.generals[0].hand = [card('lr-foe1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const used = handleUseCard(s, HUMAN_PLAYER_ID, { cardId: 'lr-slash', targetIndices: [0] } as any)
    const lrAsk = findPending(s, 'zhurong_lierend')
    check('烈刃：使用【杀】指定目标后即挂出拼点询问（不必等伤害）',
        !(used && 'error' in used) && !!lrAsk
        && pendingCtx(lrAsk).zhurong_lierend_targetIndex === 0,
        { used, q: queue(s) })
}

{
    // 赢：获得对方一张牌，自己的拼点牌进弃牌堆
    const s = build(['zhurong_jie'], ['caocao', 'guojia', 'zhenji'], 9402)
    const zr = s.generals[3]
    const foe = s.generals[0]
    const myCard = card('lr-my', BasicCardName.ATTACK, CardSuit.SPADE, 13)
    const foeCard = card('lr-foe', BasicCardName.PEACH, CardSuit.HEART, 2)
    zr.hand = [myCard, card('lr-keep', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    foe.hand = [foeCard, card('lr-foe2', BasicCardName.DODGE, CardSuit.DIAMOND, 4)]
    s.pindian = {
        initiatorIndex: 3, opponentIndex: 0,
        skillId: 'zhurong_lierend', skillName: '烈刃', stage: 'initiator', extra: {},
    }
    const myBefore = zr.hand.length
    const foeBefore = foe.hand.length
    // 真实流程里拼点牌由 respond-target-pick 的 pindian_pick 分支先 detach 出手牌
    zr.hand.splice(zr.hand.indexOf(myCard), 1)
    foe.hand.splice(foe.hand.indexOf(foeCard), 1)
    resolvePindian(s, myCard, foeCard)
    check('烈刃：拼点赢则获得其一张牌',
        zr.hand.length === myBefore && foe.hand.length === foeBefore - 2,
        `self=${zr.hand.length}(${myBefore}) foe=${foe.hand.length}(${foeBefore})`)
}

{
    // 没赢：交换拼点的牌（各自手牌数不变，牌换了主人）
    const s = build(['zhurong_jie'], ['caocao', 'guojia', 'zhenji'], 9403)
    const zr = s.generals[3]
    const foe = s.generals[0]
    const myCard = card('lr-my2', BasicCardName.ATTACK, CardSuit.SPADE, 2)
    const foeCard = card('lr-foe3', BasicCardName.PEACH, CardSuit.HEART, 12)
    zr.hand = [myCard, card('lr-keep2', BasicCardName.DODGE, CardSuit.CLUB, 3)]
    foe.hand = [foeCard, card('lr-foe4', BasicCardName.DODGE, CardSuit.DIAMOND, 4)]
    s.pindian = {
        initiatorIndex: 3, opponentIndex: 0,
        skillId: 'zhurong_lierend', skillName: '烈刃', stage: 'initiator', extra: {},
    }
    const myBefore = zr.hand.length
    const foeBefore = foe.hand.length
    zr.hand.splice(zr.hand.indexOf(myCard), 1)
    foe.hand.splice(foe.hand.indexOf(foeCard), 1)
    resolvePindian(s, myCard, foeCard)
    check('烈刃：拼点没赢则交换拼点的牌',
        zr.hand.length === myBefore && foe.hand.length === foeBefore
        && zr.hand.some((c: any) => c.id === 'lr-foe3')
        && foe.hand.some((c: any) => c.id === 'lr-my2'),
        `self=${zr.hand.map((c: any) => c.id)} foe=${foe.hand.map((c: any) => c.id)}`)
    check('烈刃：交换后拼点牌不再留在弃牌堆',
        !s.discard.some((c: any) => c.id === 'lr-my2' || c.id === 'lr-foe3'),
        s.discard.map((c: any) => c.id))
}

{
    // 弘德（步骘）：确认后再问选目标的老两段式，改成发动时一并提交目标
    const s = build(['buzhi', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1301)
    const p = s.generals[3]
    const foe = s.generals[0]
    p.hand = [card('hd-1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    foe.hand = [card('hd-f1', BasicCardName.DODGE, CardSuit.HEART, 2)]
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: {
            skillId: 'buzhi_hongde', skillName: '弘德',
            options: [{ action: 'hongde_draw', label: '令其摸一张牌' }, { action: 'hongde_discard', label: '令其弃置一张牌' }],
            buzhi_hongde_candidates: [0],
        },
    }]
    const hdCtx = ((toClientView(s, HUMAN_PLAYER_ID) as any).pendingResponse?.context) ?? {}
    check('弘德：激活询问给出选目标入口',
        hdCtx.targetSelectOnActivate === true && (hdCtx.targetCandidates ?? []).includes(0), hdCtx)
    const hdHandBefore = foe.hand.length
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'hongde_discard', targetIndices: [0] } as any)
    check('弘德：发动时带目标即直接结算，不再追问选目标',
        !s.pendingResponseQueue.some((q) => q.type === ResponseType.SKILL_CHOOSE_TARGET), queue(s))
    // 「令其弃置一张牌」弃哪张由目标自己挑：引擎先推一条 SKILL_PICK_CARD 给目标
    check('弘德：弃牌改成由目标自己挑（推自己的选牌询问）',
        s.pendingResponseQueue[0]?.type === ResponseType.SKILL_PICK_CARD
        && (s.pendingResponseQueue[0]?.context as any)?.skillId === 'buzhi_hongde_discard', queue(s))
    handleRespond(s, foe.playerId, { cardIds: ['hd-f1'] } as any)
    check('弘德：带目标发动后目标被弃置一张牌', foe.hand.length === hdHandBefore - 1, foe.hand.length)
}

{
    // 引兵（祖茂）：出牌阶段结束时确认后再选牌，改成发动时一并提交手牌
    const s = build(['zumao', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1302)
    const p = s.generals[3]
    p.hand = [
        card('yb-1', BasicCardName.ATTACK, CardSuit.SPADE, 7),
        card('yb-2', BasicCardName.DODGE, CardSuit.HEART, 2),
    ]
    s.activeGeneralIndex = 3
    s.pendingResponseQueue = [{
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: 3,
        context: {
            skillId: 'zumao_yinbing', skillName: '引兵',
            zumao_yinbing_max: 1,
            candidateCardIds: ['yb-1', 'yb-2'],
        },
    }]
    const ybCtx = ((toClientView(s, HUMAN_PLAYER_ID) as any).pendingResponse?.context) ?? {}
    check('引兵：激活询问给出选牌入口',
        ybCtx.cardSelectOnActivate === true && (ybCtx.candidateCardIds ?? []).includes('yb-1'), ybCtx)
    handleRespond(s, HUMAN_PLAYER_ID, { action: 'confirm', cardIds: ['yb-1'] } as any)
    check('引兵：确认时带牌即直接结算，不再进入选牌',
        !s.pendingResponseQueue.some((q) => q.type === ResponseType.SKILL_PICK_CARD), queue(s))
    check('引兵：选中的牌已置于武将牌上',
        (p.generalPile ?? []).some((c: any) => c.id === 'yb-1'), (p.generalPile ?? []).map((c: any) => c.id))
}

{
    // 驳龙（族王凌）：首问就是选目标；先点目标再发动，不再追问
    const s = build(['wangling_zu', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1303)
    const p = s.generals[3]
    p.hand = [card('bl-1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.activeGeneralIndex = 3
    const blRes = handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wangling_zu_bolong', targetIndices: [0] } as any)
    check('驳龙：带目标发动不报错', !(blRes as any)?.error, blRes)
    check('驳龙：发动时带目标即直接进入目标的选择，不再追问选目标',
        !s.pendingResponseQueue.some((q) => q.type === ResponseType.SKILL_CHOOSE_TARGET), queue(s))
    check('驳龙：目标收到「选择一项」的询问',
        pendingCtx(s.pendingResponseQueue[0] ?? ({} as any)).skillId === 'wangling_zu_bolong_choice', queue(s))
}

{
    // 驳龙：不带目标发动时仍按原样追问选目标（回落路径不能被改坏）
    const s = build(['wangling_zu', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1304)
    s.generals[3].hand = [card('bl2-1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    s.activeGeneralIndex = 3
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wangling_zu_bolong' } as any)
    check('驳龙：不带目标发动仍追问选目标',
        s.pendingResponseQueue.some((q) => q.type === ResponseType.SKILL_CHOOSE_TARGET
            && pendingCtx(q).skillId === 'wangling_zu_bolong_target'), queue(s))
}

{
    // 驳龙（族王凌）：选项一的雷【杀】是无色虚拟牌 —— 无距离限制、不计入出杀次数
    // 座位 3 与座位 0 环形距离 3，攻击范围 1：修复前 useVirtualSlash 未传 noRange，
    // 交完牌后雷杀被判「距离太远」直接丢掉（白交牌且不见伤害）。
    const s = build(['wangling_zu', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1305)
    const wl = s.generals[3]
    wl.hand = [card('bl3-1', BasicCardName.ATTACK, CardSuit.SPADE, 7)]
    const victim = s.generals[0]
    victim.hand = []
    const far = getAttackRange(wl, victim, s.generals)
    s.activeGeneralIndex = 3
    const beforeSlash = s.attackUsedThisTurn
    handleUseSkill(s, HUMAN_PLAYER_ID, { skillId: 'wangling_zu_bolong', targetIndices: [0] } as any)
    handleRespond(s, AI_PLAYER_ID, { action: 'give' } as any)
    handleRespond(s, HUMAN_PLAYER_ID, { cardId: 'bl3-1' } as any)
    const blLog = s.log.map((l: any) => l.text).join('\n')
    check('驳龙：目标在攻击范围外（距离 3）时雷【杀】仍能打出', !far.inRange
        && !blLog.includes('距离太远'), `${far.distance}/${far.inRange}`)
    check('驳龙：远距离目标收到了【闪】的询问（雷【杀】已进入结算）',
        s.pendingResponseQueue.some((q: any) => q.type === ResponseType.DODGE), queue(s))
    // 目标放弃出【闪】→ 伤害落地
    handleRespond(s, AI_PLAYER_ID, {} as any)
    check('驳龙：视为使用的雷【杀】造成伤害（不再白交牌）', victim.hp < victim.maxHp,
        `hp ${victim.hp}/${victim.maxHp}`)
    check('驳龙：雷【杀】不计入出杀次数', s.attackUsedThisTurn === beforeSlash,
        `${beforeSlash} -> ${s.attackUsedThisTurn}`)
}

{
    // 卸尾（管亥）：成本是两张手牌，且成本在「发动」时就读 data.cardIds ——
    // 先点牌+点目标再一次提交，成本与目标都要被吃下，不能再弹一次选目标
    const s = build(['guanhai', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1306)
    const gh = s.generals.find((g: any) => g.generalId === 'guanhai')!
    const actor = s.generals.indexOf(gh)
    s.activeGeneralIndex = actor
    gh.hand = [card('xw-1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('xw-2', BasicCardName.DODGE, CardSuit.HEART, 4)]
    const foe = s.generals.findIndex((g: any, i: number) => i !== actor && g.alive && g.playerId !== gh.playerId)
    const res = handleUseSkill(s, gh.playerId, {
        skillId: 'guanhai_xiewan', cardIds: ['xw-1', 'xw-2'], targetIndices: [foe],
    } as any)
    check('卸尾：成本牌+目标一次提交可用', !(res as any)?.error, res)
    check('卸尾：两张成本牌已置于武将牌上', (gh.erCards ?? []).length === 2,
        (gh.erCards ?? []).map((c: any) => c.id))
    check('卸尾：目标已随发动提交，不再追问选目标',
        !s.pendingResponseQueue.some((q: any) => pendingCtx(q).skillId === 'guanhai_xiewan_target'
            && q.type === ResponseType.SKILL_CHOOSE_TARGET), queue(s))

    // 回落：不带成本牌发动时应报「需要选择两张手牌」，说明成本确实在发动时就校验
    const s2 = build(['guanhai', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1307)
    const gh2 = s2.generals.find((g: any) => g.generalId === 'guanhai')!
    s2.activeGeneralIndex = s2.generals.indexOf(gh2)
    gh2.hand = [card('xw3-1', BasicCardName.ATTACK, CardSuit.SPADE, 3),
        card('xw3-2', BasicCardName.DODGE, CardSuit.HEART, 4)]
    const res2 = handleUseSkill(s2, gh2.playerId, { skillId: 'guanhai_xiewan' } as any)
    check('卸尾：不带成本牌发动时按原样报错（仍是发动时校验）',
        /两张手牌/.test((res2 as any)?.error ?? ''), res2)
}

{
    // 抚循（族王浑）：确认时一次提交「目标 + 成本牌」——确认后再弹的选目标、选交牌都要被吃掉
    const s = build(['wanghun_zu', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 1308)
    const wh = s.generals.find((g: any) => g.generalId === 'wanghun_zu')!
    s.activeGeneralIndex = s.generals.indexOf(wh)
    wh.hand = [card('fx-1', BasicCardName.ATTACK, CardSuit.SPADE, 9),
        card('fx-2', BasicCardName.DODGE, CardSuit.HEART, 2)]
    const foeIdx = s.generals.findIndex((g: any, i: number) => i !== s.generals.indexOf(wh)
        && g.alive && g.playerId !== wh.playerId)
    const foe = s.generals[foeIdx]
    foe.hand = [card('fx-3', BasicCardName.ATTACK, CardSuit.CLUB, 5)]
    const before = wh.hand.length
    handleUseSkill(s, wh.playerId, { skillId: 'wanghun_zu_fuxun' } as any)
    handleRespond(s, wh.playerId, {
        action: 'fuxun_give', targetIndices: [foeIdx], cardIds: ['fx-1'],
    } as any)
    check('抚循：确认时带目标+牌，选目标与交牌都不再追问',
        !s.pendingResponseQueue.some((q: any) => {
            const ctx = pendingCtx(q)
            return String(ctx?.skillId ?? '').startsWith('wanghun_zu_fuxun')
        }), queue(s))
    check('抚循：牌已交给目标（自己少一张、目标多一张）',
        wh.hand.length === before - 1 && foe.hand.some((c: any) => c.id === 'fx-1'),
        `${before}->${wh.hand.length} / 目标 ${foe.hand.map((c: any) => c.id).join(',')}`)
}

{
    // 震泽（公孙度）：AI 不能永远走默认 decline；按大小关系与敌我收益在流失/回复/放弃间选择
    const zzOpts = [
        { action: 'damage', label: '令大小关系不同的角色失去1点体力' },
        { action: 'heal', label: '令大小关系相同的角色回复1点体力' },
        { action: 'decline', label: '不发动' },
    ]
    const zzS1 = build(['gongsundu', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 13118)
    const zzSelf1 = zzS1.generals[3]
    zzSelf1.hp = 2; zzSelf1.maxHp = 4; zzSelf1.hand = Array.from({ length: 2 }, (_, i) => card('zz1-s' + i, BasicCardName.DODGE, CardSuit.HEART, 2 + i))
    zzS1.generals[0].hp = 1; zzS1.generals[0].maxHp = 4; zzS1.generals[0].hand = Array.from({ length: 2 }, (_, i) => card('zz1-e0' + i, BasicCardName.DODGE, CardSuit.CLUB, 2 + i))
    zzS1.generals[1].hp = 2; zzS1.generals[1].maxHp = 4; zzS1.generals[1].hand = Array.from({ length: 3 }, (_, i) => card('zz1-e1' + i, BasicCardName.DODGE, CardSuit.CLUB, 2 + i))
    zzS1.generals[2].hp = 2; zzS1.generals[2].maxHp = 4; zzS1.generals[2].hand = Array.from({ length: 2 }, (_, i) => card('zz1-e2' + i, BasicCardName.DODGE, CardSuit.SPADE, 2 + i))
    for (const i of [4, 5]) {
        zzS1.generals[i].hp = 4; zzS1.generals[i].maxHp = 4
        zzS1.generals[i].hand = Array.from({ length: 4 }, (_, j) => card(`zz1-a${i}-${j}`, BasicCardName.DODGE, CardSuit.HEART, 2 + j))
    }
    const zzPick1 = pickSkillOption(zzS1, zzSelf1 as any, zzSelf1.playerId, 'gongsundu_zhenze', zzOpts, {})
    check('震泽 AI：敌方异关系更值得流失且不误伤己方时选“流失”', zzPick1 === 'damage', zzPick1)

    const zzS2 = build(['gongsundu', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 13119)
    const zzSelf2 = zzS2.generals[3]
    zzSelf2.hp = 1; zzSelf2.maxHp = 4; zzSelf2.hand = [card('zz2-s0', BasicCardName.DODGE, CardSuit.HEART, 2)]
    zzS2.generals[4].hp = 2; zzS2.generals[4].maxHp = 4; zzS2.generals[4].hand = Array.from({ length: 2 }, (_, i) => card('zz2-a0' + i, BasicCardName.DODGE, CardSuit.HEART, 2 + i))
    zzS2.generals[5].hp = 4; zzS2.generals[5].maxHp = 4; zzS2.generals[5].hand = Array.from({ length: 4 }, (_, i) => card('zz2-a1' + i, BasicCardName.DODGE, CardSuit.HEART, 2 + i))
    for (const i of [0, 1, 2]) {
        zzS2.generals[i].hp = 3; zzS2.generals[i].maxHp = 3
        zzS2.generals[i].hand = Array.from({ length: 3 }, (_, j) => card(`zz2-e${i}-${j}`, BasicCardName.DODGE, CardSuit.CLUB, 2 + j))
    }
    const zzPick2 = pickSkillOption(zzS2, zzSelf2 as any, zzSelf2.playerId, 'gongsundu_zhenze', zzOpts, {})
    check('震泽 AI：己方残血同关系且敌方无流失收益时选“回复”', zzPick2 === 'heal', zzPick2)

    const zzS3 = build(['gongsundu', 'sunquan', 'zhenji'], ['huatuo', 'caocao', 'guojia'], 13120)
    const zzSelf3 = zzS3.generals[3]
    for (let i = 0; i < zzS3.generals.length; i++) {
        const g = zzS3.generals[i]
        g.maxHp = 4; g.hp = 4
        g.hand = Array.from({ length: 4 }, (_, j) => card(`zz3-${i}-${j}`, BasicCardName.DODGE, CardSuit.HEART, 2 + j))
    }
    const zzPick3 = pickSkillOption(zzS3, zzSelf3 as any, zzSelf3.playerId, 'gongsundu_zhenze', zzOpts, {})
    check('震泽 AI：双方全满无收益时选“不发动”', zzPick3 === 'decline', zzPick3)
}

finishChecks('检查')
