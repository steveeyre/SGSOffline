/**
 * 回合收尾（finishTurn）：结算结束阶段的主动技、判定“本回合是否结束”，
 * 然后交给 advanceAfterTurn 切换行动单元/大回合。
 *
 */
import { runPhaseEndHooks } from './game-actions/phase-end-hooks'
import {
    BasicCardName,
    CardSuit,
    GameState,
    GeneralInstance,
    ResponseType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addFx, addLog, getActiveGeneral, getAttackRange } from './game-state'
import { drawCards } from './deck'
import { getGeneralName } from './generals'
import { generalHasSkill as hasSkillById } from './skill-state'
import { maybeYuanlvTurnEnd } from './game-actions/wukuang-skills'
import { maybeFuxiaoTurnEnd } from './game-actions/simayi-sp-skills'
import { maybeZhenjunEndPhase, settleZhenjunEndDraws } from './game-actions/yujin-jie-skills'
import { maybeCaozhenSpSidiEndPhase } from './game-actions/caozhen-sp-skills'
import { maybeKuizhuPhaseEnd } from './game-actions/sunliang-jie-skills'
import { maybeSunlubanSpDangfaPhaseEnd, resolveSunlubanSpDangfaTurnEnd } from './game-actions/sunluban-sp-skills'
import { registerSkillXVariable, resolveSkillX } from './game-actions/skill-x'
import { maybeFangzongEndPhase } from './game-actions/huaman-skills'
import { maybeBeizhuTurnEnd } from './game-actions/sunjun-skills'
import { maybeLvmengSpBotu } from './game-actions/sunquan-sp-skills'
import { beginExtraActionPhase } from './turn-action-phase'
import { drawForTurn } from './turn-phase-flow'
import { registerSkillResponse } from './skill-registry'
import { runEndPhaseSkills } from './turn-end-phase'
import { maybeGuixiang, maybeQinxue } from './turn-judge-phase'
import {
    maybeCaoshuangShanzhuanEnd, maybeMingjieEndUse, maybeWangaiQinliEnd, maybeZhurongMouYalian,
} from './game-actions/wangyun-zu-skills'
import { maybeChendengFengjiEnd, maybeClearGongmou } from './game-actions/huanjie-skills'
import { clearWeilinMarks } from './game-actions/liujinliupei-skills'
import { triggerMengshiTurnEnd } from './game-actions/caoying-skills'
import { maybeWangyuanjiTurnEnd } from './game-actions/wangyuanji-skills'
import { maybeDiaochanSpMihuiHandoff } from './game-actions/jiaxu-sp-skills'
import { maybeZhangyuTurnEnd } from './game-actions/zhangyu-skills'
import { maybeWangchenGaobian } from './game-actions/wangchen-zu-skills'
import { chengongSpMangfuTurnEnd } from './game-actions/chengong-sp-skills'
import { resolvePoisonTurnEnd } from './game-actions/poison-skills'
import { expireDelayedPindians } from './game-actions/delayed-pindian'
import { maybeWenqinHuiqi } from './game-actions/wenqin-skills'
import { maybeRuanjiYonghuaiEnd } from './game-actions/ruanji-skills'
import { returnPojunCards } from './game-actions/xusheng-skills'
import { duduanAtTurnEnd } from './turn-duduan'
import { maybeLiaohuaFuxiEnd } from './game-actions/liaohua-skills'
import { clearHeqiYingjiAtTurnEnd } from './game-actions/brawl-card-skills'
import { newBatchTurnEnd } from './game-actions/brawl-passive-new-skills'
import { clearNewBatchTurnEnd, maybeYangzhiWanyiTurnEnd } from './game-actions/liuling-yuanhuan-fuqian-yangzhi-skills'
import { maybeShuomengPhaseEnd } from './shuomeng'
import { maybePianchongPhaseEnd } from './pianchong'
import { currentPhaseKey, getCentralCards } from './game-actions/base'
import { maybeHanfuJieyingEndPhase } from './game-actions/xiahouhui-guohuai-hanfu-skills'
import { cleanupZhouyuShanMieguoExtraTurnEnd, maybeZhouyuShanMieguoNormalTurnEnd, maybeZhouyuShanXiangErEndPhase } from './game-actions/yanjun-luxun-zhouyu-skills'
import { cleanupDongyunXingBishiExtraTurnEnd, maybeDongyunXingBishiTurnEnd, maybeZhangrangMouLucunTurnEnd } from './game-actions/xing-dongyun-huangzhong-zhangrang-skills'
import { maybeDuanweiLangmieEndPhase } from './game-actions/duanwei-zhangchunhua-sp-skills'
import {
    advanceAfterTurn, maybeTianfengGanggengEnd, triggerDianjun, triggerTuweiReturn,
} from './turn-advance'

