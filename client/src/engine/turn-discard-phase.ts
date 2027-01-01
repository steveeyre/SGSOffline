import { runPhaseEndHooks } from './game-actions/phase-end-hooks'
import { maybeQinshenDiscardEnd, setQinshenDiscardContinuation } from './game-actions/sunziliufang-skills'
import { notifyLordJucaiOnSkip } from './game-actions/lord-skills'
/**
 * 弃牌阶段：进入/跳过判断、弃牌结算、弃牌后的收尾与续接。
 *
 * 这一块与回合推进主干只有两个交接点
 * （`finishTurn` 与本文件的 `enterDiscardPhaseOrSkip`），其余是弃牌阶段内部的
 * 询问与收尾；结算原语大多定义在 game-actions/index.ts，由 initTurnDiscardPhase 注入。
 */
import {
    Card,
    CardCategory,
    CardSuit,
    GameState,
    GeneralInstance,
    ResponseType,
    TrickCardName,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getActiveGeneral, getHandLimit, isSlashLikeCard, maybeChunlaoPickup } from './game-state'
import { noteDiscardPhaseCards } from './general-metrics'
import { drawCards } from './deck'
import { maybeKuizhuPhaseEnd } from './game-actions/sunliang-jie-skills'
import { tryMifangTanduo } from './game-actions/mifang-skills'
import { jinfanCandidateCards, placeJinfanCards, syncJinfanLing } from './game-actions/xingganning-skills'
import { cardDisplayName, cardFullName } from './card-utils'
import { noteSurplusDiscard, surplusKindOf } from './public-events'
import { generalHasSkill as hasSkillById } from './skill-state'
import { pendingCtx } from './pending-context'
import { getGeneralName } from './generals'
import { discardCardsOf, recoverHp, currentPhaseKey, luansuoBlocksHandDiscard } from './game-actions/base'
import { registerCardLostHook, enterDiscardPile } from './game-actions/card-loss-hooks'
import { triggerDuanweiLangmieActionEnd } from './game-actions/duanwei-zhangchunhua-sp-skills'
import { triggerCaozhenSpSidiActionEnd } from './game-actions/caozhen-sp-skills'
import { maybeYuanhuanQushuDiscardBasics } from './game-actions/liuling-yuanhuan-fuqian-yangzhi-skills'
import { maybeSunlubanSpDangfaPhaseEnd } from './game-actions/sunluban-sp-skills'
import { resolveSkillX } from './game-actions/skill-x'

/** 固政（界张昭张纮）：其他角色至少两张牌因弃置进入弃牌堆后，每阶段限一次询问 */
export function maybeZhangzhaoGuzhengDiscard(state: GameState, giver: GeneralInstance, cards: Card[]): void {
    if (cards.length < 2) return
    for (const gz of state.generals) {
        if (!gz.alive || gz === giver) continue
        if (!hasSkillById(gz, 'zhangzhao_guzheng')) continue
        // 文本是「每阶段限一次」：用阶段键记，额外出牌阶段 / 下一个弃牌阶段都能再来一次
        const gzPhase = currentPhaseKey(state)
        if (gz.guzhengPhaseKey === gzPhase) continue
        gz.guzhengPhaseKey = gzPhase
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(gz),
            context: {
                skillId: 'zhangzhao_guzheng',
                skillName: '固政',
                description: `选择一张牌交还【${getGeneralName(giver)}】，然后获得其余牌`,
                zhangzhao_guzheng_cardIds: cards.map(c => c.id),
                zhangzhao_guzheng_giverIndex: state.generals.indexOf(giver),
                zhangzhao_guzheng_orderedIds: [...cards]
                    .sort((a, b) => (a.value ?? 0) - (b.value ?? 0))
                    .map(c => c.id),
                options: cards.map(c => ({
                    action: `return:${c.id}`,
                    label: `交还${cardFullName(c)}`,
                })),
            },
        })
    }
}

// 界版固政不限弃牌阶段：走统一弃牌原语覆盖准备/出牌/结束等阶段的弃置；
// 弃牌阶段仍由 handleDiscard 在既有顺序上显式调用，这里跳过该场景避免重复入队。
registerCardLostHook((state, owner, cards) => {
    const active = state.generals[state.activeGeneralIndex]
    if (state.turnPhase === TurnPhase.DISCARD && active === owner) return
    maybeZhangzhaoGuzhengDiscard(state, owner, cards)
})
import { xiahuiLocksCard, jileiLocksCard } from './game-actions/legal-gates'
import { maybeGuixiang } from './turn-judge-phase'
import { maybeKuangbiEnd, maybeZhurongMouYalian } from './game-actions/wangyun-zu-skills'
import { noteYanyuSlashLost } from './game-actions/caoying-skills'
import { sweepXujingEjianLoss, triggerBinglueDiscard, triggerZhangxingcaiShenxian } from './game-actions/zhanghe-xing-skills'
import { duduanAtBoundary } from './turn-duduan'
import { maybeShuomengPhaseEnd } from './shuomeng'
import { maybePianchongPhaseEnd } from './pianchong'
import { luyushengRunweiApply } from './game-actions/buzhi-skills'
import { maybeMenghuoJieZaiqi } from './game-actions/weizi-skills'
import { maybeLvmengSpKeji } from './game-actions/sunquan-sp-skills'
import { maybeWangjunChengliu } from './game-actions/zhangni-skills'
import { maybeXiamingEnd } from './game-actions/liubian-skills'
import { maybeBaoheEnd, maybeGuijiBackEnd } from './game-actions/zhangfei-sp-skills'
import { maybeGanfurenZhijiePhaseEnd } from './game-actions/ganfuren-skills'
import { checkZhangbaoLuDiscard } from './game-actions/liuhong-zhangbao-xiahouba-skills'
import { maybeZutiJiguSkipDiscard } from './game-actions/zuti-luzhi-skills'
import { maybeZhaoguMirrorEnd } from './game-actions/treasures'
import { maybeZongshiDiscard } from './game-actions/liubiao-skills'
import { clearSunyiJiqiaoPhaseEnd, maybeCaoxianLingxiEndPhase } from './game-actions/brawl-passive-new-skills'
import { registerSkillResponse, type ResponseHandler } from './skill-registry'
import { loseHp } from './game-actions/damage'
import { askPickCard } from './game-actions/skill-primitives'