export interface TurnFinishDeps {
    triggerLiangyinIn: typeof import('./turn-manager').triggerLiangyinIn
    triggerZhiming: typeof import('./turn-manager').triggerZhiming
    expireBolan: typeof import('./game-actions/index').expireBolan
    maybeJianbaiEnd: typeof import('./game-actions/expansion-cards').maybeJianbaiEnd
    maybeJinjinReturn: typeof import('./game-actions/skill-hooks').maybeJinjinReturn
    maybeMingfangEndPindian: typeof import('./game-actions/skill-hooks').maybeMingfangEndPindian
    maybeShijiEnd: typeof import('./game-actions/skill-hooks').maybeShijiEnd
    maybeXianyingEnd: typeof import('./game-actions/skill-asks-branches').maybeXianyingEnd
    maybeZhuri: typeof import('./game-actions/skill-core').maybeZhuri
    restoreChuanwu: typeof import('./game-actions/index').restoreChuanwu
    triggerChumingTurnEnd: typeof import('./game-actions/skill-hooks').triggerChumingTurnEnd
    triggerGaoshi: typeof import('./game-actions/skill-hooks').triggerGaoshi
    triggerJianjiTurnEnd: typeof import('./game-actions/skill-hooks').triggerJianjiTurnEnd
    triggerKuduDraw: typeof import('./game-actions/skill-hooks').triggerKuduDraw
    triggerLipanTurnEnd: typeof import('./game-actions/skill-hooks').triggerLipanTurnEnd
    triggerZhimeng: typeof import('./game-actions/skill-hooks').triggerZhimeng
}

let triggerLiangyinIn: TurnFinishDeps['triggerLiangyinIn']
let triggerZhiming: TurnFinishDeps['triggerZhiming']
let expireBolan: TurnFinishDeps['expireBolan']
let maybeJianbaiEnd: TurnFinishDeps['maybeJianbaiEnd']
let maybeJinjinReturn: TurnFinishDeps['maybeJinjinReturn']
let maybeMingfangEndPindian: TurnFinishDeps['maybeMingfangEndPindian']
let maybeShijiEnd: TurnFinishDeps['maybeShijiEnd']
let maybeXianyingEnd: TurnFinishDeps['maybeXianyingEnd']
let maybeZhuri: TurnFinishDeps['maybeZhuri']
let restoreChuanwu: TurnFinishDeps['restoreChuanwu']
let triggerChumingTurnEnd: TurnFinishDeps['triggerChumingTurnEnd']
let triggerGaoshi: TurnFinishDeps['triggerGaoshi']
let triggerJianjiTurnEnd: TurnFinishDeps['triggerJianjiTurnEnd']
let triggerKuduDraw: TurnFinishDeps['triggerKuduDraw']
let triggerLipanTurnEnd: TurnFinishDeps['triggerLipanTurnEnd']
let triggerZhimeng: TurnFinishDeps['triggerZhimeng']

export function initTurnFinish(deps: TurnFinishDeps): void {
    triggerLiangyinIn = deps.triggerLiangyinIn
    triggerZhiming = deps.triggerZhiming
    expireBolan = deps.expireBolan
    maybeJianbaiEnd = deps.maybeJianbaiEnd
    maybeJinjinReturn = deps.maybeJinjinReturn
    maybeMingfangEndPindian = deps.maybeMingfangEndPindian
    maybeShijiEnd = deps.maybeShijiEnd
    maybeXianyingEnd = deps.maybeXianyingEnd
    maybeZhuri = deps.maybeZhuri
    restoreChuanwu = deps.restoreChuanwu
    triggerChumingTurnEnd = deps.triggerChumingTurnEnd
    triggerGaoshi = deps.triggerGaoshi
    triggerJianjiTurnEnd = deps.triggerJianjiTurnEnd
    triggerKuduDraw = deps.triggerKuduDraw
    triggerLipanTurnEnd = deps.triggerLipanTurnEnd
    triggerZhimeng = deps.triggerZhimeng
}

/** 承诏（董承）：优先对残血、少牌的裸装敌方拼点；有防具/明闪的目标降权（虚拟杀无视防具，
 *  打无防御的残血收益更高）；无手牌角色不能拼，不拿队友当靶子。
 * 「明闪」只指已经公开在手里的【闪】：承诏本身没有“明置牌”效果，不能用 revealedCardIds
 *  非空当明闪代理——已展示的杀/锦囊/装备不算明闪。 */
export function pickDongchengChengzhaoTarget(
    state: GameState, general: GeneralInstance,
): { g: GeneralInstance; i: number } | undefined {
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general && g.hand.length > 0
            && g.faction !== general.faction)
        .map(({ g, i }) => {
            const armored = !!g.equip?.armor
            const revealedDodge = (g.hand ?? []).some(c =>
                (g.revealedCardIds ?? []).includes(c.id) && c.name === BasicCardName.DODGE)
            const score = g.hp + g.hand.length + (armored ? 6 : 0) + (revealedDodge ? 3 : 0)
            return { g, i, score }
        })
        .sort((a, b) => (a.score - b.score) || (a.i - b.i))[0]
}