export interface TurnDiscardPhaseDeps {
    finishTurn: typeof import('./turn-finish').finishTurn
    askLuoying: typeof import('./game-actions/damage-triggers').askLuoying
    cardKeepValue: typeof import('./game-actions/base').cardKeepValue
    checkTuntian: typeof import('./game-actions/base').checkTuntian
    expireBolan: typeof import('./game-actions/index').expireBolan
    expirePingjian: typeof import('./game-actions/index').expirePingjian
    markCardStateBaseline: typeof import('./game-actions/responses/shared').markCardStateBaseline
    maybeShanduanPhase: typeof import('./game-actions/skill-hooks').maybeShanduanPhase
    maybeTianfengSijian: typeof import('./game-actions/base').maybeTianfengSijian
    maybeXiongjinDiscardPhase: typeof import('./game-actions/skill-hooks').maybeXiongjinDiscardPhase
    maybeZhuri: typeof import('./game-actions/skill-core').maybeZhuri
    maybeZongxuan: typeof import('./game-actions/damage-triggers').maybeZongxuan
    startLipanBackfirePhase: typeof import('./game-actions/index').startLipanBackfirePhase
    triggerGuanwei: typeof import('./game-actions/skill-hooks').triggerGuanwei
    triggerJiangJieDiscard: typeof import('./game-actions/damage-triggers').triggerJiangJieDiscard
    triggerJianzhuanPhaseEnd: typeof import('./game-actions/skill-hooks').triggerJianzhuanPhaseEnd
    triggerJueTu: typeof import('./game-actions/skill-hooks').triggerJueTu
    triggerShenduan: typeof import('./game-actions/skill-hooks').triggerShenduan
    triggerTunchu: typeof import('./game-actions/skill-hooks').triggerTunchu
    triggerXuanfeng: typeof import('./game-actions/skill-core').triggerXuanfeng
    triggerYongsiDiscard: typeof import('./game-actions/skill-hooks').triggerYongsiDiscard
    resolveNishouPendingSwap: typeof import('./game-actions/skill-core').resolveNishouPendingSwap
    resumeGuixiangPhase: typeof import('./turn-manager').resumeGuixiangPhase
}

let finishTurn: TurnDiscardPhaseDeps['finishTurn']
let askLuoying: TurnDiscardPhaseDeps['askLuoying']
let cardKeepValue: TurnDiscardPhaseDeps['cardKeepValue']
let checkTuntian: TurnDiscardPhaseDeps['checkTuntian']
let expireBolan: TurnDiscardPhaseDeps['expireBolan']
let expirePingjian: TurnDiscardPhaseDeps['expirePingjian']
let markCardStateBaseline: TurnDiscardPhaseDeps['markCardStateBaseline']
let maybeShanduanPhase: TurnDiscardPhaseDeps['maybeShanduanPhase']
let maybeTianfengSijian: TurnDiscardPhaseDeps['maybeTianfengSijian']
let maybeXiongjinDiscardPhase: TurnDiscardPhaseDeps['maybeXiongjinDiscardPhase']
let maybeZhuri: TurnDiscardPhaseDeps['maybeZhuri']
let maybeZongxuan: TurnDiscardPhaseDeps['maybeZongxuan']
let startLipanBackfirePhase: TurnDiscardPhaseDeps['startLipanBackfirePhase']
let triggerGuanwei: TurnDiscardPhaseDeps['triggerGuanwei']
let triggerJiangJieDiscard: TurnDiscardPhaseDeps['triggerJiangJieDiscard']
let triggerJianzhuanPhaseEnd: TurnDiscardPhaseDeps['triggerJianzhuanPhaseEnd']
let triggerJueTu: TurnDiscardPhaseDeps['triggerJueTu']
let triggerShenduan: TurnDiscardPhaseDeps['triggerShenduan']
let triggerTunchu: TurnDiscardPhaseDeps['triggerTunchu']
let triggerXuanfeng: TurnDiscardPhaseDeps['triggerXuanfeng']
let triggerYongsiDiscard: TurnDiscardPhaseDeps['triggerYongsiDiscard']
let resolveNishouPendingSwap: TurnDiscardPhaseDeps['resolveNishouPendingSwap']
let resumeGuixiangPhase: TurnDiscardPhaseDeps['resumeGuixiangPhase']

export function initTurnDiscardPhase(deps: TurnDiscardPhaseDeps): void {
    finishTurn = deps.finishTurn
    askLuoying = deps.askLuoying
    cardKeepValue = deps.cardKeepValue
    checkTuntian = deps.checkTuntian
    expireBolan = deps.expireBolan
    expirePingjian = deps.expirePingjian
    markCardStateBaseline = deps.markCardStateBaseline
    maybeShanduanPhase = deps.maybeShanduanPhase
    maybeTianfengSijian = deps.maybeTianfengSijian
    maybeXiongjinDiscardPhase = deps.maybeXiongjinDiscardPhase
    maybeZhuri = deps.maybeZhuri
    maybeZongxuan = deps.maybeZongxuan
    startLipanBackfirePhase = deps.startLipanBackfirePhase
    triggerGuanwei = deps.triggerGuanwei
    triggerJiangJieDiscard = deps.triggerJiangJieDiscard
    triggerJianzhuanPhaseEnd = deps.triggerJianzhuanPhaseEnd
    triggerJueTu = deps.triggerJueTu
    triggerShenduan = deps.triggerShenduan
    triggerTunchu = deps.triggerTunchu
    triggerXuanfeng = deps.triggerXuanfeng
    triggerYongsiDiscard = deps.triggerYongsiDiscard
    resolveNishouPendingSwap = deps.resolveNishouPendingSwap
    resumeGuixiangPhase = deps.resumeGuixiangPhase
}

export function maybeSkipDiscardPhase(state: GameState, general: GeneralInstance): boolean {
    if (!general.skipDiscardPhase) return false
    general.skipDiscardPhase = false
    addLog(state, `【${getGeneralName(general)}】的【星卜】生效，跳过弃牌阶段`)
    notifyLordJucaiOnSkip(state, general, 'phase')
    finishTurn(state)
    return true
}