export function finishTurn(state: GameState): void {
    const general = getActiveGeneral(state)
    // 独断（谋鲁肃）：弃牌阶段结束但本回合还有被换到后面的阶段时，先把它们跑完
    if (general && duduanAtTurnEnd(state, general)) return
    // 秘会（SP貂蝉）：计划里没有结束阶段的额外回合不结算结束阶段技能，
    // 但“直到回合结束”的状态清理与回合推进照常
    if (general?.skipEndPhaseThisTurn) {
        general.skipEndPhaseThisTurn = undefined
        addLog(state, `【${getGeneralName(general)}】本回合没有结束阶段`)
        restoreChuanwu(state)
        expireBolan(state)
        // 秘会（SP貂蝉）：结束阶段被裁掉时，剩余阶段仍要交给搭档
        maybeDiaochanSpMihuiHandoff(state, general)
        finishTurnMeta(state)
        return
    }
    // 伏枥（廖化）：结束阶段交换手牌中的【杀】
    if (general && maybeLiaohuaFuxiEnd(state, general)) return
    // 牙镰（谋祝融）：弃牌阶段结束（进入结束阶段）时结算
    if (general) maybeZhurongMouYalian(state, general, 'discard')
    // 殿军（SP张翼）：回合结束时受伤并额外出牌，需在最前结算，避免被其他结束阶段询问挤掉
    if (general && triggerDianjun(state, general)) return
    // 离叛（SP许攸）：回合结束时，可变更势力并执行一个额外的出牌阶段
    if (general && triggerLipanTurnEnd(state, general)) return
    // 突围（闪张辽）：回合结束时，未受伤的目标各获得一张你的手牌

    // 节钺（谋于禁）：结束阶段开始时，令一名其他角色获得1点护甲，然后其可以交给你一张牌
    if (general && hasSkillById(general, 'yujin_mou_jieyue')
        && !general.skillsUsedThisTurn.includes('yujin_mou_jieyue')
        && state.generals.some((g) => g.alive && g !== general)) {
        general.skillsUsedThisTurn.push('yujin_mou_jieyue')
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'yujin_mou_jieyue',
                skillName: '节钺',
                description: '令一名其他角色获得1点护甲，然后其可以交给你一张牌',
            },
        })
        addLog(state, `【${getGeneralName(general)}】可发动【节钺】`)
        return
    }
    if (general) triggerTuweiReturn(state, general)
    // 刚鲠（势田丰）：回合结束时比较目标手牌数
    maybeTianfengGanggengEnd(state)
    // 知命（谯周）：弃牌阶段结束时摸一张，然后可置顶一张
    if (general && state.turnPhase === TurnPhase.DISCARD
        && triggerZhiming(state, general, 'discard')) return
    // 逐日（谋姜维）：弃牌阶段结束时手牌数变化则拼点
    if (general) maybeZhuri(state, general)
    // 弃牌阶段结束、进入结束阶段：此后触发的技能都按结束阶段记（文本对账按 turnPhase 判定）
    state.turnPhase = TurnPhase.TURN_END
    // 坚白（族陆郁生）：每回合结束时由本回合发动过坚白的角色交出一张牌并摸X张（不限于当前回合角色）
    for (const g of state.generals) if (g.alive) maybeJianbaiEnd(state, g)
    // 高视 / 苦渡（族杨修 / 族杨众）：结束阶段
    if (general) triggerGaoshi(state, general)
    // 苦渡是「你可以重铸两张牌，令一名角色…」，由发动者选牌与目标，不能自动消耗限定技
    if (general && hasSkillById(general, 'yangzhong_zu_kudu')
        && !general.kuduUsed && general.hand.length >= 2
        && state.generals.some(g => g.alive)) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'yangzhong_zu_kudu', skillName: '苦渡',
                description: '重铸两张牌，令一名角色于其回合结束时摸一张牌（X为两张牌点数之差且至多为5），然后其执行一个额外的回合',
                endPhaseSkill: true,
                targetSelectOnActivate: true,
                maxTargets: 1,
                // 「令一名角色」：可以选自己
                targetCandidates: state.generals.map((g, i) => (g.alive ? i : -1)).filter(i => i >= 0),
                cardSelectOnActivate: true,
                minCards: 2,
                maxCards: 2,
                candidateCardIds: general.hand.map(c => c.id),
            },
        })
        addLog(state, `【${getGeneralName(general)}】可发动【苦渡】`)
    }
    if (general) triggerKuduDraw(state, general)
    // 镇军（界于禁）：结束阶段，被弃牌的角色摸与其中非装备牌等量张牌
    if (general) settleZhenjunEndDraws(state, general)
    // 芳踪③（花鬘）：结束阶段将手牌摸至场上存活人数
    if (general) maybeFangzongEndPhase(state, general)
    // 备诛（孙峻）：回合结束时按本回合满足的条件执行相邻选项
    if (general && maybeBeizhuTurnEnd(state, general)) return
    // 贵相（族吴苋）：结束阶段同样可被改写为出牌阶段
    if (general && state.pendingResponseQueue.length === 0 && maybeGuixiang(state, general, 'end')) return
    // 节应（韩馥）：结束阶段令一名其他角色下回合获得无距离/额外目标并造伤禁牌
    if (general && state.pendingResponseQueue.length === 0 && maybeHanfuJieyingEndPhase(state, general)) return
    // 香饵（闪周瑜）：目标的下个结束阶段回复2点体力
    if (general) maybeZhouyuShanXiangErEndPhase(state, general)
    if (general && state.pendingResponseQueue.length === 0 && maybeZhenjunEndPhase(state, general)) return
    if (general && state.pendingResponseQueue.length === 0 && maybeCaozhenSpSidiEndPhase(state, general)) return
    finishTurnTail(state)
}