export function enterDiscardPhaseOrSkip(state: GameState, general: GeneralInstance): void {
    // 离魂（界貂蝉）：出牌阶段结束须交还 X 张牌（X 为其体力值，不超过获得张数）。
    // 人工窗口：由玩家从当前手牌中自选交还的牌；选定后再回到这里继续阶段结束流程。
    if (general.lihunTargetIndex !== undefined) {
        const lhIdx = general.lihunTargetIndex
        const lhDebt = Math.max(0, general.lihunDebt ?? 0)
        general.lihunTargetIndex = undefined
        general.lihunDebt = undefined
        const lhTarget = state.generals[lhIdx]
        const lhNeed = Math.min(lhDebt, general.hand.length)
        if (lhNeed > 0 && lhTarget?.alive) {
            askPickCard(state, general, 'diaochan_jie_lihun_return', '离魂',
                `选择交还给【${getGeneralName(lhTarget)}】的${lhNeed}张牌`, {
                    count: lhNeed,
                    minCount: lhNeed,
                    mode: 'give',
                    candidateCardIds: general.hand.map(c => c.id),
                    extra: {
                        lihun_owner: state.generals.indexOf(general),
                        lihun_target: lhIdx,
                        lihun_debt: lhNeed,
                        mandatory: true,
                    },
                })
            addLog(state, `【${getGeneralName(general)}】【离魂】选择交还给【${getGeneralName(lhTarget)}】的${lhNeed}张牌`)
            return
        }
        const lhBack: Card[] = []
        for (const c of [...general.hand].sort((a, b) => cardKeepValue(a) - cardKeepValue(b))) {
            if (lhBack.length >= lhDebt) break
            const idx = general.hand.indexOf(c)
            if (idx < 0) continue
            lhBack.push(general.hand.splice(idx, 1)[0])
        }
        if (lhBack.length > 0) {
            if (lhTarget?.alive) {
                lhTarget.hand.push(...lhBack)
                addLog(state, `【${getGeneralName(general)}】【离魂】将该阶段获得的${lhBack.length}张牌交还给【${getGeneralName(lhTarget)}】`)
            } else {
                enterDiscardPile(state, ...lhBack)
            }
            markCardStateBaseline(state, general)
        }
    }
    // 激峭（孙翊）：置于武将牌上的“激峭”牌直到此阶段结束
    clearSunyiJiqiaoPhaseEnd(state)
    // 灵犀（曹宪）：出牌阶段结束时可将至多体力上限张牌置于武将牌上（响应后重入本函数续接）
    maybeCaoxianLingxiEndPhase(state, general)
    if (state.pendingResponseQueue.length > 0) return
    // 独断（谋鲁肃）：出牌阶段结束，按本回合的阶段计划决定下一步
    if (duduanAtBoundary(state, general, 'discard')) return
    // 贵相（族吴苋）：出牌阶段被替换进别处后重新开出的额外出牌阶段结束时，
    // 要续接被替换阶段的下一个阶段，而不是直接跳到弃牌阶段。
    if (general.guixiangResumePhase) {
        resumeGuixiangPhase(state, general)
        return
    }
    // 离叛（SP许攸）：额外出牌阶段结束时，势力相同的其他角色依次可对其使用【决斗】
    if (general.lipanExtraPhase) {
        general.lipanExtraPhase = false
        startLipanBackfirePhase(state, general)
        return
    }
    if (state.pendingResponseQueue.length > 0) return
    // 智诫（甘夫人）：出牌阶段结束时结算本阶段获得与弃置张数
    maybeGanfurenZhijiePhaseEnd(state, general)
    // 暴喝（SP张飞）：任意角色出牌阶段结束时可发动
    if (maybeBaoheEnd(state, general)) return
    // 闺忌（星孙尚香）：其下个出牌阶段结束时可再次交换手牌
    if (maybeGuijiBackEnd(state, general)) return
    // 辖命（刘辩）：出牌阶段结束时可交给一名其他角色一张手牌
    if (maybeXiamingEnd(state, general)) return
    // 屯储（李丰）：出牌阶段结束时，可将任意张手牌置于武将牌上称为“粮”
    triggerTunchu(state, general)
    if (state.pendingResponseQueue.length > 0) return
    // 照骨镜（宝物）：出牌阶段结束时，可展示一张基本牌或普通锦囊牌，然后视为使用之
    if (maybeZhaoguMirrorEnd(state, general)) return
    // 匡弼（界孙登）：出牌阶段结束时，把剩余“匡弼”牌归还原角色
    maybeKuangbiEnd(state, general)
    // 牙镰（谋祝融）：出牌阶段结束时结算
    maybeZhurongMouYalian(state, general, 'action')
    // 急攻（界郭图逢纪）：阶段结束时，若本阶段造成的伤害不小于摸的牌数，回复1点体力
    // 手牌上限保持到本回合结束（弃牌阶段仍按伤害值计算），只在结算回复后清掉摸牌记录
    if (hasSkillById(general, 'guotu_jie_jigong') && general.jigongActive
        && general.jigongDrawn !== undefined) {
        const jgDamage = general.damageDealtThisTurn ?? 0
        const jgDrawn = general.jigongDrawn
        general.jigongDrawn = undefined
        if (jgDamage >= jgDrawn) {
            recoverHp(state, general, 1)
            addLog(state, `【${getGeneralName(general)}】【急攻】：本阶段造成${jgDamage}点伤害，不小于摸的${jgDrawn}张牌，回复1点体力`)
        } else {
            addLog(state, `【${getGeneralName(general)}】【急攻】：本阶段造成${jgDamage}点伤害，小于摸的${jgDrawn}张牌，不回复体力`)
        }
    }
    // 馈珠（李肃）：出牌阶段结束时，可将手牌摸至与一名其他角色相同（至多五张），然后二选一
    if (hasSkillById(general, 'lisu_kuizhu')
        && general.lisuKuizhuPhaseKey !== currentPhaseKey(state)) {
        const kuizhuCands = state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g }) => g.alive && g !== general)
            .map(({ idx }) => idx)
        if (kuizhuCands.length > 0) {
            general.lisuKuizhuPhaseKey = currentPhaseKey(state)
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'lisu_kuizhu',
                    skillName: '馈珠',
                    description: '将手牌摸至与一名其他角色相同（至多五张），然后选择一项：移去1个“珠”，或令其对其攻击范围内的一名角色造成1点伤害',
                    candidateIndices: kuizhuCands,
                },
            })
            addLog(state, `【${getGeneralName(general)}】可发动【馈珠】`)
            return
        }
    }
    // 绝途（族杨众）：弃牌阶段开始时先选择每种花色各留一张，其余流程等它结算完再回来
    if (triggerJueTu(state, general)) return
    // 渐专（谋曹爽）：本阶段四个选项都选过后，于本阶段结束时随机删除一个选项
    triggerJianzhuanPhaseEnd(state, general)
    // 周旋（SP张郃）：出牌阶段结束时，把上个回合置入的“旋”收回手牌
    if (hasSkillById(general, 'zhanghe_sp_zhouxuan')
        && general.zhouxuanTurn !== undefined
        && general.zhouxuanTurn < (state.turnSerial ?? 0)
        && (general.generalPile?.length ?? 0) > 0) {
        const zxBack = general.generalPile!.splice(0)
        general.hand.push(...zxBack)
        general.zhouxuanTurn = undefined
        addLog(state, `【${getGeneralName(general)}】【周旋】收回${zxBack.length}张“旋”`)
    }
    // 评荐（许劭）：出牌阶段结束，失去此时机获得的技能
    expirePingjian(state, general, 'action')
    // 博览（钟琰）：出牌阶段结束，收回本阶段授予的技能
    expireBolan(state)
    // 引兵（祖茂）：出牌阶段结束时，可将若干张非基本牌置于武将牌上
    if (hasSkillById(general, 'zumao_yinbing')
        && !general.skillsUsedThisTurn.includes('zumao_yinbing_asked')
        && !general.skillsUsedThisTurn.includes('zumao_yinbing')) {
        const nonBasic = [
            ...general.hand.filter(c => c.category !== CardCategory.BASIC),
            ...Object.values(general.equip)
                .filter((c): c is Card => !!c && c.category !== CardCategory.BASIC),
        ]
        if (nonBasic.length > 0) {
            general.skillsUsedThisTurn.push('zumao_yinbing_asked')
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'zumao_yinbing',
                    skillName: '引兵',
                    description: `将若干张非基本牌置于武将牌上（至少一张，现有${nonBasic.length}张可选）`,
                    zumao_yinbing_max: nonBasic.length,
                    candidateCardIds: nonBasic.map(c => c.id),
                },
            })
            addLog(state, `【${getGeneralName(general)}】可发动【引兵】`)
            return
        }
    }
    // 周旋①（SP张郃）：弃牌阶段开始时，可将至多五张手牌置于武将牌上，称为“旋”
    if (hasSkillById(general, 'zhanghe_sp_zhouxuan')
        && general.zhouxuanAskedTurn !== state.turnSerial
        && general.hand.length > 0) {
        const zxMax = Math.min(5, general.hand.length)
        general.zhouxuanAskedTurn = state.turnSerial
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'zhanghe_sp_zhouxuan',
                skillName: '周旋',
                description: `将至多${zxMax}张手牌置于武将牌上，称为“旋”`,
                zhanghe_sp_zhouxuan_max: zxMax,
                candidateCardIds: general.hand.map(c => c.id),
            },
        })
        addLog(state, `【${getGeneralName(general)}】可发动【周旋】`)
        return
    }
    // 贵相（族吴苋）：第 X 个阶段改为出牌阶段
    if (maybeGuixiang(state, general, 'discard')) return
    // 泥首（屈晃）：本阶段结束，执行待结算的手牌交换
    resolveNishouSwaps(state)
    // 逐日（谋姜维）：出牌阶段结束时手牌数变化则拼点
    maybeZhuri(state, general)
    // 叛侵（SP孟获）：出牌阶段结束时，可将本阶段弃置的牌当【南蛮入侵】使用
    if (general.panqinOwned && (general.panqinDiscardIds?.length ?? 0) > 0
        && general.panqinPhaseKey === 'action' && general.panqinAskedPhase !== 'action') {
        general.panqinAskedPhase = 'action'
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'menghuo_sp_panqin', skillName: '叛侵',
                description: `将本阶段弃置的${general.panqinDiscardIds!.length}张牌当【南蛮入侵】使用？`,
                menghuo_panqin_ownerIndex: state.generals.indexOf(general),
                menghuo_panqin_count: general.panqinDiscardIds!.length,
                menghuo_panqin_resume: 'action',
            },
        })
        addLog(state, `【${getGeneralName(general)}】可发动【叛侵】`)
        return
    }
    // 素俭（邓芝）：弃牌阶段改为分配/弃置本回合未获得的牌
    if (hasSkillById(general, 'dengzhi_sujian')) {
        const sjGained = new Set(general.gainedCardIdsThisTurn ?? [])
        const sjEligible = general.hand.filter(c => !sjGained.has(c.id))
        if (sjEligible.length > 0) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'dengzhi_sujian', skillName: '素俭',
                    description: '选择本回合未获得的牌：分配给其他角色，或弃置并令一名其他角色弃等量牌',
                    options: [
                        { action: 'sujian_give', label: '分配给其他角色' },
                        { action: 'sujian_discard', label: '弃置并令一名其他角色弃等量牌' },
                    ],
                    dengzhi_sujian_eligibleIds: sjEligible.map(c => c.id),
                },
            })
            addLog(state, `【${getGeneralName(general)}】可发动【素俭】`)
            return
        }
    }
    // 清忠（鲁芝）：本阶段结束时，与手牌数最少的角色交换手牌
    if (general.qingzhongActive) {
        general.qingzhongActive = false
        const qzAlive = state.generals.filter(g => g.alive)
        const qzMin = Math.min(...qzAlive.map(g => g.hand.length))
        const qzCands = qzAlive.filter(g => g !== general && g.hand.length === qzMin)
        if (qzCands.length === 1) {
            swapQingzhongHands(state, general, qzCands[0])
        } else if (qzCands.length > 1) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_CHOOSE_TARGET,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'luzhi_qingzhong',
                    skillName: '清忠',
                    description: '选择一名手牌数最少的角色交换手牌',
                    candidateIndices: qzCands.map(g => state.generals.indexOf(g)),
                    mandatory: true,
                    endPhase: true,
                },
            })
            addLog(state, `【${getGeneralName(general)}】发动【清忠】，选择交换手牌的角色`)
            return
        }
        // 手牌数最少者只有自己时，交换对象只能是自己，视为无变化
    }
    // 缔盟（界鲁肃）：此阶段结束时弃置 X 张牌（X 为两名角色交换前的牌数差）
    if (hasSkillById(general, 'lusu_jie_dimeng') && (general.dimengDebt ?? 0) > 0) {
        let debt = general.dimengDebt ?? 0
        general.dimengDebt = 0
        const dropped: Card[] = []
        for (const c of [...general.hand].sort((a, b) => a.value - b.value)) {
            if (debt <= 0) break
            const idx = general.hand.indexOf(c)
            if (idx < 0) continue
            general.hand.splice(idx, 1)
            enterDiscardPile(state, c)
            dropped.push(c)
            debt--
        }
        if (dropped.length > 0) {
            addLog(state, `【${getGeneralName(general)}】【缔盟】弃置${dropped.length}张牌`)
            markCardStateBaseline(state, general)
        }
    }
    // 司敌（SP曹真）：出牌阶段结束时
    if (triggerCaozhenSpSidiActionEnd(state, general)) return
    // 观微（潘濬）：出牌阶段结束时，本回合使用过至少两张同花色的牌
    triggerGuanwei(state, general)
    triggerDuanweiLangmieActionEnd(state, general)
    if (state.pendingResponseQueue.length > 0) return
    // 乘流（王濬）：弃牌阶段改为换手牌并对失去牌的角色造成伤害
    if (maybeWangjunChengliu(state, general)) return
    // 克己（SP吕蒙）：弃置 1 张牌，把弃牌阶段换成摸牌阶段
    if (maybeLvmengSpKeji(state, general)) return
    // 积谷（祖逖）：本出牌阶段未使用【杀】则跳过弃牌阶段，之后各出牌阶段出杀次数 +1
    if (maybeZutiJiguSkipDiscard(state, general)) {
        notifyLordJucaiOnSkip(state, general, 'phase')
        finishTurn(state)
        return
    }
    // 克己（界吕蒙）：本回合未使用或打出过【杀】时，跳过弃牌阶段
    if (hasSkillById(general, 'lvmeng_jie_keji')
        && state.attackUsedThisTurn === 0
        && !(general.basicUsedThisTurn ?? []).includes('attack')) {
        addLog(state, `【${getGeneralName(general)}】发动【克己】，跳过弃牌阶段`)
        notifyLordJucaiOnSkip(state, general, 'phase')
        finishTurn(state)
        return
    }
    // 巧变（张郃）：弃牌阶段入口询问是否弃一张手牌跳过弃牌阶段
    if (maybeQiaobian(state, general, 'discard')) return
    // 奋励（朱桓）：装备区里有牌且数量为全场最多，可跳过弃牌阶段
    if (hasSkillById(general, 'zhuhuan_fenli')
        && !general.skillsUsedThisTurn.includes('zhuhuan_fenli_discard')
        && isEquipMaxOverall(state, general)) {
        general.skillsUsedThisTurn.push('zhuhuan_fenli_discard')
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'zhuhuan_fenli_discard',
                skillName: '奋励',
                description: '你的装备区牌数为全场最多：跳过弃牌阶段？',
            },
        })
        addLog(state, `【${getGeneralName(general)}】可发动【奋励】跳过弃牌阶段`)
        return
    }
    if (maybeSkipDiscardPhase(state, general)) return
    enterDiscardPhase(state, general)
    if (state.pendingResponseQueue.length === 0 && general.hand.length <= getHandLimit(general, state.generals)) {
        finishTurn(state)
    }
}