/**
 * 结束阶段在贵相改写之后的收尾：结束阶段技能已经结算完，这里只做状态恢复与回合推进。
 * 单独成函数是因为贵相把结束阶段换成额外出牌阶段后，额外出牌阶段结束时要从这里续接，
 * 不能重跑整个 finishTurn（否则结束阶段技能会二次结算）。
 */
export function finishTurnTail(state: GameState): void {
    const general = getActiveGeneral(state)
    // 说盟（孙乾）/ 偏宠（闪郭照）：结束阶段结束的检查点。结束阶段没有独立的 turnPhase，
    // 用覆盖键与弃牌阶段的检查点区分开
    if (state.pendingResponseQueue.length === 0
        && (maybePianchongPhaseEnd(state, 'end', { phaseKey: `${currentPhaseKey(state)}:end` })
            || maybeShuomengPhaseEnd(state, 'end', { phaseKey: `${currentPhaseKey(state)}:end` }))) return
    if (state.pendingResponseQueue.length === 0 && general && maybeDongyunXingBishiTurnEnd(state, general)) return
    if (state.pendingResponseQueue.length === 0 && general && maybeDuanweiLangmieEndPhase(state, general)) return
    runPhaseEndHooks(state)
    // 溃诛（界孙亮）：结束阶段结束时（六个检查点的最后一个）
    if (state.pendingResponseQueue.length === 0 && maybeKuizhuPhaseEnd(state, general)) return
    // 党伐（SP孙鲁班）：结束阶段结束时
    if (state.pendingResponseQueue.length === 0 && maybeSunlubanSpDangfaPhaseEnd(state, 'end')) return
    finishTurnTailAfterDangfa(state)
}