export function continueAfterYanyu(state: GameState): void {
    const general = getActiveGeneral(state)
    if (!general) return
    if (state.pendingResponseQueue.length > 0) return
    if (maybeSkipDiscardPhase(state, general)) return
    enterDiscardPhase(state, general)
    if (state.pendingResponseQueue.length === 0 && general.hand.length <= getHandLimit(general, state.generals)) finishTurn(state)
}

export function continueAfterZhouxuan(state: GameState): void {
    const general = getActiveGeneral(state)
    if (!general) return
    if (state.pendingResponseQueue.length > 0) return
    if (maybeSkipDiscardPhase(state, general)) return
    enterDiscardPhase(state, general)
    if (state.pendingResponseQueue.length === 0 && general.hand.length <= getHandLimit(general, state.generals)) finishTurn(state)
}

export function proceedAfterShuomeng(state: GameState): void {
    const general = getActiveGeneral(state)
    if (!general) return
    if (maybeSkipDiscardPhase(state, general)) return
    enterDiscardPhase(state, general)
    if (state.pendingResponseQueue.length === 0 && general.hand.length <= getHandLimit(general, state.generals)) finishTurn(state)
}

export function enterDiscardPhase(state: GameState, general: GeneralInstance): void {
    state.turnPhase = TurnPhase.DISCARD
    general.discardedHandThisPhase = 0
    // 宗室（刘表）：本阶段的效果改为重铸一张牌（不按手牌上限弃牌）
    if (maybeZongshiDiscard(state, general)) return
    // ☆庸肆②（李严）：弃牌阶段开始时弃置X张牌（X为场上势力数），结算后回到本函数
    if (triggerYongsiDiscard(state, general)) return
    // 震泽（公孙度）：弃牌阶段开始时二选一
    if (askGongsunduZhenze(state, general)) return
    // 润微 / 锦帆：弃牌阶段开始时的可选技能，先询问；确认后由 resumeDiscardPhase 续接
    if (askDiscardStartSkills(state, general)) return
    continueDiscardPhase(state, general)
}

/** 弃牌阶段开始时的可询问技能（默识 → 润微 → 锦帆）；有询问挂起时返回 true */
function askDiscardStartSkills(state: GameState, general: GeneralInstance): boolean {
    if (askCaiwenjiSpMoshi(state, general)) return true
    if (askLuyushengRunwei(state, general)) return true
    if (askJinfan(state, general)) return true
    return false
}

/** 默识（SP蔡文姬）：弃牌阶段开始时，将一张牌（手牌或装备区）当本回合出牌阶段用过的第一/第二张基本牌或普通锦囊使用 */
function askCaiwenjiSpMoshi(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkillById(general, 'caiwenji_sp_moshi')) return false
    if (general.skillsUsedThisTurn.includes('caiwenji_sp_moshi_asked')) return false
    const list = general.moshiCards ?? []
    if (list.length === 0) return false
    if (general.hand.length === 0 && !Object.values(general.equip).some(Boolean)) return false
    general.skillsUsedThisTurn.push('caiwenji_sp_moshi_asked')
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'caiwenji_sp_moshi', skillName: '默识',
            description: `将一张牌当${cardDisplayName({ name: list[0].name } as Card)}使用`,
            caiwenji_sp_moshi_stage: 0,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【默识】`)
    return true
}

/** 询问都结算完后继续弃牌阶段；返回是否已直接结束回合 */
export function resumeDiscardPhase(state: GameState, general: GeneralInstance): boolean {
    if (state.pendingResponseQueue.length > 0) return false
    if (!general.alive) return true
    if (askDiscardStartSkills(state, general)) return false
    return continueDiscardPhase(state, general)
}

function continueDiscardPhase(state: GameState, general: GeneralInstance): boolean {
    syncJinfanLing(state)
    // 贪惰（糜芳）：需要弃牌的弃牌阶段改为摸牌阶段（摸牌阶段的基础 2 张）
    if (tryMifangTanduo(state, general, getHandLimit(general, state.generals), () => drawCards(state, 2))) {
        finishTurn(state)
        return true
    }
    // 善断（周处）：弃牌阶段开始时分配手牌上限
    if (maybeShanduanPhase(state, general, 'discard')) return false
    // 雄进（星董卓）：弃牌阶段开始时弃置全部基本牌 / 非基本牌
    maybeXiongjinDiscardPhase(state, general)
    return false
}

/** 润微（陆郁生）：已受伤角色弃牌阶段开始时，令其摸一张（上限-1）或弃一张（上限+1） */
function askLuyushengRunwei(state: GameState, general: GeneralInstance): boolean {
    const owner = state.generals.find(g => g.alive && hasSkillById(g, 'luyusheng_runwei'))
    if (!owner) return false
    if (!general.alive || general.hp >= general.maxHp) return false
    if (general.skillsUsedThisTurn.includes('luyusheng_runwei_discard')) return false
    general.skillsUsedThisTurn.push('luyusheng_runwei_discard')
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(owner),
        context: {
            skillId: 'luyusheng_runwei',
            skillName: '润微',
            description: `令【${getGeneralName(general)}】摸一张牌（其本阶段手牌上限-1）或弃置一张牌（其本阶段手牌上限+1）`,
            options: [
                { action: 'draw', label: '令其摸一张牌，其本阶段手牌上限-1' },
                { action: 'discard', label: '令其弃置一张牌，其本阶段手牌上限+1' },
                { action: 'decline', label: '不发动' },
            ],
            luyusheng_runwei_targetIndex: state.generals.indexOf(general),
            luyusheng_runwei_ownerIndex: state.generals.indexOf(owner),
        },
    })
    addLog(state, `【${getGeneralName(owner)}】可发动【润微】（目标【${getGeneralName(general)}】）`)
    return true
}

const confirmLuyushengRunwei: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const targetIdx = (ctx.luyusheng_runwei_targetIndex as number | undefined) ?? -1
    const target = state.generals[targetIdx]
    const ownerIdx = (ctx.luyusheng_runwei_ownerIndex as number | undefined) ?? -1
    const owner = state.generals[ownerIdx]
    const action = String(data.action ?? 'decline')
    if (action === 'decline' || !target?.alive || !owner?.alive) {
        state.pendingResponseQueue.shift()
        resumeDiscardPhase(state, target ?? general)
        return
    }
    if (action === 'draw') {
        state.pendingResponseQueue.shift()
        luyushengRunweiApply(state, target, owner, 'draw')
        resumeDiscardPhase(state, target)
        return
    }
    if (target.hand.length === 0) {
        state.pendingResponseQueue.shift()
        luyushengRunweiApply(state, target, owner, 'discard')
        resumeDiscardPhase(state, target)
        return
    }
    // 弃牌由目标自选：换成本人的选牌询问
    state.pendingResponseQueue.shift()
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: targetIdx,
        context: {
            skillId: 'luyusheng_runwei_pick',
            skillName: '润微',
            description: '弃置一张手牌（你本阶段手牌上限+1）',
            count: 1,
            minCount: 1,
            mode: 'discard',
            luyusheng_runwei_targetIndex: targetIdx,
            luyusheng_runwei_ownerIndex: ownerIdx,
        },
    })
}

const pickLuyushengRunwei: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const id = (data.cardIds?.[0] ?? data.cardId) as string | undefined
    const card = id ? general.hand.find(c => c.id === id) : undefined
    if (card) {
        general.hand = general.hand.filter(c => c.id !== card.id)
        discardCardsOf(state, general, [card])
    }
    const owner = state.generals[(ctx.luyusheng_runwei_ownerIndex as number | undefined) ?? -1]
    if (owner) luyushengRunweiApply(state, general, owner, 'discard', card)
    resumeDiscardPhase(state, general)
}

/** 锦帆①（星甘宁）：弃牌阶段开始时，可将若干张手牌（每种花色一张，至少 1 张、至多三张）置于武将牌上 */
function askJinfan(state: GameState, general: GeneralInstance): boolean {
    if (!general.alive || !hasSkillById(general, 'xingganning_jinfan')) return false
    if (general.skillsUsedThisTurn.includes('xingganning_jinfan_discard')) return false
    const cands = jinfanCandidateCards(general)
    if (cands.length === 0) return false
    general.skillsUsedThisTurn.push('xingganning_jinfan_discard')
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'xingganning_jinfan',
            skillName: '锦帆',
            description: '将若干张手牌置于武将牌上，称为“铃”（至少一张，至多三张，每种花色至多一张）',
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【锦帆】`)
    return true
}