/** 结束阶段在党伐检查点之后的收尾：回答后从这里续接，避免重跑前面的结束阶段钩子。 */
export function finishTurnTailAfterDangfa(state: GameState): void {
    const general = getActiveGeneral(state)
    // 穿屋（张华）：回合结束时恢复本回合失去的技能
    restoreChuanwu(state)
    // 博览（钟琰）：本阶段结束，收回授予的技能
    expireBolan(state)
    // 整兵（闪张辽）：重铸【桃】/【酒】后，于回合结束时执行一个额外的出牌阶段
    if (general?.alive && general.zhengbinExtraPhase) {
        general.zhengbinExtraPhase = false
        addLog(state, `【${getGeneralName(general)}】因【整兵】执行一个额外的出牌阶段`)
        beginExtraActionPhase(state, general)
        return
    }
    // 观微（潘濬）：于此阶段结束后执行一个额外的出牌阶段
    if (general?.alive && general.extraActionPhase) {
        general.extraActionPhase = false
        addLog(state, `【${getGeneralName(general)}】因【观微】执行一个额外的出牌阶段`)
        beginExtraActionPhase(state, general)
        return
    }
    if (general) {
        // 英略②（谋鲁肃）：下个弃牌阶段的手牌上限-2 用掉即清
        general.yinglueDiscardPenalty = undefined
        // 流矢②（曹性）：本回合的手牌上限-1 只在本回合有效
        general.liushiTurnPenalty = undefined
        // 严教（张昌蒲）：本回合的手牌上限-1 只在本回合有效
        general.zhangchangpuTurnPenalty = undefined
        // 将驰（界曹彰）/ 陷阵（界高顺）：「本回合【杀】不计入手牌上限」只在本回合有效。
        // 回合开始才清会让它在其他角色的回合里继续生效（穆荫会拿它比较全场手牌上限）
        general.slashNotInHandLimit = false
        // 畜鸣（成济）：本回合由实体牌造成的伤害，另一方须于回合结束时当【借刀杀人】/【拆桥】使用
        triggerChumingTurnEnd(state)
        // 谦逊（界陆逊）：当前回合结束时，取回因谦逊置于武将牌上的手牌
        for (const g of state.generals) {
            if ((g.generalPile?.length ?? 0) > 0 && g.qianxunPileTurn !== undefined) {
                g.hand.push(...g.generalPile!)
                addLog(state, `【${getGeneralName(g)}】取回【谦逊】置于武将牌上的 ${g.generalPile!.length} 张牌`)
                g.generalPile = []
                g.qianxunPileTurn = undefined
                triggerLiangyinIn(state)
            }
        }

        // 斩腕（曹性）：因流矢减少手牌上限的角色，弃牌阶段结束时——若其弃置过牌，
        // 曹性摸等量牌并恢复其因流矢减少的手牌上限；否则曹性摸一张牌
        if ((general.liushiPenalty ?? 0) > 0) {
            const zwDiscard = general.discardedHandThisPhase ?? 0
            const zwOwner = state.generals.find(
                (g) => g.alive && hasSkillById(g, 'caoxing_zhanwan'))
            if (zwOwner) {
                const zwDrawn = drawCards(state, zwDiscard > 0 ? zwDiscard : 1)
                zwOwner.hand.push(...zwDrawn)
                addLog(state, `【${getGeneralName(zwOwner)}】发动【斩腕】，摸${zwDrawn.length}张牌`)
            }
            if (zwDiscard > 0) {
                const zwRestore = general.liushiPenalty ?? 0
                general.handLimitPenalty = Math.max(0, (general.handLimitPenalty ?? 0) - zwRestore)
                general.liushiPenalty = 0
                addLog(state, `【${getGeneralName(general)}】因【斩腕】恢复${zwRestore}点手牌上限`)
            }
        }

        // 明访（谋蒋干）：本回合拼点赢过时，结束阶段可再次拼点
        maybeMingfangEndPindian(state, general)

        // 勤励（王皑）：回合结束时弃置“勤励”牌并对当前回合角色造成伤害
        maybeWangaiQinliEnd(state, general)
        // 擅专②（曹爽）：本回合未造成过伤害则摸一张
        maybeCaoshuangShanzhuanEnd(state, general)
        // 丰积（陈登）：回合结束时记录手牌数，供下回合开始比较
        maybeChendengFengjiEnd(state, general)
        // 共谋（势桓阶）：本回合结束，收回临时授予的“奇策”“看破”
        maybeClearGongmou(state, general)
        // 威临（谋关羽）：目标同色手牌视为【杀】的标记只持续到本回合结束
        clearWeilinMarks(state)
        // 牙镰（谋祝融）：结束阶段结束时视为使用火【杀】
        maybeZhurongMouYalian(state, general, 'turn_end')
        // 铭戒②（族王允）：被标记角色回合结束时，可由族王允使用弃牌堆中的牌
        maybeMingjieEndUse(state, general)

        runEndPhaseSkills(state, general)

        // 闭月（貂蝉）：结束阶段摸一张；界貂蝉无手牌时改为摸两张
        if (hasSkillById(general, 'diaochan_biyue')) {
            const biyueTwo = general.generalId === 'diaochan_jie' && general.hand.length === 0
            const diaochan_biyue_count = biyueTwo ? 2 : 1
            state.pendingResponseQueue.unshift({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'diaochan_biyue',
                    skillName: '闭月',
                    description: biyueTwo ? '没有手牌，摸两张牌' : '摸一张牌',
                    diaochan_biyue_count,
                },
            })
        }

        // 观星（界诸葛亮）：准备阶段将所有牌置于牌堆底后，结束阶段可再次观星
        if (general.guanxingEndAgain) {
            general.guanxingEndAgain = false
            const gxAlive = state.generals.filter(g => g.alive).length
            const gxBase = general.generalId === 'zhugeliang_jie' || general.generalId === 'jiangwei_jie'
                ? (gxAlive < 4 ? 3 : 5)
                : Math.min(gxAlive, 5)
            const gxCount = Math.min(gxBase, state.deck.length)
            if (gxCount > 0) {
                const gxCards = state.deck.splice(0, gxCount)
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_GUANXING_ARRANGE,
                    targetGeneralIndex: state.generals.indexOf(general),
                    context: {
                        guanxingCards: gxCards,
                        guanxingEndPhase: true,
                    },
                })
                addLog(state, `【${getGeneralName(general)}】【观星】结束阶段再次观星${gxCount}张牌`)
            }
        }

        // 劫营②③（神甘宁）：结束阶段交出“营”；持有“营”的其他角色回合结束时，神甘宁获得其所有手牌
        const yingOwner = state.generals.find((g) => g.yingMark)
        if (yingOwner) {
            if (yingOwner === general && hasSkillById(general, 'ganning_shen_jieying')) {
                const yingTarget = state.generals
                    .filter((g) => g.alive && g !== general)
                    .sort((a, b) => (a.faction === general.faction ? 1 : 0) - (b.faction === general.faction ? 1 : 0)
                        || b.hand.length - a.hand.length)[0]
                if (yingTarget) {
                    // ②是“可以将营交给一名其他角色”，由持有者选择目标或放弃
                    const yingCandidates = state.generals
                        .map((g, idx) => ({ g, idx }))
                        .filter(({ g }) => g.alive && g !== general)
                        .map(({ idx }) => idx)
                    if (yingCandidates.length > 0) {
                        state.pendingResponseQueue.push({
                            type: ResponseType.SKILL_CHOOSE_TARGET,
                            targetGeneralIndex: state.generals.indexOf(general),
                            context: {
                                skillId: 'ganning_shen_jieying_give',
                                skillName: '劫营',
                                description: '将“营”交给一名其他角色？',
                                candidateIndices: yingCandidates,
                            },
                        })
                        addLog(state, `【${getGeneralName(general)}】可发动【劫营】将“营”交给一名其他角色`)
                    }
                }
            } else if (yingOwner === general) {
                const jieyingOwner = state.generals.find(
                    (g) => g.alive && hasSkillById(g, 'ganning_shen_jieying'))
                yingOwner.yingMark = false
                if (jieyingOwner && yingOwner.hand.length > 0) {
                    const stolen = yingOwner.hand.splice(0)
                    jieyingOwner.hand.push(...stolen)
                    addLog(state, `【${getGeneralName(jieyingOwner)}】【劫营】移去“营”，获得【${getGeneralName(yingOwner)}】的${stolen.length}张手牌`)
                }
            }
        }

        // 勤学（界吕蒙·觉醒技）：结束阶段同样可以觉醒
        maybeQinxue(state, general)

        // 诛害（界徐庶）：其他角色的结束阶段，若其本回合造成过伤害，可对其使用一张【杀】
        if ((general.damageDealtThisTurn ?? 0) > 0) {
            for (const xs of state.generals) {
                if (!xs.alive || xs === general) continue
                if (!hasSkillById(xs, 'xushu_zhuhai')) continue
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: state.generals.indexOf(xs),
                    context: {
                        skillId: 'xushu_zhuhai',
                        skillName: '诛害',
                        description: `将一张手牌当【杀】或【过河拆桥】对【${getGeneralName(general)}】使用（其本回合造成过伤害）`,
                        xushu_zhuhai_targetIndex: state.generals.indexOf(general),
                    },
                })
                addLog(state, `【${getGeneralName(xs)}】可发动【诛害】`)
            }
        }

        // 承诏（董承）：结束阶段，若本回合获得过至少两张手牌，可与一名角色拼点
        if (hasSkillById(general, 'dongcheng_chengzhao')
            && (general.gainedCardsThisTurn ?? 0) >= 2
            && !general.skillsUsedThisTurn.includes('dongcheng_chengzhao')
            && general.hand.length > 0) {
            const ccTarget = pickDongchengChengzhaoTarget(state, general)
            if (ccTarget) {
                general.skillsUsedThisTurn.push('dongcheng_chengzhao')
                state.pendingResponseQueue.unshift({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: state.generals.indexOf(general),
                    context: {
                        skillId: 'dongcheng_chengzhao',
                        skillName: '承诏',
                        description: `与【${getGeneralName(ccTarget.g)}】拼点：若你赢，视为对其使用一张无视防具的【杀】`,
                        dongcheng_chengzhao_targetIndex: ccTarget.i,
                    },
                })
                addLog(state, `【${getGeneralName(general)}】可发动【承诏】`)
            }
        }

        // 见机（族王广）：一名角色的回合结束时，根据其相邻角色本回合是否用牌 / 成为杀决斗目标触发
        triggerJianjiTurnEnd(state, general)

        // 佐军（谋沮授）：被标记的牌直到持有者下个回合结束前不能使用
        for (const g of state.generals) {
            if (g.zuojunSkipTurn === undefined || g.zuojunSkipTurn === state.turnSerial) continue
            for (const c of g.hand) delete c.zuojunTagged
            g.zuojunSkipTurn = undefined
        }
        // 暮往（谋沮授）：本回合收回的牌随回合结束解除“失去即弃牌”的约束
        for (const g of state.generals) {
            if (!g.muwangCardId) continue
            for (const c of g.hand) {
                if (c.id === g.muwangCardId) delete c.muwangTagged
            }
            g.muwangCardId = undefined
        }

        general.hasActed = true
        state.turnPhase = TurnPhase.TURN_END
        // 袭爵（张虎乐綝）：回合结束时，获得X个“爵”（X为本回合造成的伤害值）
        if (hasSkillById(general, 'zhanghuyuechen_xijue')) {
            const xjGain = Math.max(0, general.damageDealtThisTurn ?? 0)
            if (xjGain > 0) {
                general.jueMarks = (general.jueMarks ?? 0) + xjGain
                addLog(state, `【${getGeneralName(general)}】【袭爵】获得${xjGain}个“爵”（共${general.jueMarks}个）`)
            }
        }
        // 邀名（界全琮）授予的“其回合内赈赡无次数限制”随该角色回合结束失效
        const endingIdx = state.generals.indexOf(general)
        for (const g of state.generals) {
            if (g.zhenshanFreeSeat === endingIdx) g.zhenshanFreeSeat = undefined
        }
        // 勇略（韩浩史涣）：旧版未造成伤害的补偿已按新规则改为攻击范围内直接摸牌
        for (const g of state.generals) {
            g.yonglueWatchIndex = undefined
            g.yonglueTurn = undefined
        }
        // 奋迅（丁奉）：直到回合结束未对其造成伤害，弃置一张牌（界丁奉没有这段代价）
        if (!general.fenxunNoPenalty
            && general.fenxunTargetIndex !== undefined && !general.fenxunDamagedTarget) {
            const fxTarget = state.generals[general.fenxunTargetIndex]
            const fxHasCard = general.hand.length > 0 || Object.values(general.equip).some(Boolean)
            if (fxTarget?.alive && fxHasCard) {
                addLog(state, `【${getGeneralName(general)}】【奋迅】未对【${getGeneralName(fxTarget)}】造成伤害，须弃置一张牌`)
                state.pendingResponseQueue.push({
                    type: ResponseType.SKILL_PICK_CARD,
                    targetGeneralIndex: state.generals.indexOf(general),
                    context: {
                        skillId: 'dingfeng_fenxun_penalty',
                        skillName: '奋迅',
                        description: '未对其造成伤害，弃置一张牌',
                        count: 1,
                        mode: 'discard',
                        endPhase: true,
                    },
                })
            }
        }
        general.fenxunTargetIndex = undefined
        general.fenxunDamagedTarget = undefined
        // 潜袭（界马岱）：展示牌带来的颜色限制随其回合结束失效
        if (hasSkillById(general, 'madai_qianxi')) {
            for (const g of state.generals) g.qianxiColor = undefined
            general.qianxiCardId = undefined
            general.qianxiTurn = undefined
        }
        // 明鉴（界曹叡）：其下个回合的手牌上限与【杀】次数上限加成在本回合结束时失效
        general.mingjianBonus = false
        general.mingjianHuituoOwner = undefined
        // 远虑（势诸葛亮）：回合结束时取一张本回合进弃牌堆的牌（每轮每种牌名限一次）
        maybeYuanlvTurnEnd(state)
        maybeFuxiaoTurnEnd(state)
        addLog(state, `【${getGeneralName(general)}】回合结束`)
        // 「最近行动」按角色回合做分隔：给动作流补一条回合结束事件
        addFx(state, { kind: 'turn_end', actor: state.generals.indexOf(general) })

        // 博图（界吕蒙）：本回合置入弃牌堆的牌包含四种花色时，可执行一个额外回合
        if (hasSkillById(general, 'lvmeng_jie_botu')
            && !general.skillsUsedThisTurn.includes('lvmeng_jie_botu')) {
            // 「每轮限X次」的轮 = roundSerial（每名存活角色各行动一次 +1）。
            // 不能用 roundState.roundNumber：那是行动单元大回合编号，粒度不同、涨得更快。
            const botuRound = state.roundSerial ?? 0
            const botuUsed = general.botuRound === botuRound ? (general.botuUses ?? 0) : 0
            const botuLimit = resolveSkillX(state, general, 'lvmeng_jie_botu', 'x',
                Math.min(3, state.generals.filter((g) => g.alive).length))
            const botuSuits = new Set(getCentralCards(state).map((c) => c.suit))
            const botuReady = botuUsed < botuLimit
                && botuSuits.has(CardSuit.SPADE) && botuSuits.has(CardSuit.HEART)
                && botuSuits.has(CardSuit.CLUB) && botuSuits.has(CardSuit.DIAMOND)
            if (botuReady) {
                // 次数与「本回合已用」只在确认发动时入账（见 confirmLvmengJieBotu），
                // 点「不发动」不得消耗本轮次数（否则放弃也会吞掉一次）。
                state.pendingResponseQueue.push({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: state.generals.indexOf(general),
                    context: {
                        skillId: 'lvmeng_jie_botu',
                        skillName: '博图',
                        description: '本回合置入弃牌堆的牌包含四种花色，可执行一个额外回合',
                    },
                })
                addLog(state, `【${getGeneralName(general)}】可发动【博图】`)
            }
        }

        // 博图（SP吕蒙）：每轮限 1 次，四种花色齐备则给一个额外回合
        if (maybeLvmengSpBotu(state, general)) return

        // 智盟（鲁肃-竞）：回合结束后，可与一名手牌数受限的其他角色交换手牌
        triggerZhimeng(state, general)

        // 十计（周不疑）：本回合未造成伤害的角色结束阶段
        maybeShijiEnd(state, general)
        // 金烬（谋戏志才）：受伤回合结束时归还移出牌与技能
        maybeJinjinReturn(state)

        // 结束阶段技能还在等待响应（如秘计）：等响应处理完再推进
        if (state.pendingResponseQueue.length > 0) return
    }

    // 精策（SP郭淮）：结束阶段结束后执行额外摸牌/出牌阶段
    if (general?.alive && state.pendingResponseQueue.length === 0 && maybeGuohuaiSpJingceEndPhase(state, general)) return

    finishTurnMeta(state)
}