const confirmJinfan: ResponseHandler = (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') {
        resumeDiscardPhase(state, general)
        return
    }
    const cands = jinfanCandidateCards(general)
    if (cands.length === 0) {
        resumeDiscardPhase(state, general)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'xingganning_jinfan_pick',
            skillName: '锦帆',
            description: '选择若干张手牌（至少一张、至多三张，每种花色至多一张）置于武将牌上',
            count: Math.min(3, cands.length),
            minCount: 1,
            mandatory: true,
            candidateCardIds: cands.map(c => c.id),
        },
    })
}

const pickJinfan: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending)
    const cands: Card[] = ((ctx.candidateCardIds as string[] | undefined) ?? [])
        .map(id => general.hand.find(c => c.id === id))
        .filter((c): c is Card => !!c)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    const picked = ids.map(id => cands.find(c => c.id === id)).filter((c): c is Card => !!c)
    if (picked.length === 0) return { error: '请选择至少一张手牌' }
    // 每种花色至多一张：超出部分按原顺序截掉，避免 AI 反复选到同花色而卡在询问
    const suits = new Set<CardSuit>()
    const legal: Card[] = []
    for (const c of picked) {
        if (suits.has(c.suit) || legal.length >= 3) continue
        suits.add(c.suit)
        legal.push(c)
    }
    state.pendingResponseQueue.shift()
    placeJinfanCards(state, general, legal)
    resumeDiscardPhase(state, general)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'luyusheng_runwei', confirmLuyushengRunwei)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'luyusheng_runwei_pick', pickLuyushengRunwei)
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'xingganning_jinfan', confirmJinfan)
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'xingganning_jinfan_pick', pickJinfan)

const pickLihunReturn: ResponseHandler = (state, general, pending, data) => {
    const ctx = pendingCtx(pending) as any
    const owner = state.generals[(ctx.lihun_owner as number | undefined) ?? state.generals.indexOf(general)] ?? general
    const target = state.generals[(ctx.lihun_target as number | undefined) ?? -1]
    const debt = Math.max(0, (ctx.lihun_debt as number | undefined) ?? 0)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    const picked: Card[] = []
    for (const id of ids) {
        const c = owner.hand.find(x => x.id === id)
        if (c && !picked.includes(c)) picked.push(c)
        if (picked.length >= debt) break
    }
    if (picked.length < debt) return { error: `请选择${debt}张手牌交还` }
    state.pendingResponseQueue.shift()
    if (!owner.alive) return
    owner.hand = owner.hand.filter(c => !picked.some(x => x.id === c.id))
    if (target?.alive) {
        target.hand.push(...picked)
        addLog(state, `【${getGeneralName(owner)}】【离魂】将${picked.map(cardFullName).join('、')}交还给【${getGeneralName(target)}】`)
    } else {
        enterDiscardPile(state, ...picked)
    }
    markCardStateBaseline(state, owner)
    enterDiscardPhaseOrSkip(state, owner)
}
registerSkillResponse(ResponseType.SKILL_PICK_CARD, 'diaochan_jie_lihun_return', pickLihunReturn)

export function handleDiscard(
    state: GameState,
    playerId: string,
    cardIds: string[]
): { error: string } | void {
    const general = getActiveGeneral(state)
    if (!general || general.playerId !== playerId) return { error: '不是你的回合' }
    if (state.turnPhase !== TurnPhase.DISCARD) return { error: '现在不是弃牌阶段' }

    const handLimit = getHandLimit(general, state.generals)
    const mustDiscard = general.hand.length - handLimit

    if (mustDiscard <= 0) {
        finishTurn(state)
        return
    }

    // 鸾锁（神庞统）：本回合所有角色不能弃置手牌 → 弃牌阶段直接结束
    if (luansuoBlocksHandDiscard(state)) {
        addLog(state, `【${getGeneralName(general)}】受【鸾锁】影响，不能弃置手牌，弃牌阶段结束`)
        finishTurn(state)
        return
    }
    // 鸡肋（杨修）：所有手牌都是被声明类别时无法继续弃置，直接结束弃牌阶段
    if (general.hand.every(c => jileiLocksCard(general, c))) {
        addLog(state, `【${getGeneralName(general)}】受【鸡肋】影响，不能弃置此类手牌，弃牌阶段结束`)
        finishTurn(state)
        return
    }

    if (cardIds.length === 0) return { error: '请选择要弃置的牌' }
    if (cardIds.length > mustDiscard) return { error: `最多弃置 ${mustDiscard} 张牌` }
    if (new Set(cardIds).size !== cardIds.length) return { error: '弃牌选择重复' }

    // 先校验全部手牌存在，避免中途失败留下半弃状态
    for (const id of cardIds) {
        const card = general.hand.find(c => c.id === id)
        if (!card) return { error: `手牌中没有牌 ${id}` }
        // 黠慧（董白）：体力值减少前不能弃置带“黠慧”标记的牌
        if (xiahuiLocksCard(general, card)) {
            return { error: `【黠慧】：体力值减少前不能弃置${cardFullName(card)}` }
        }
        if (jileiLocksCard(general, card)) {
            return { error: `【鸡肋】：不能弃置${cardFullName(card)}` }
        }
    }

    const discarded: Card[] = []
    for (const id of cardIds) {
        const idx = general.hand.findIndex(c => c.id === id)
        discarded.push(general.hand.splice(idx, 1)[0])
    }
    // 统一弃牌原语：进入弃牌堆并触发「一次性弃置」钩子（兼虑）
    discardCardsOf(state, general, discarded)
    // 授符（张宝）：弃牌阶段弃置至少两张与“箓”同类型的牌时，“箓”进入弃牌堆
    checkZhangbaoLuDiscard(state, general, discarded)
    // 逐武将计量：这批是弃牌阶段的被迫弃牌，冲减牌差而不是“把牌换成效果”
    noteDiscardPhaseCards(state, general, discarded.length)
    // 弃牌阶段的超量弃置是公开信息：被迫弃掉桃/无懈/闪，说明手里这类牌不止一张。
    // AI 的手牌概率模型据此抬高「对手仍有这类牌」的估计（public-events → ai-memory）。
    const discardOwner = state.generals.indexOf(general)
    for (const c of discarded) {
        const surplus = surplusKindOf(c)
        if (surplus) noteSurplusDiscard(state, discardOwner, surplus, 1)
    }
    // 燕语（界夏侯氏）：本阶段失去【杀】的计数（弃牌也算失去）
    for (const c of discarded) noteYanyuSlashLost(state, general, c)
    triggerZhangxingcaiShenxian(state, general, discarded)
    triggerBinglueDiscard(state, general, discarded)
    sweepXujingEjianLoss(state)
    // 落英（界曹植）：其他角色因弃置置入弃牌堆的牌
    askLuoying(state, discarded, general)
    // 弃牌已在下面显式判定屯田；先把基线推进到弃牌后的手牌，
    // 避免回合切换后的界面刷新把同一批弃牌误判成回合外失去牌。
    markCardStateBaseline(state, general)
    maybeChunlaoPickup(state, general, discarded)
    general.discardedHandThisPhase = (general.discardedHandThisPhase ?? 0) + discarded.length
    // 忍戒（神司马懿）：锁定技，弃牌阶段弃置手牌后获得等量“忍”
    if (discarded.length > 0 && hasSkillById(general, 'simayi_shen_renjie')) {
        general.renjieMarks = (general.renjieMarks ?? 0) + discarded.length
        addLog(state, `【${getGeneralName(general)}】【忍戒】弃置${discarded.length}张手牌，获得${discarded.length}枚“忍”（共${general.renjieMarks}枚）`)
    }
    // 叛侵（SP孟获）：记录本阶段弃置的牌
    if (general.panqinOwned) {
        if (general.panqinPhaseKey !== 'discard') {
            general.panqinPhaseKey = 'discard'
            general.panqinDiscardIds = []
            general.panqinAskedPhase = undefined
        }
        general.panqinDiscardIds = [...(general.panqinDiscardIds ?? []), ...discarded.map(c => c.id)]
    }

    const cardNames = discarded.map(c => cardFullName(c)).join('、')
    addLog(state, `【${getGeneralName(general)}】弃置了 ${discarded.length} 张牌：${cardNames}`)

    // 固政（界张昭张纮）：其他角色至少两张牌因弃置进入弃牌堆后
    maybeZhangzhaoGuzhengDiscard(state, general, discarded)

    // 旋风（凌统）：弃牌阶段弃置至少两张牌后，可弃置至多两名其他角色各一张牌
    if (hasSkillById(general, 'lingtong_xuanfeng') && discarded.length >= 2) {
        triggerXuanfeng(state, general, true)
    }

    // 屯田（界邓艾）：回合内弃置【杀】后判定
    for (const c of discarded) {
        if (isSlashLikeCard(c)) checkTuntian(state, general, c)
    }

    // 慎断（韩浩史涣）：黑色基本牌因弃置进入弃牌堆时，可当无距离限制的【兵粮寸断】使用
    triggerShenduan(state, general, discarded)

    // 激昂②（界孙策）：红杀/决斗因弃置进入弃牌堆
    triggerJiangJieDiscard(state, discarded)

    // 纵玄（界虞翻）：自己弃置时，或上家的牌每回合第一次因弃置进入弃牌堆时，
    // 可将其中任意张牌置于牌堆顶
    maybeZongxuan(state, general, discarded)

    // 死谏（势田丰）：失去最后一张手牌后
    if (general.hand.length === 0 && discarded.length > 0) maybeTianfengSijian(state, general)

    // 连营（界陆逊）：失去最后的手牌后，可令至多 X 名角色各摸一张牌（X 为此次失去的手牌数）
    if (hasSkillById(general, 'luxun_jie_lianying') && general.hand.length === 0
        && discarded.length > 0 && state.deck.length > 0) {
        const candidates = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive)
            .map(({ i }) => i)
        const maxTargets = Math.min(discarded.length, candidates.length)
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'luxun_jie_lianying',
                skillName: '连营',
                description: `你失去了最后的手牌，可令至多${maxTargets}名角色各摸一张牌`,
                luxun_jie_lianying_max: maxTargets,
                targetSelectOnActivate: true,
                minTargets: 1,
                maxTargets,
                targetCandidates: candidates,
                luxun_jie_lianying_discardPhase: true,
            },
        })
        addLog(state, `【${getGeneralName(general)}】可发动【连营】`)
        return
    }

    // 允许分多次弃置：弃够为止，未弃完则停留在弃牌阶段
    if (general.hand.length > handLimit) {
        addLog(state, `【${getGeneralName(general)}】还需弃置 ${general.hand.length - handLimit} 张牌`)
        return
    }
    // 伤逝（界张春华）：弃牌阶段弃牌后，若手牌低于已损失的体力值，询问是否摸至该值
    if (hasSkillById(general, 'zhangchunhua_shangshi')) {
        const lost = resolveSkillX(state, general, 'zhangchunhua_shangshi', 'x', general.maxHp - general.hp)
        if (lost > 0 && general.hand.length < lost
            && !state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'zhangchunhua_shangshi')) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'zhangchunhua_shangshi',
                    skillName: '伤逝',
                    description: `将手牌摸至${lost}张（X为你已损失的体力值）`,
                    zhangchunhua_shangshi_target: lost,
                    zhangchunhua_shangshi_discardPhase: true,
                },
            })
            return
        }
    }
    finishDiscardPhaseTail(state)
}

/**
 * 弃牌阶段的询问（屯田、伤逝、纵玄…）结算完之后统一走这里：
 * 只有「仍在弃牌阶段、没有待响应、已无需再弃」三条同时成立才结束回合。
 * 少了这个守卫的调用点会让玩家停在「还需弃 0 张」且没有按钮可点的死局里。
 */
export function finishDiscardPhaseIfSettled(state: GameState): boolean {
    if (state.turnPhase !== TurnPhase.DISCARD) return false
    if (state.pendingResponseQueue.length > 0) return false
    const general = getActiveGeneral(state)
    if (!general || !general.alive) return false
    if (general.hand.length > getHandLimit(general, state.generals)) return false
    finishDiscardPhaseTail(state)
    return true
}