/** 回合结束的记账与推进：跳过结束阶段的回合（秘会）也走这里 */
const GUOHUAI_SP_JINGCE = 'guohuai_sp_jingce'

/** 精策（SP郭淮）：结束阶段的条件检查并弹出选择询问 */
function maybeGuohuaiSpJingceEndPhase(state: GameState, general: GeneralInstance): boolean {
    if (!hasSkillById(general, GUOHUAI_SP_JINGCE)) return false
    if (general.guohuaiSpJingceTurn === state.turnSerial) return false
    const used = general.cardsUsedThisTurn ?? 0
    if (used < general.hp) return false
    const suitCount = new Set(general.guohuaiSpUsedSuits ?? []).size
    const both = suitCount >= general.hp
    general.guohuaiSpJingceTurn = state.turnSerial
    const options = both
        ? [
            { action: 'both', label: '执行摸牌阶段和出牌阶段' },
            { action: 'decline', label: '不发动' },
        ]
        : [
            { action: 'draw', label: '执行摸牌阶段' },
            { action: 'action', label: '执行出牌阶段' },
            { action: 'decline', label: '不发动' },
        ]
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: GUOHUAI_SP_JINGCE,
            skillName: '精策',
            description: both
                ? '本回合使用过的牌数及花色数均不小于体力值，可执行摸牌阶段和出牌阶段'
                : '本回合使用过的牌数不小于体力值，可执行摸牌阶段或出牌阶段',
            options,
            guohuai_sp_jingce_both: both,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【精策】`)
    return true
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, GUOHUAI_SP_JINGCE, (state, general, _pending, data) => {
    const action = String((data as { action?: string }).action ?? '')
    state.pendingResponseQueue.shift()
    if (!general?.alive) {
        finishTurnMeta(state)
        return
    }
    if (action === 'draw' || action === 'action' || action === 'both') {
        addLog(state, `【${getGeneralName(general)}】【精策】执行额外的${action === 'draw' ? '摸牌阶段' : action === 'action' ? '出牌阶段' : '摸牌阶段和出牌阶段'}`)
        if (action === 'draw' || action === 'both') {
            const drawn = drawForTurn(state, general, 2)
            if (drawn.length > 0) general.hand.push(...drawn)
            addLog(state, `【${getGeneralName(general)}】【精策】摸${drawn.length}张牌`)
        }
        if (action === 'action' || action === 'both') {
            beginExtraActionPhase(state, general)
            return
        }
    }
    finishTurnMeta(state)
})

export function finishTurnMeta(state: GameState): void {
    // 党伐（SP孙鲁班）：回合结束时的延迟摸牌，先于清理与下一回合推进结算
    resolveSunlubanSpDangfaTurnEnd(state)
    // 宜室（夏侯徽）：红牌不计入手牌上限只持续到本回合结束
    for (const g of state.generals) {
        if (g.xiahouhuiYishiNoHandLimitIds?.length) g.xiahouhuiYishiNoHandLimitIds = undefined
    }
    // 贲育（SP程昱）：所有技能无效直至本回合结束
    for (const g of state.generals) {
        if (g.allSkillsDisabled) g.allSkillsDisabled = false
        if (g.xiongRaoBan) g.xiongRaoBan = false
    }
    // 绮胄（势贺齐）：每名角色的回合结束后，所有角色将手牌中的“应机”牌置入弃牌堆
    clearHeqiYingjiAtTurnEnd(state)
    clearNewBatchTurnEnd(state)
    newBatchTurnEnd(state)
    // 延时拼点：本回合仍未公开的拼点作废，拼点牌移回弃牌堆且不执行后续
    expireDelayedPindians(state)
    // 莽伏（SP陈宫）：此回合结束时移去剩余“伏兵”并失去等量体力
    chengongSpMangfuTurnEnd(state)
    // 灭虢（闪周瑜）：额外回合结束清理与使命失败判定
    cleanupZhouyuShanMieguoExtraTurnEnd(state)
    cleanupDongyunXingBishiExtraTurnEnd(state)
    maybeZhangrangMouLucunTurnEnd(state)
    // 相谶 / 命定（张裕）：回合结束时失去相谶获得的技能；命定已发动则失去 1 点体力
    const zyTurnEnd = getActiveGeneral(state)
    if (zyTurnEnd) maybeZhangyuTurnEnd(state, zyTurnEnd)
    // 告变（族王沈）：其他角色的回合结束时，本回合仅一名角色受伤则令其选择
    if (zyTurnEnd) maybeWangchenGaobian(state, zyTurnEnd)
    if (state.roundState) {
        state.roundState.turnsThisRound = (state.roundState.turnsThisRound ?? 0) + 1
    }
    // 贤膺（秦朗）：当前回合结束时，可视为使用本回合弃置的同名牌
    if (maybeXianyingEnd(state)) return
    // 婉嫕（杨芷）：回合结束时选择一名其他角色并展示所有手牌直到自己的下回合开始
    if (zyTurnEnd && maybeYangzhiWanyiTurnEnd(state, zyTurnEnd)) return
    // 盟势（谋鲁肃）：每回合结束时摸一张牌并回复1点体力，直到一名“盟势”角色死亡
    triggerMengshiTurnEnd(state)
    // 识预 / 率俭（王元姬）：识预自动结算，率俭在本回合此时询问（有询问则不推进）
    if (maybeWangyuanjiTurnEnd(state)) return
    // 彗企（文钦）：一名角色的回合结束时觉醒并获得额外回合
    maybeWenqinHuiqi(state)
    // 咏怀（阮籍）：仅成为过一张牌的目标的回合结束时，可视为使用一张牌名字数和为 5 的牌
    if (maybeRuanjiYonghuaiEnd(state)) return
    // 破军（徐盛）：本回合被置于武将牌上的牌在回合结束时归还（有选牌询问时先挂起）
    // 放在回合结束收尾末尾，询问完成后再补跑毒结算并推进回合
    if (returnPojunCards(state)) return
    // 毒（加强版牌堆）：每个回合结束时，所有角色各弃置其所有“毒”并失去等量的体力；
    // 失去体力触发濒死等询问时先挂起，队列清空后由 resumeStalledTurn 续接推进
    if (resolvePoisonTurnEnd(state)) return
    // 灭虢（闪周瑜）：额定回合结束后可发动
    if (maybeZhouyuShanMieguoNormalTurnEnd(state)) return
    advanceAfterTurn(state)
}




/** 长袖可固定的博图 X（存活角色数且至多 3）。 */
registerSkillXVariable({
    skillId: 'lvmeng_jie_botu',
    key: 'x',
    evaluate: (state) => Math.min(3, state.generals.filter((g) => g.alive).length),
})