export function finishDiscardPhaseTail(state: GameState): void {
    const general = getActiveGeneral(state)
    if (!general) return
    // 旋风等技能的询问尚未结算时，先等玩家响应
    if (state.pendingResponseQueue.length > 0) return
    // 说盟（孙乾）/ 偏宠（闪郭照）：弃牌阶段结束的检查点
    if (maybePianchongPhaseEnd(state, 'discard') || maybeShuomengPhaseEnd(state, 'discard')) return
    // 取书（袁涣）：本回合的弃牌阶段结束时，依次使用本阶段弃置的基本牌
    if (maybeYuanhuanQushuDiscardBasics(state, general)) return
    // 勤慎（孙资刘放）：弃牌阶段结束时按本回合缺失花色摸牌
    if (maybeQinshenDiscardEnd(state, general)) return
    runPhaseEndHooks(state)
    // 溃诛（界孙亮）：本阶段有牌不因使用进入弃牌堆时询问
    if (maybeKuizhuPhaseEnd(state, general)) return
    // 叛侵（SP孟获）：弃牌阶段结束时，可将本阶段弃置的牌当【南蛮入侵】使用
    if (general.panqinOwned && (general.panqinDiscardIds?.length ?? 0) > 0
        && general.panqinPhaseKey === 'discard' && general.panqinAskedPhase !== 'discard') {
        general.panqinAskedPhase = 'discard'
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'menghuo_sp_panqin', skillName: '叛侵',
                description: `将本阶段弃置的${general.panqinDiscardIds!.length}张牌当【南蛮入侵】使用？`,
                menghuo_panqin_ownerIndex: state.generals.indexOf(general),
                menghuo_panqin_count: general.panqinDiscardIds!.length,
                menghuo_panqin_resume: 'discard',
            },
        })
        addLog(state, `【${getGeneralName(general)}】可发动【叛侵】`)
        return
    }
    // 再起（界孟获）：弃牌阶段结束时，令至多 X 名角色各摸一张或令其回复 1 点体力
    if (maybeMenghuoJieZaiqi(state, general)) return
    // 止啼②（神张辽）：其他角色的弃牌阶段结束时，若其有被废除的装备栏，弃置其区域内的等量张牌
    const abolishedCount = ((general.abolishedSlots ?? []) as string[]).length
    if (abolishedCount > 0) {
        const zhitiOwner = state.generals.find(g => g.alive && g !== general
            && hasSkillById(g, 'zhangliao_shen_zhiti') && g.zhitiTurn !== state.turnSerial)
        if (zhitiOwner) {
            zhitiOwner.zhitiTurn = state.turnSerial
            // 止啼拆牌优先挑敌方下一轮输出牌：杀 / 进攻锦囊 > 其他锦囊 > 装备 > 闪桃等防御牌；
            // 手牌按价值排序后从高到低弃，装备区、判定区依次兜底。
            const zhitiRank = (c: Card): number => {
                if (isSlashLikeCard(c)) return 100
                if (c.category === CardCategory.TRICK) {
                    if ([String(TrickCardName.DUEL), String(TrickCardName.FIRE_ATTACK), String(TrickCardName.ARROWS),
                        String(TrickCardName.BARBARIANS), String(TrickCardName.DISMANTLE), String(TrickCardName.STEAL)]
                        .includes(String(c.name))) return 80
                    return 50
                }
                if (c.category === CardCategory.EQUIPMENT) return 40
                return 20
            }
            const zhitiHand = [...general.hand].sort((a, b) => zhitiRank(b) - zhitiRank(a)
                || (b.value ?? 0) - (a.value ?? 0))
            const zhitiEquips = Object.entries(general.equip)
                .filter(([, c]) => !!c)
                .map(([slot, c]) => ({ slot, c: c as Card }))
                .sort((a, b) => zhitiRank(b.c) - zhitiRank(a.c))
            let dropped = 0
            for (let i = 0; i < abolishedCount; i++) {
                const handCard = zhitiHand.shift()
                if (handCard) {
                    general.hand.splice(general.hand.indexOf(handCard), 1)
                    enterDiscardPile(state, handCard)
                    dropped += 1
                    continue
                }
                const equipEntry = zhitiEquips.shift()
                if (equipEntry) {
                    enterDiscardPile(state, equipEntry.c)
                    general.equip[equipEntry.slot as keyof typeof general.equip] = undefined as any
                    dropped += 1
                    continue
                }
                const judgeCard = general.judgeZone.shift()
                if (judgeCard) {
                    enterDiscardPile(state, judgeCard)
                    dropped += 1
                    continue
                }
                break
            }
            if (dropped > 0) {
                addLog(state, `【${getGeneralName(zhitiOwner)}】【止啼】弃置【${getGeneralName(general)}】的${dropped}张牌`)
            }
        }
    }
    // 党伐（SP孙鲁班）：弃牌阶段结束时
    if (maybeSunlubanSpDangfaPhaseEnd(state, 'discard')) return
    finishTurn(state)
}

export function maybeQiaobian(
    state: GameState,
    general: GeneralInstance,
    phase: 'judge' | 'draw' | 'action' | 'discard',
    extra: Record<string, unknown> = {},
): boolean {
    if (!hasSkillById(general, 'zhanghe_qiaobian')) return false
    if (general.hand.length === 0) return false
    const key = `zhanghe_qiaobian_${phase}`
    if (general.skillsUsedThisTurn.includes(key)) return false
    general.skillsUsedThisTurn.push(key)
    const label = phase === 'judge' ? '判定'
        : phase === 'draw' ? '摸牌'
            : phase === 'action' ? '出牌' : '弃牌'
    const reward = phase === 'draw' ? '，并获得至多两名角色的各一张手牌'
        : phase === 'action' ? '，并移动场上的一张牌'
            : ''
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'zhanghe_qiaobian',
            skillName: '巧变',
            description: `弃置一张手牌，跳过${label}阶段${reward}`,
            zhanghe_qiaobian_phase: phase,
            ...extra,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【巧变】跳过${label}阶段`)
    return true
}

export function resolveNishouSwaps(state: GameState): void {
    for (const g of state.generals) resolveNishouPendingSwap(state, g)
}

export function swapQingzhongHands(
    state: GameState,
    general: GeneralInstance,
    target: GeneralInstance,
): void {
    const mine = general.hand.splice(0)
    const theirs = target.hand.splice(0)
    general.hand.push(...theirs)
    target.hand.push(...mine)
    addLog(state, `【${getGeneralName(general)}】发动【清忠】，与【${getGeneralName(target)}】交换手牌`)
}

export function isEquipMaxOverall(state: GameState, general: GeneralInstance): boolean {
    const mine = equipCountOf(general)
    if (mine === 0) return false
    return state.generals.every(
        (g) => !g.alive || g === general || equipCountOf(g) <= mine,
    )
}

export function equipCountOf(general: GeneralInstance): number {
    return Object.values(general.equip).filter(Boolean).length
}

// ── 震泽（公孙度）──
function zhenzeRelation(g: GeneralInstance): number {
    if (g.hand.length > g.hp) return 1
    if (g.hand.length < g.hp) return -1
    return 0
}

function askGongsunduZhenze(state: GameState, general: GeneralInstance): boolean {
    if (!hasSkillById(general, 'gongsundu_zhenze')) return false
    if (general.skillsUsedThisTurn.includes('gongsundu_zhenze_asked')) return false
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'gongsundu_zhenze',
            skillName: '震泽',
            description: '弃牌阶段开始时，你可以选择一项：1.令所有手牌数和体力值的大小关系与你不同的角色失去1点体力；2.令所有手牌数和体力值的大小关系与你相同的角色回复1点体力。',
            options: [
                { action: 'damage', label: '令大小关系不同的角色失去1点体力' },
                { action: 'heal', label: '令大小关系相同的角色回复1点体力' },
                { action: 'decline', label: '不发动' },
            ],
            gongsundu_zhenze_owner: state.generals.indexOf(general),
        },
    })
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'gongsundu_zhenze', (state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const owner = state.generals[Number(ctx.gongsundu_zhenze_owner ?? -1)] ?? general
    const action = String((data as { action?: string }).action ?? 'decline')
    if (owner?.alive && (action === 'damage' || action === 'heal')) {
        const mine = zhenzeRelation(owner)
        for (const g of state.generals) {
            if (!g.alive) continue
            const r = zhenzeRelation(g)
            if (action === 'damage' && r !== mine) {
                loseHp(state, g, 1)
                addLog(state, `【${getGeneralName(owner)}】【震泽】令【${getGeneralName(g)}】失去1点体力`)
            } else if (action === 'heal' && r === mine) {
                recoverHp(state, g, 1)
                addLog(state, `【${getGeneralName(owner)}】【震泽】令【${getGeneralName(g)}】回复1点体力`)
            }
        }
        owner.skillsUsedThisTurn.push('gongsundu_zhenze_asked')
    }
    const active = getActiveGeneral(state) ?? owner
    if (active?.alive) resumeDiscardPhase(state, active)
})


setQinshenDiscardContinuation(finishDiscardPhaseIfSettled)

