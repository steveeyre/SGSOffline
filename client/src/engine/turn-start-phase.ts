import { enterDiscardPile } from './game-actions/card-loss-hooks'
/**
 * 回合开始（准备）阶段：回合开始时的主动技询问链（观星/洛神/突袭/…）。
 *
 * 与回合主干的两个交接点（advanceAfterTurn / 准备阶段的收尾）留在 turn-manager，
 * 连同 16 个只能注入的结算原语由 initTurnStartPhase(deps) 注入。
 */
import {
    CardCategory,
    GameMode,
    GameState,
    GeneralInstance,
    ResponseType,
    SeatRole,
    TurnPhase,
} from 'sgsoffline-shared'
import { addFx, addLog, getActiveGeneral, getAttackRange } from './game-state'
import { cardFullName } from './card-utils'
import { drawCards, ensureDeck } from './deck'
import { getGeneralName, getSkillDefById } from './generals'
import { notifyLordJucaiOnSkip } from './game-actions/lord-skills'
import { markCentralCard } from './game-actions/base'
import { generalHasSkill as hasSkillById } from './skill-state'
import { resetSkillUses } from './skill-limit'
import { findJudgeIntervenor, judgeInterveneSkillName, maybeGuixiang, maybeQinxue, startJudgePhase } from './turn-judge-phase'
import { maybeChendengFengjiStart, maybeHuanjieQingzheng, resolveDeferredBahu, shouldDeferBahuForGongmou, triggerHuanjieShiGongmou, triggerZhangliaoShenCuxi } from './game-actions/huanjie-skills'
import { noteQianlongGain } from './game-actions/caomao-sp-skills'
import { expireLingrenSkills, maybeCaoyingFujianPrepare } from './game-actions/caoying-skills'
import { clearYangzhiWanyiAtTurnStart } from './game-actions/liuling-yuanhuan-fuqian-yangzhi-skills'
import { expireLiuhongZhihuSkills } from './game-actions/liuhong-zhangbao-xiahouba-skills'
import { handleNewGeneralsTurnStart } from './game-actions/xiahouhui-guohuai-hanfu-skills'
import { maybeYanjunChaoxiPrepare, maybeZhouyuShanJiehuoTurnStart } from './game-actions/yanjun-luxun-zhouyu-skills'
import { maybeZhangrangMouTuishengPrepare } from './game-actions/xing-dongyun-huangzhong-zhangrang-skills'
import { clearHongyiMarksOf } from './game-actions/yanghuiyu-hongyi-skills'
import { registerSkillXVariable, resolveSkillX } from './game-actions/skill-x'
import { maybeWangyuanjiShiyuTurnStart, maybeWangyuanjiShuaijian } from './game-actions/wangyuanji-skills'
import { maybeZongshiTurnStart } from './game-actions/liubiao-skills'
import { maybeXunshuangBanjiPrep } from './game-actions/zu-xun-lu-skills'
import { maybeZhenjunPrepare } from './game-actions/yujin-jie-skills'
import { maybeBeizhuSwap } from './game-actions/sunjun-skills'
import { maybeShensuExtraTurnStart } from './game-actions/xiahouyuan-sp-skills'
import { maybeXizhanTurnStart } from './game-actions/huaman-skills'
import { DENGFENG_OPTIONS } from './game-actions/zhangliao-mou-skills'
import { duduanContinue, maybeDuduanTurnStart, planResumeOrJudge } from './turn-duduan'
import { maybeChengongSpMangfu, maybeChengongSpXiace } from './game-actions/chengong-sp-skills'
import { maybeXingganningSheque } from './game-actions/xingganning-skills'
import { maybeWeiziYuanzi } from './game-actions/weizi-skills'
import { tickZhaoyunJieLongjin } from './game-actions/zhaoyun-jie-skills'
import { maybeGuanyuSpYijue } from './game-actions/guanyu-sp-skills'
import { maybeWenyangSpFuzhen } from './game-actions/wenyang-sp-skills'
import { maybeDiaochanSpSizhi } from './game-actions/jiaxu-sp-skills'
import { maybeJiangganSpZongheng } from './game-actions/jianggan-sp-zongheng'
import { maybeChengbian } from './game-actions/liubei-sp-trigger'
import { clearCaorenYinfengMarks, maybeCaorenBangbeiPrep } from './game-actions/caoren-skills'
import { maybeHuaibingPrep } from './game-actions/liufeng-sp-skills'
import { gainYihunCard, maybeBingquPrep, maybeFanxinTurnStart, expireGuqu } from './game-actions/zhugeliang-sp-skills'
import { maybeShenpeiBeizhanTurnStart } from './game-actions/shenpei-skills'
import { maybeBixinPrep } from './game-actions/zhongyan-zu-skills'
import { maybeMuruiTurnStart } from './game-actions/zhangyi-skills'
import { maybeTongshangRoundStart } from './game-actions/wukuang-skills'
import { maybeWangbiZhini } from './game-actions/wangbi-skills'
import { maybeTianfengGangjian } from './game-actions/tianfeng-skills'
import { maybeLiaohuaDangxian, maybeLiaohuaFuxiPrep } from './game-actions/liaohua-skills'
import { maybeClearWenjiShadow, clearDiaohuShadows } from './game-actions/liuqi-sp-skills'
import { maybeJiaohaoPrepare } from './game-actions/zhangfei-sp-skills'
import { maybeZhangrenFuniRoundStart, clearZhangrenFuniTurn } from './game-actions/zhangren-caofang-skills'
import { maybeSimazhaoZhaoxiongPrepare } from './game-actions/simazhao-skills'
import { maybeClearLixingAsked } from './game-actions/yujin-sp-skills'
import { clearShixieBili } from './game-actions/shixie-skills'
import { maybeWuyiShibian } from './game-actions/wuyi-skills'
import { maybeChenshiQingbeiRoundStart, clearNewBatchTurnState, maybeCaoyiMiyiStart, maybeXuxinYuxianRoundStart, maybeCaosongYizhengOwnerTurnStart } from './game-actions/brawl-passive-new-skills'
import { maybeLiyanFuhanStart } from './game-actions/skill-hooks'
import { maybeFeihuoRoundStart, maybeJinmingXianlveTurnStart, maybeZhuhuanPrepPhase } from './game-actions/laiyinger-skills'
import { maybeCansiPrep } from './game-actions/zhugeguo-skills'
import { maybeJiangweiSpTurnStart } from './game-actions/jiangwei-sp-skills'
import { maybeXiahoujieLiedanOwnPrep, maybeXiahoujieLiedanOtherPrep } from './game-actions/panghong-xiahoujie-skills'
import { maybeCaozhangJiangchi, maybeLijueXiongsuan } from './game-actions/xuhuang-sp-skills'
import { maybeYanjingPrep } from './game-actions/huangfusong-skills'
import { noteGaodingTurnStart } from './game-actions/gaoding-skills'
import { resetFenyinTurn } from './game-actions/liuzan-skills'
import { noteDouzhenTurnStart } from './game-actions/liyixiejing-skills'
import { recordZhuolinTurnStart } from './game-actions/dengai-shan-skills'
import { maybePangtongShenLuansuoTurnStart } from './game-actions/brawl-phase-skills'
import { maybeChengliuTurnStartAsk } from './game-actions/wangjun-shan-skills'
import { maybeTuiguTurnStart } from './game-actions/simayi-shan-skills'
import { maybeJingleiAsk } from './game-actions/zhangjiao-shan-skills'
import { maybeYangjuTurnStart } from './game-actions/machao-shan-skills'
import { registerSkillResponse, type ResponseHandler } from './skill-registry'
import { pendingCtx } from './pending-context'
import { maybeFiveNewGeneralsTurnStart } from './game-actions/five-new-generals-skills'
import { maybeDianweiMouKangyongTurnStart } from './game-actions/dianwei-mou-skills'
import { maybeCoopTurnStart, resetCoopTurnState } from './game-actions/coop-new-skills'
import { maybeWannianZhengePrep } from './game-actions/wannian-jiangwei-shen-skills'
import { maybeNiufuXiongRaoPrep } from './game-actions/niufu-skills'
import { maybeCaocaoHengshuoStart } from './game-actions/lord-more-skills'
import { maybeHuangyueyingMouLixianPrep } from './game-actions/lixian-prep'

export interface TurnStartPhaseDeps {
    advanceAfterTurn: typeof import('./turn-advance').advanceAfterTurn
    maybeFeiyang: typeof import('./turn-manager').maybeFeiyang
    triggerXingbuPrepDiscard: typeof import('./turn-manager').triggerXingbuPrepDiscard
    triggerZhiming: typeof import('./turn-manager').triggerZhiming
    triggerLiangyinIn: typeof import('./turn-manager').triggerLiangyinIn
    askLuoying: typeof import('./game-actions/damage-triggers').askLuoying
    expireTongxieMarks: typeof import('./game-actions/index').expireTongxieMarks
    grantJilue: typeof import('./game-actions/index').grantJilue
    maybeMingfangTurnStart: typeof import('./game-actions/skill-hooks').maybeMingfangTurnStart
    maybeSilunPrep: typeof import('./game-actions/skill-hooks').maybeSilunPrep
    maybeSunquanShenDianli: typeof import('./game-actions/skill-asks').maybeSunquanShenDianli
    maybeXianyingPrep: typeof import('./game-actions/skill-hooks').maybeXianyingPrep
    refillYingmenVisitors: typeof import('./game-actions/setup').refillYingmenVisitors
    resolveLuoshenJudge: typeof import('./game-actions/judge').resolveLuoshenJudge
    triggerBifaTurnStart: typeof import('./game-actions/responses/card-advantage').triggerBifaTurnStart
    triggerFensi: typeof import('./game-actions/skill-hooks').triggerFensi
    triggerMuyinTurnStart: typeof import('./game-actions/skill-hooks').triggerMuyinTurnStart
    triggerXianfuChoose: typeof import('./game-actions/skill-hooks').triggerXianfuChoose
    triggerYonglueQueue: typeof import('./game-actions/skill-hooks').triggerYonglueQueue
    expireXuehenCards: typeof import('./game-actions/damage-triggers').expireXuehenCards
}

let advanceAfterTurn: TurnStartPhaseDeps['advanceAfterTurn']
let maybeFeiyang: TurnStartPhaseDeps['maybeFeiyang']
let triggerXingbuPrepDiscard: TurnStartPhaseDeps['triggerXingbuPrepDiscard']
let triggerZhiming: TurnStartPhaseDeps['triggerZhiming']
let triggerLiangyinIn: TurnStartPhaseDeps['triggerLiangyinIn']
let askLuoying: TurnStartPhaseDeps['askLuoying']
let expireTongxieMarks: TurnStartPhaseDeps['expireTongxieMarks']
let grantJilue: TurnStartPhaseDeps['grantJilue']
let maybeMingfangTurnStart: TurnStartPhaseDeps['maybeMingfangTurnStart']
let maybeSilunPrep: TurnStartPhaseDeps['maybeSilunPrep']
let maybeSunquanShenDianli: TurnStartPhaseDeps['maybeSunquanShenDianli']
let maybeXianyingPrep: TurnStartPhaseDeps['maybeXianyingPrep']
let refillYingmenVisitors: TurnStartPhaseDeps['refillYingmenVisitors']
let resolveLuoshenJudge: TurnStartPhaseDeps['resolveLuoshenJudge']
let triggerBifaTurnStart: TurnStartPhaseDeps['triggerBifaTurnStart']
let triggerFensi: TurnStartPhaseDeps['triggerFensi']
let triggerMuyinTurnStart: TurnStartPhaseDeps['triggerMuyinTurnStart']
let triggerXianfuChoose: TurnStartPhaseDeps['triggerXianfuChoose']
let triggerYonglueQueue: TurnStartPhaseDeps['triggerYonglueQueue']
let expireXuehenCards: TurnStartPhaseDeps['expireXuehenCards']

export function initTurnStartPhase(deps: TurnStartPhaseDeps): void {
    advanceAfterTurn = deps.advanceAfterTurn
    maybeFeiyang = deps.maybeFeiyang
    triggerXingbuPrepDiscard = deps.triggerXingbuPrepDiscard
    triggerZhiming = deps.triggerZhiming
    triggerLiangyinIn = deps.triggerLiangyinIn
    askLuoying = deps.askLuoying
    expireTongxieMarks = deps.expireTongxieMarks
    grantJilue = deps.grantJilue
    maybeMingfangTurnStart = deps.maybeMingfangTurnStart
    maybeSilunPrep = deps.maybeSilunPrep
    maybeSunquanShenDianli = deps.maybeSunquanShenDianli
    maybeXianyingPrep = deps.maybeXianyingPrep
    refillYingmenVisitors = deps.refillYingmenVisitors
    resolveLuoshenJudge = deps.resolveLuoshenJudge
    triggerBifaTurnStart = deps.triggerBifaTurnStart
    triggerFensi = deps.triggerFensi
    triggerMuyinTurnStart = deps.triggerMuyinTurnStart
    triggerXianfuChoose = deps.triggerXianfuChoose
    triggerYonglueQueue = deps.triggerYonglueQueue
    expireXuehenCards = deps.expireXuehenCards
}

/**
 * 洛神（甄姬 / 界甄姬）：确认发动后翻出一张判定牌，按「鬼才/缓释介入 → 结算 → 是否继续」推进。
 * 从 runTurnStart 的询问链拆出，供 SKILL_ACTIVATE_CONFIRM 回调复用。
 */
export function beginLuoshen(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkillById(general, 'zhenji_luoshen')) return
    if (!ensureDeck(state)) return
    const name = getGeneralName(general)
    const judgeCard = state.deck.shift()!
    enterDiscardPile(state, judgeCard)
    markCentralCard(state, judgeCard)
    addLog(state, `【${name}】的【洛神】判定：${cardFullName(judgeCard)}`)

    // 检查鬼才/缓释介入
    const intervenor = findJudgeIntervenor(state, general)
    if (intervenor) {
        const zhugejin_huanshi_ownerIndex = hasSkillById(intervenor, 'zhugejin_huanshi')
            ? state.generals.indexOf(intervenor) : undefined
        state.pendingResponseQueue.unshift({
            type: ResponseType.JUDGE_INTERVENE,
            targetGeneralIndex: state.generals.indexOf(intervenor),
            context: {
                judgeType: 'luoshen',
                judgingGeneralIndex: state.generals.indexOf(general),
                judgeCardId: judgeCard.id,
                judgeCard,
                judgeName: '洛神',
                zhugejin_huanshi_ownerIndex,
                zhugejin_huanshi_stage: zhugejin_huanshi_ownerIndex !== undefined ? 'ask' : undefined,
            },
        })
        const skillName = judgeInterveneSkillName(intervenor)
        addLog(state, zhugejin_huanshi_ownerIndex !== undefined
            ? `【${getGeneralName(intervenor)}】可发动【${skillName}】，由判定者从其手牌或装备区选一张牌修改判定`
            : `【${getGeneralName(intervenor)}】可发动【${skillName}】修改判定`)
        return
    }
    // 无人介入，直接结算
    if (resolveLuoshenJudge(state, general, judgeCard)) {
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'zhenji_luoshen_continue',
                skillName: '洛神',
                description: '继续判定',
            },
        })
    }
    // 落英（界曹植）：判定牌未被洛神获得时仍在弃牌堆
    askLuoying(state, [judgeCard], general)
}

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhenji_luoshen', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    if (String(data.action ?? '') === 'decline') {
        addLog(state, `【${getGeneralName(general)}】放弃发动【洛神】`)
        return
    }
    beginLuoshen(state, general)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, 'zhugeliang_guanxing', ((state, general, pending, data) => {
    state.pendingResponseQueue.shift()
    const ctx = pendingCtx(pending)
    const cards = (ctx.guanxingCards as typeof state.deck | undefined) ?? []
    if (String(data.action ?? '') === 'decline') {
        state.deck.unshift(...cards)
        addLog(state, `【${getGeneralName(general)}】放弃发动【观星】`)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_GUANXING_ARRANGE,
        targetGeneralIndex: state.generals.indexOf(general),
        context: { guanxingCards: cards },
    })
    addLog(state, `【${getGeneralName(general)}】发动【观星】，观看了${cards.length}张牌`)
}) as ResponseHandler)

/**
 * 飞扬（欢乐成双 4 号位限定技）：准备阶段，若判定区内有牌且手牌不少于两张，
 * 可弃置两张手牌，然后弃置判定区内的一张牌。整局限一次（记入 usedLimitedSkills）；
 * 询问过即记入 skillsUsedThisTurn，避免同一回合经不同准备阶段入口重复询问。
 */
export function maybeHuanleFeiyang(state: GameState, general: GeneralInstance): boolean {
    if (state.mode !== GameMode.HUANLE_SHUANG) return false
    if (!hasSkillById(general, 'huanle_feiyang')) return false
    if (general.usedLimitedSkills.includes('huanle_feiyang')) return false
    if (general.skillsUsedThisTurn.includes('huanle_feiyang')) return false
    if (general.judgeZone.length === 0 || general.hand.length < 2) return false
    general.skillsUsedThisTurn.push('huanle_feiyang')
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'huanle_feiyang',
            skillName: '飞扬',
            description: '弃置两张手牌，然后弃置自己判定区内的一张牌',
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【飞扬】`)
    return true
}

export function runTurnStart(state: GameState): void {
    const general = getActiveGeneral(state)
    if (!general) return

    // 雪恨（关银屏）：已离开手牌的转化牌恢复原牌名
    expireXuehenCards(state)

    const name = getGeneralName(general)
    // 势敌（星黄忠）：记录当前是否为该角色的回合
    for (const g of state.generals) {
        if (g) g.huangzhongXingOwnTurn = g === general
    }
    // 诛（界孙休）：效果持续到持有者的下个回合开始
    if (general.yanzhuMarked) {
        general.yanzhuMarked = false
        addLog(state, `【${name}】的“诛”已失效`)
    }
    // 同协（赵俨）：“协”标记只持续到赵俨的下回合开始
    expireTongxieMarks(state, general)
    // 弘仪（羊徽瑜）：以本角色为来源的标记持续到“你的下个回合开始”
    if (clearHongyiMarksOf(state, state.generals.indexOf(general)) > 0) {
        addLog(state, `【${name}】的【弘仪】效果结束`)
    }

    // 星卜（谯周）的“下个回合”效果只在该回合有效，未用掉的部分在回合开始时作废
    general.drawPhaseBonus = 0
    general.skipDiscardPhase = false

    // ── 翻面：背面朝上的角色在其回合开始时翻回正面并跳过整个回合
    if (general.flipped) {
        general.flipped = false
        general.hasActed = true
        // 蜕骨（闪司马懿）：本回合因翻面被跳过 → 记下轮次，轮结束时补一个额外回合
        // 「轮」= roundSerial（每名存活角色各行动一次），不是行动单元大回合 roundNumber
        if (hasSkillById(general, 'simayi_shan_tuigu')) {
            general.tuiguSkippedRound = state.roundSerial ?? 0
        }
        state.turnPhase = TurnPhase.TURN_END
        addLog(state, `【${name}】从背面翻回正面，跳过本回合`)
        addFx(state, { kind: 'status', actor: state.generals.indexOf(general), statusChange: 'unflip' })
        notifyLordJucaiOnSkip(state, general, 'turn')
        triggerFrontFlipSkills(state, general)
        if (state.pendingResponseQueue.length === 0) advanceAfterTurn(state)
        return
    }

    addLog(state, `【${name}】回合开始`)
    state.turnPhase = TurnPhase.TURN_START
    state.turnSerial = (state.turnSerial ?? 0) + 1
    // 神速（SP夏侯渊）：额外回合内使用牌无距离限制（需在 turnSerial 自增之后挂上回合标记）
    maybeShensuExtraTurnStart(state, general)
    // ── 技能实现：回合开始快照 ──
    // 力激：本回合开始时存活角色数小于 5 时除数改为 4
    state.aliveCountAtTurnStart = state.generals.filter((g) => g.alive).length
    // 黠慧②：记下本回合开始时各角色手牌里的“黠慧”牌张数，回合结束时比是否减少
    state.xiahuiHandBase = {}
    for (const [i, g] of state.generals.entries()) {
        state.xiahuiHandBase[String(i)] = g.hand.filter((c) => c.xiahuiTagged).length
    }
    // 蛮异：高定本回合开始时的势力
    noteGaodingTurnStart(general)
    // 奋音 / 力激：留赞本回合的结算记录清零
    resetFenyinTurn(general)
    // 斗阵：只有自己的回合内才生效
    noteDouzhenTurnStart(general)
    // 骤临（闪邓艾）：记录本回合开始时「邓艾在其攻击范围内」的角色座位
    recordZhuolinTurnStart(state)
    // 鸾锁（神庞统）：回合开始时本回合所有角色不能弃置手牌、手牌视为【铁索连环】
    maybePangtongShenLuansuoTurnStart(state, general)
    // 连诛：本回合的“已指定目标 / 上一个选择”只在本回合有效
    general.lianzhuTargets = []
    general.lianzhuLastChoice = undefined
    general.lianzhuPhaseKey = undefined
    // 燔心（SP诸葛亮）：被“燔心”指定的角色回合开始时，可移去其“暴怒”并摸等量牌
    maybeFanxinTurnStart(state, general)
    // 轮次：每名存活角色各行动一次记为一轮（“每轮限一次”以此为基准）。
    // 血战到底 / 爬塔的“轮”由行动轮统一推进（爬塔在 bumpRogueRound 中同时推进 roundSerial
    // 并触发轮次钩子；血战同理），这里不再按座位重复自增。
    const roundSelfIdx = state.generals.indexOf(general)
    if (state.mode !== GameMode.BLOODY_BATTLE && state.variant !== 'roguelike' && state.variant !== 'tower_defense') {
        if ((state.roundSeen ?? []).includes(roundSelfIdx)) {
            state.roundSerial = (state.roundSerial ?? 0) + 1
            state.roundSeen = []
        }
        state.roundSeen = [...(state.roundSeen ?? []), roundSelfIdx]
    }
    // 同裳（向宠）：每轮开始自动指定共享装备的伙伴（不弹询问，避免在回合开始插队）
    maybeTongshangRoundStart(state)
    clearNewBatchTurnState(state)
    maybeChenshiQingbeiRoundStart(state)
    // 绯祸（神貂蝉）：每轮开始发“迷朦”；矜名/先略：回合开始询问
    maybeFeihuoRoundStart(state)
    maybeJinmingXianlveTurnStart(state, general)
    maybeJiangweiSpTurnStart(state, general)
    // 育贤（徐馨）：每轮开始时记录花色
    maybeXuxinYuxianRoundStart(state)
    state.attackUsedThisTurn = 0
    state.slashUsedThisTurn = 0
    // 戚乱（何太后）的 X 是「本回合」杀死的角色数×2 + 本回合死亡的角色数；
    // 这两个量以前只在 dying.ts 累加、从不清零，于是 X 会累积成整局的死亡总数
    state.turnDeathCount = 0
    state.turnKillCounts = undefined
    resetSkillUses(general)
    general.wineDrunk = false
    general.wineUsedPhaseKey = undefined
    general.wineBonusAttackNo = undefined
    general.skillsUsedThisTurn = []
    // 技能实现：奇袭 / 荡尘 / 顾曲 的回合级记录
    general.qixiUsedThisTurn = 0
    general.qixiBaseline = undefined
    general.dangchenTargetIndex = undefined
    general.dangchenX = 0
    general.dangchenPhaseKey = undefined
    expireGuqu(state, general)
    // 巧变（张郃-竞）：本回合被跳过的阶段记录，随回合重置
    general.skippedPhasesThisTurn = []
    general.rendeGivenThisTurn = 0
    general.rendeHealedThisTurn = false
    general.rendeReceivedThisPhase = []
    general.rendeSecondGivenThisTurn = false
    // 回合级通用状态位清零（供新武将技能使用）
    general.damageTakenThisTurn = 0
    general.damageDealtThisTurn = 0
    general.lastUsedCard = undefined
    // 蜕骨（闪司马懿）：本回合手牌上限加成随回合重置（只清自己的，避免动到别人的口径）
    if (hasSkillById(general, 'simayi_shan_tuigu')) general.handLimitDelta = 0
    // 飏驹（闪马超）：本回合的距离递减计数随回合重置（判据在包里）
    maybeYangjuTurnStart(general)
    // “本回合获得的牌”统计（腹鳞、承诏）只在本回合有效
    general.gainedCardsThisTurn = 0
    // 好施（界鲁肃）：“直到你的下个回合开始”的受益者标记在自己回合开始时作废
    general.haoshiGuardReceiver = undefined
    // 博图（界吕蒙）：记录弃牌堆快照，回合结束时用它判断本回合置入弃牌堆的牌是否凑齐四种花色
    // 远虑 / 赈济：本回合进入弃牌堆的牌 = 弃牌堆相对这个快照的增量
    state.turnDiscardBaseline = state.discard.map((c) => c.id)
    general.discardBaseline = hasSkillById(general, 'lvmeng_jie_botu')
        ? state.discard.map((c) => c.id)
        : undefined
    general.fenxunTargetIndex = undefined
    general.fenxunNoPenalty = undefined
    // 陷阵（界高顺）：“本回合下一张牌被取消”的标记只在自己回合内有效
    general.xianzhenCancelTurn = undefined
    // 短兵（界丁奉）：上一张牌的目标记录随回合重置
    general.duanbingPrevTargets = undefined
    general.duanbingPrevTurn = undefined
    general.duwuLockedThisPhase = false
    // 平衡版新武将的回合级状态
    general.luoyiActive = false
    general.qianxiColor = undefined
    general.qizhiCount = 0
    general.dufengBonus = 0
    general.cardsUsedThisTurn = 0
    general.forbiddenTargetIndices = undefined
    general.forbiddenTargetTurn = undefined
    general.cannotUseHandTurn = undefined
    handleNewGeneralsTurnStart(state, general)
    // 鸡肋（杨修）：直到该角色自己的下个回合开始，封锁声明的牌类别手牌
    general.jileiCategory = undefined
    general.damageTakenBonusTurn = undefined
    general.yijueHeartBonusTurn = undefined
    general.yijueHeartTarget = undefined
    general.gainedCardIdsThisTurn = []
    general.luechengSlashIds = []
    general.luechengTarget = undefined
    general.luechengTurn = undefined
    general.menghuo_sp_manwang_step = 0
    general.panqinDiscardIds = []
    general.panqinPhaseKey = undefined
    // 佐练的额度是「每个出牌阶段」，重置在 beginActionPhase（回合开始这里清会让额外出牌阶段拿不到第二次）
    // 义绝（界关羽）：非锁定技失效与禁用手牌只持续到当前回合结束
    for (const g of state.generals) {
        g.yijueNoSkillTurn = undefined
        if (g !== general) g.cannotUseHandTurn = undefined
    }
    general.extraSlashCount = 0
    general.qiangxiUsesPhase = 0
    general.qiangxiTargetsPhase = []
    general.zhanjueDrawnThisPhase = 0
    general.qiceBonusThisTurn = 0
    general.weikuiTargetSeat = undefined
    general.weikuiTurn = undefined
    // 乱斗版新增武将的回合级状态
    general.chenglueSuits = []
    general.usedCardCategories = []
    general.basicUsedThisTurn = []
    general.basicUsedActualThisTurn = []
    // 族陈群 / 族陈泰：回合级状态
    general.usedCardNamesThisTurn = []
    // 族钟毓 / 族钟繇：本回合使用过的牌数（捷谏 / 诫厉）
    general.usedCardsTurnNoResponse = 0
    // 族钟毓：惶汗的本回合发动次数
    general.huanghanCount = 0
    general.huanghanTurn = undefined
    general.fenjianUsed = []
    general.fenjianLastTarget = undefined
    general.fenjianPhaseKey = undefined
    general.fenjianRangePenalty = 0
    general.gezhiLockTurn = undefined
    general.gezhiLockCategories = undefined
    // 燃己（谋姜维）：阶段数按自己回合内的用牌阶段统计
    general.usedCardPhases = []
    general.infiniteRangePhase = false
    general.gongqiSuit = undefined
    general.yanyuRecast = 0
    general.yanyuNonSlashRecasts = 0
    general.yanyuDisabledTurn = undefined
    general.handLimitDelta = 0
    // 诏图（曹芳）：目标执行的额外回合手牌上限-2，仅该回合生效
    if (general.zhaotuPenaltyPending) {
        general.zhaotuPenaltyPending = false
        general.handLimitDelta = (general.handLimitDelta ?? 0) - 2
    }
    general.caojieJieHuiminBonus = 0
    general.runweiDelta = 0
    general.handLimitOverride = undefined
    general.jigongActive = false
    general.jigongDrawn = undefined
    general.yaomingTurn = undefined
    general.cardsUsedOnOthersThisTurn = 0
    general.jisheCount = 0
    general.lihuoFirePhase = false
    general.lihuoDamaged = false
    general.jiaozhaoCardId = undefined
    general.jiaozhaoAs = undefined
    general.zhenguTargets = []
    general.paoxiaoBonus = false
    general.mijiExtraThisTurn = false
    // 乱斗版扩展（二）回合级状态
    general.extraSlashTargets = 0
    general.slashNoRangeTurn = false
    general.cannotSlashTurn = false
    general.slashUnavoidableTurn = false
    general.slashRedRangeTurn = false
    general.ignoreArmorTargetIndex = undefined
    general.unlimitedTargetIndex = undefined
    general.extraTargetIndex = undefined
    general.xianzhenTurn = undefined
    general.xianzhenLoseIndex = undefined
    general.shuangxiongColor = undefined
    general.pindiCount = 0
    general.pindiTargets = []
    general.pindiTargetPhaseKeys = []
    general.pindiCategories = []
    // 技能实现：本回合/本阶段的技能状态
    general.duduanPlan = undefined
    // 狭策（SP陈宫）：目标的下个回合开始时装上“只能使用一张手牌”的限制
    if (general.xiaceAwait) {
        general.xiaceAwait = false
        general.xiaceTurn = state.turnSerial
        general.xiaceCardId = undefined
    }
    // 秘会（SP貂蝉）：额外回合按选定的阶段计划执行（六个阶段里挑三个）
    general.skipEndPhaseThisTurn = undefined
    if (general.mihuiPlanPending && general.mihuiPlanPending.length > 0) {
        const order = [...general.mihuiPlanPending]
        general.duduanPlan = { order, idx: 0, sixPhases: true }
        general.mihuiPlanPending = undefined
        // 计划里没有结束阶段时，本回合收尾跳过整段结束阶段
        general.skipEndPhaseThisTurn = !order.includes('end')
    }
    general.yingluePhaseKey = undefined
    general.yinglueUsed = []
    general.yanyuLostSlashes = 0
    general.lingrenPhaseKey = undefined
    general.lingrenBonusCardId = undefined
    general.lingrenBonusTargetIndex = undefined
    expireLingrenSkills(state, general)
    expireLiuhongZhihuSkills(state, general)
    clearYangzhiWanyiAtTurnStart(state, general)
    general.duanfaCount = 0
    general.yirongUsesPhase = 0
    general.damagedCardIds = []
    general.phaseEndDraw = 0
    general.changbiaoDamaged = 0
    // 箜声（界周妃）：kongshengActive 表示「其武将牌上仍有未结算的声」，不能跨回合清（不使用则留到下次结束阶段）
    // 乱斗版扩展（四）：回合级状态
    general.jinceCategories = []
    general.jinceSuits = []
    general.fenliSkips = 0
    general.liegongBonusTargets = undefined
    general.discardedCardThisTurn = false
    general.yuxuPenalty = false
    general.xiongluanTarget = undefined
    general.xiongluanTurn = undefined
    // 乱斗版扩展（五）：回合级状态
    general.slashLimitDelta = 0
    general.slashNotInHandLimit = false
    // 善断（周处）：本回合阶段数值在首次进入阶段时重新分配
    general.shanduanDraw = undefined
    general.shanduanRange = undefined
    general.shanduanShaValue = undefined
    general.shanduanHandLimit = undefined
    // 乱斗版扩展（七）：龙临（闪赵云）的“只能指定自己”限制
    general.onlySelfTargetPhase = false

    // 星卜（谯周）：上回合亮出红牌数对应的效果，在自己的下个回合开始时生效
    if (general.qiaozhou_xingbu_mode) {
        const mode = general.qiaozhou_xingbu_mode
        general.qiaozhou_xingbu_mode = undefined
        if (mode === 'three') {
            general.drawPhaseBonus = (general.drawPhaseBonus ?? 0) + 2
            general.slashLimitDelta = (general.slashLimitDelta ?? 0) + 1
            addLog(state, `【${name}】的【星卜】生效：摸牌阶段多摸两张牌，本回合使用【杀】次数上限+1`)
        } else if (mode === 'two') {
            general.slashLimitDelta = (general.slashLimitDelta ?? 0) - 1
            general.skipDiscardPhase = true
            addLog(state, `【${name}】的【星卜】生效：本回合使用【杀】次数上限-1，跳过弃牌阶段`)
        } else {
            general.prepDiscardPending = (general.prepDiscardPending ?? 0) + 1
            addLog(state, `【${name}】的【星卜】生效：准备阶段须弃置一张手牌`)
        }
    }
    // 立牧（刘焉）：出牌阶段限一次，随回合重置
    general.limuUsedPhase = false

    // “本回合”语义的状态位：每次都回合都需要对全体清零
    // - damageTakenThisTurn：矢北判定“本回合第一次受伤”（可能在别人的回合受伤）
    // - zhichiImmuneTurn：智迟的免疫只持续到受伤所在回合结束
    for (const g of state.generals) {
        g.damageTakenThisTurn = 0
        g.damageTimesThisTurn = 0
        // 挟势（谋杨奉）：记下本回合开始时的手牌数，结束阶段与它比较
        g.xieshiHandStart = g.hand.length
        g.xieshiAskedTurn = undefined
        g.zhichiImmuneTurn = undefined
        // 謇谔（陆凯）①/②：抵消封锁与“不能成为目标”只持续到本回合结束
        g.jianEBlockNegateThisTurn = undefined
        g.jianEBlockExemptCardId = undefined
        g.jianEImmuneThisTurn = undefined
        // 文灿（郤正）：无距离与次数限制的角色只在本回合有效
        g.wenkanTargets = undefined
        g.wenkanTurn = undefined
        // 奇谋（魏延）：距离与杀次数加成只持续到本回合结束
        g.qimouDistanceReduce = 0
        g.qimouSlashBonus = 0
        // 乱斗版扩展（四）：“本回合”语义的状态位在回合切换时统一作废
        g.discardedCardThisTurn = false
        // 识预（王元姬）：被标记角色本回合使用过的牌的类别
        g.shiyuUsedCategories = []
        // 精策（界郭淮）：使用过的牌的类别/花色只统计本回合
        g.jinceCategories = []
        g.jinceSuits = []
        g.liegongBonusTargets = undefined
        // 亢锐（SP张翼）：“本回合首次受伤”“下次伤害+1”“手牌上限为0”均只在本回合有效
        g.kangruiTurn = undefined
        g.kangruiBonus = false
        g.kangruiWatch = false
        g.kangruiHandLimitZero = false
        // 殿军（SP张翼）：上回合未消费的额外出牌阶段标记不能带进新回合
        g.dianjunPending = false
        if (g.handForbiddenTurn !== undefined && g.handForbiddenTurn !== state.turnSerial) {
            g.handForbiddenTurn = undefined
        }
        if (g.xiongluanTurn !== undefined && g.xiongluanTurn !== state.turnSerial) {
            g.xiongluanTurn = undefined
            g.xiongluanTarget = undefined
        }
        // 惴恐（界伏皇后）：只能指定自己为目标的限制只持续到该回合结束
        if (g.useOnlySelfTurn !== undefined && g.useOnlySelfTurn !== state.turnSerial) {
            g.useOnlySelfTurn = undefined
        }
        // 献图（界张松）：贡献记录只在本阶段有效
        if (g.xiantuTurn !== undefined && g.xiantuTurn !== state.turnSerial) {
            g.zhangsong_xiantu_targetIndex = undefined
            g.xiantuCount = undefined
            g.xiantuTurn = undefined
            g.xiantuDamageBaseline = undefined
        }
        // 顽抗（谋淳于琼）：伤害来源记录只在本回合有效
        g.wankangSources = undefined
        g.wankangTurn = undefined
        // 知略（星张郃）/ 枪舞（张星彩）：阶段内的次数与点数记录不带进新回合
        g.zhiluePhaseKey = undefined
        g.zhilueUsed = undefined
        g.zhilueCount = undefined
        g.qiangwuPhaseKey = undefined
        g.qiangwuValue = undefined
        g.qiangwuBonusCardId = undefined
        // 飞军 / 审时：次数限制按阶段
        g.feijunPhaseKey = undefined
        g.shenshiPhaseKey = undefined
        // 誓仇（SP马超）：跨回合不保留上一张【杀】的记录
        g.shichouCardId = undefined
        g.shichouDamage = undefined
        // 博名（许靖）：展示记录只用于同一次比较
        g.bomingLastNames = undefined
        // 恶荐（许靖）：记录随回合结束清理（牌若仍在手则下回合重新触发）
        g.ejianCardIds = undefined
    }

    // 威风（星张辽）：阳面施加的“下次伤害+1”持续到其下个回合开始
    const weifengIdx = state.generals.indexOf(general)
    for (const t of state.generals) {
        if (t.weifengBonus === weifengIdx) t.weifengBonus = undefined
    }

    // 劫营①（神甘宁）：回合开始时，若没有有“营”标记的角色，获得“营”
    if (hasSkillById(general, 'ganning_shen_jieying') && !state.generals.some(g => g.yingMark)) {
        general.yingMark = true
        addLog(state, `【${name}】发动【劫营】，获得“营”标记`)
    }

    // 评鉴（界许劭）：上一回合选定但一直未到对应时机发动的访客技能到此失效；
    // 既然没实际发动过，就不移去访客。
    const xushaoGrants = general.xushaoJieGrants ?? []
    if (xushaoGrants.length > 0) {
        general.xushaoJieGrants = []
        general.xushaoJieGrantVisitor = []
        const grantsText = xushaoGrants.map(id => getSkillDefById(id)?.name ?? id).join('、')
        addLog(state, `【${name}】【评鉴】待发动的【${grantsText}】已失效`)
    }
    // 盈门（界许劭）：回合开始时将“访客”补至四张
    refillYingmenVisitors(state, general)
    // 勤励（王皑）：准备阶段摸一张牌并标记为“勤励”牌
    if (hasSkillById(general, 'wangai_qinli') && state.deck.length > 0) {
        const qlDrawn = drawCards(state, 1)
        general.hand.push(...qlDrawn)
        general.qinliCardIds = [...(general.qinliCardIds ?? []), ...qlDrawn.map(c => c.id)]
        addLog(state, `【${name}】【勤励】准备阶段摸${qlDrawn.length}张牌`)
    }
    // 穆荫（族吴苋）：回合开始时令一名手牌上限不为全场最大的同族角色手牌上限+1
    triggerMuyinTurnStart(state, general)
    // 明访①（谋蒋干）：回合开始时，令一名其他角色展示一张手牌
    maybeMingfangTurnStart(state, general)
    // 备战（审配）：上回合被备战补过牌的角色，若起手手牌最多则本回合只能指定自己
    maybeShenpeiBeizhanTurnStart(state, general)

    // 新五将：冠武（谋关羽）/ 横野回血（谋吕蒙）/ 抗明解锁（谋骆统）
    maybeFiveNewGeneralsTurnStart(state, general)
    // 亢勇（谋典韦）：回合开始回满体力并记下回复量，回合结束失去等量体力
    maybeDianweiMouKangyongTurnStart(state, general)
    // 回合额度重置（谋赵云龙胆）与协力 / 追还相关回合钩子
    resetCoopTurnState(state)
    maybeCoopTurnStart(state, general)

    // 贵相（族吴苋）：第 X 个阶段改为出牌阶段
    // 暮锐（张翼）：你的回合开始时，可使用一张牌
    maybeMuruiTurnStart(state, general)
    // 蜕骨（闪司马懿）：回合开始时询问是否翻面（队列里已有别的询问时等下一轮再问）
    if (state.pendingResponseQueue.length === 0 && maybeTuiguTurnStart(state, general)) return
    // 惊雷（闪张角）：准备阶段可选择一名角色，令若干角色各对其造成 1 点雷电伤害
    if (state.pendingResponseQueue.length === 0) maybeJingleiAsk(state, general)

    if (maybeGuixiang(state, general, 'prep')) return

    // 笔心（张芝）：任意角色的准备阶段可声明牌的类别并摸牌（洗墨会逐步收窄到只有自己）
    if (maybeBixinPrep(state, general)) return

    // 跋扈（斗地主地主技）：锁定技，准备阶段摸一张牌
    // 势桓阶同时有【共谋】：先共谋换手牌、再跋扈摸一张（否则会把跋扈摸到的牌一起换给对手）
    if (state.mode === GameMode.DOUDIZHU && hasSkillById(general, 'doudizhu_bahu')
        && !shouldDeferBahuForGongmou(state, general)) {
        const bahuDrawn = drawCards(state, 1)
        general.hand.push(...bahuDrawn)
        addLog(state, `【${name}】发动【跋扈】，摸${bahuDrawn.length}张牌`)
        noteQianlongGain(state, general, bahuDrawn)
    }

    // 忿肆（曹髦）：锁定技，准备阶段对一名体力值不小于你的角色造成1点伤害；
    // 若该角色不是你，其视为对你使用一张【杀】（走完整【杀】结算）
    if (hasSkillById(general, 'caomao_fensi')) {
        triggerFensi(state, general)
    }

    // 天启（志张角）：“本回合被使用过牌名”的全局记录随回合重置
    state.usedCardNamesThisTurn = []
    // 众信（志张角）：本回合已选择的选项随回合重置
    for (const g of state.generals) {
        g.zhongxinChosenTurn = []
    }
    // 乱斗版扩展（九）：回合级状态
    general.cardsUsedTurnCount = 0
    general.yingyuanNames = []
    general.moshiCards = []
    general.moshiUseIndex = 0
    general.niguBonus = 0
    general.extraActionPhase = false
    // 笔伐（陈琳）：有“笔伐”牌的角色回合开始时观看此牌并抉择
    triggerBifaTurnStart(state, general)
    // 先辅（戏志才）：游戏开始时选择一名其他角色
    triggerXianfuChoose(state, general)

    // ── 回合开始时（其他角色的技能）
    // 嬉战（花鬘）：其他角色的回合开始时，弃一张牌令本回合「芳踪」失效，或失去1点体力
    maybeXizhanTurnStart(state, state.generals.indexOf(general))
    // 骁果（界乐进）：其他角色的开始阶段，可弃置一张牌，令其弃置装备牌或受到1点伤害
    for (const yj of state.generals) {
        if (!yj.alive || yj === general) continue
        if (!hasSkillById(yj, 'yuejin_jie_xiaoguo')) continue
        // 回合开始块在每次其它技能响应后可能从头重跑：用「当前回合角色 + 轮次」记账，
        // 二者在重入时不变，换人或进新一轮时才变，避免同一回合反复询问。
        const xgKey = `${state.activeGeneralIndex}:${state.roundSerial ?? 0}`
        if (yj.xiaoguoAskedKey === xgKey) continue
        const yjCandidates = [
            ...yj.hand.map(c => c.id),
            ...Object.values(yj.equip).filter(Boolean).map(c => c!.id),
        ]
        if (yjCandidates.length === 0) continue
        yj.xiaoguoAskedKey = xgKey
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(yj),
            context: {
                skillId: 'yuejin_xiaoguo',
                skillName: '骁果',
                description: `弃置一张牌，令【${name}】选择一项：1.弃置一张装备牌；2.受到你对其造成的1点伤害`,
                candidateCardIds: yjCandidates,
                allowEquip: true,
                yuejin_xiaoguo_targetIndex: state.generals.indexOf(general),
                yuejin_xiaoguo_areaPick: true,
            },
        })
        addLog(state, `【${getGeneralName(yj)}】可发动【骁果】`)
    }

    // 惴恐（界伏皇后）：其他角色的回合开始时，若你已受伤，你可以与其拼点
    for (const fh of state.generals) {
        if (!fh.alive || fh === general) continue
        if (!hasSkillById(fh, 'fuhuanghou_zhuikong')) continue
        if (fh.hp >= fh.maxHp) continue
        if (fh.hand.length === 0 || general.hand.length === 0) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(fh),
            context: {
                skillId: 'fuhuanghou_zhuikong',
                skillName: '惴恐',
                description: `与【${name}】拼点：若你赢，其本回合使用牌只能指定自己为目标；否则你获得其拼点的牌且其视为对你使用一张【杀】`,
                fuhuanghou_zhuikong_opponentIndex: state.generals.indexOf(general),
            },
        })
        addLog(state, `【${getGeneralName(fh)}】可发动【惴恐】`)
    }

    // 陷嗣②（刘封）：其他角色可以移去两张“逆”，视为对刘封使用一张【杀】
    for (const lf of state.generals) {
        if (!lf.alive || lf === general) continue
        if (!hasSkillById(lf, 'liufeng_xiansi')) continue
        if ((lf.generalPile?.length ?? 0) < 2) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'liufeng_xiansi_use',
                skillName: '陷嗣',
                description: `移去【${getGeneralName(lf)}】的两张“逆”，视为对其使用一张【杀】`,
                liufeng_xiansi_ownerIndex: state.generals.indexOf(lf),
            },
        })
        addLog(state, `【${name}】可移去【${getGeneralName(lf)}】的两张“逆”，视为对其使用一张【杀】`)
    }

    // 自立（界钟会觉醒技）：一名角色的准备阶段，若“权”≥3 → 减1体力上限并获得【排异】，然后选择一项
    for (const zh of state.generals) {
        if (!zh.alive || zh.awakened) continue
        if (!hasSkillById(zh, 'zhonghui_zili')) continue
        if ((zh.generalPile?.length ?? 0) < 3) continue
        zh.awakened = true
        zh.maxHp = Math.max(0, zh.maxHp - 1)
        if (zh.hp > zh.maxHp) zh.hp = zh.maxHp
        zh.acquiredSkills.push('zhonghui_paiyi')
        addLog(state, `【${getGeneralName(zh)}】发动【自立】觉醒！减1点体力上限，获得【排异】`)
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(zh),
            context: {
                skillId: 'zhonghui_zili',
                skillName: '自立',
                description: '选择一项：1.回复1点体力；2.摸两张牌',
                options: [
                    { action: 'heal', label: '回复1点体力' },
                    { action: 'draw', label: '摸两张牌' },
                ],
            },
        })
    }

    // ── 准备阶段门禁：秘会（SP貂蝉）的六阶段计划里没有准备阶段时，整段准备阶段技能略过
    if (general.duduanPlan?.sixPhases) {
        if (general.duduanPlan.order[general.duduanPlan.idx] === 'prep') {
            general.duduanPlan.idx += 1
        } else {
            addLog(state, `【${name}】本回合没有准备阶段`)
            duduanContinue(state, general)
            return
        }
    }

    // ── 准备阶段被动
    // 伏间（曹婴）：准备阶段观看一名其他角色的 X 张手牌（X 为体力值）
    if (maybeCaoyingFujianPrepare(state, general)) return
    // 劫火（闪周瑜）：回合开始时询问是否令场上下次伤害改为3点火焰伤害
    if (maybeZhouyuShanJiehuoTurnStart(state, general)) return
    // 潮汐（严峻）：转换技，准备阶段阳摸两张 / 阴弃两张
    if (maybeYanjunChaoxiPrepare(state, general)) return
    // 蜕生（谋张让）：限定技，准备阶段或进入濒死时发动
    if (maybeZhangrangMouTuishengPrepare(state, general)) return
    // 佯疾（族荀爽）：准备阶段可使用一张牌
    maybeXunshuangBanjiPrep(state, general)

    // 纵横（SP蒋干）：准备阶段观看两名其他角色的手牌并拆牌
    maybeJiangganSpZongheng(state, general)

    // 乘变（SP刘备）：准备阶段摸一张、延时拼点并视为使用【决斗】
    maybeChengbian(state, general)

    // 阴锋（曹仁）：下个回合开始时，之前挂出的“伤害视为失去体力”到此结束
    clearCaorenYinfengMarks(state, general)
    // 佯北（曹仁）：准备阶段可翻面并摸三张牌
    maybeCaorenBangbeiPrep(state, general)

    // 莽伏（SP陈宫）：其他角色的准备阶段。询问排进队列即可，准备阶段的续接由它的响应负责
    maybeChengongSpMangfu(state, general)

    // 射却（星甘宁）：其他角色的准备阶段，若其装备区里有牌 → 可对其使用一张【杀】（无视防具）
    maybeXingganningSheque(state, general)

    // 援资（卫兹）：其他角色的准备阶段，可把全部手牌交给其（每轮限一次）
    maybeWeiziYuanzi(state, general)
    // 义绝（SP关羽）：准备阶段，其他角色依次决定是否交给其一张牌
    maybeGuanyuSpYijue(state, general)
    // 覆阵（SP文鸯）：准备阶段失去1点体力，视为使用一张可多目标的雷【杀】
    maybeWenyangSpFuzhen(state, general)
    // 横槊（曹操 / 界曹操）：准备阶段对一名魏势力角色使用一张无距离限制的【杀】
    maybeCaocaoHengshuoStart(state, general)
    // 死志（SP貂蝉）：准备阶段可摸两张牌并拼点
    maybeDiaochanSpSizhi(state, general, 'prepare')
    // 龙烬（界赵云）：觉醒后的五个回合逐次递减，归零收回【龙胆】【冲阵】
    tickZhaoyunJieLongjin(state)

    // 狭策（SP陈宫）：准备阶段，令一名角色于其下个出牌阶段只能使用一张手牌
    if (maybeChengongSpXiace(state, general)) return

    // 点虎（黄权）：游戏开始时选择一名其他角色（首次回合开始时询问一次）
    for (const g of state.generals) {
        if (!g.alive || g.dianhuPrompted || g.dianhuTargetIndex !== undefined) continue
        if (!hasSkillById(g, 'huangquan_dianhu')) continue
        g.dianhuPrompted = true
        const dianhuOwnerIdx = state.generals.indexOf(g)
        const candidateIndices = state.generals
            .map((x, i) => ({ x, i }))
            // 权威文本：令一名敌方角色获得“筹进”；候选不得包含自己人
            .filter(({ x, i }) => x.alive && i !== dianhuOwnerIdx && x.faction !== g.faction)
            .map(({ i }) => i)
        if (candidateIndices.length === 0) continue
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_DIANHU_TARGET,
            targetGeneralIndex: state.generals.indexOf(g),
            context: { candidateIndices },
        })
    }

    // 潜袭（马岱）：展示一张手牌，距离1的其他角色不能用/打出同色手牌，且此牌伤害+1
    if (hasSkillById(general, 'madai_qianxi') && general.hand.length > 0) {
        const madai_qianxi_candidates = state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g, idx }) => g.alive && idx !== state.generals.indexOf(general)
                && getAttackRange(general, g, state.generals).distance <= 1)
            .map(({ idx }) => idx)
        if (madai_qianxi_candidates.length > 0) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'madai_qianxi',
                    skillName: '潜袭',
                    description: '展示一张手牌：距离1的其他角色本回合不能使用或打出同色手牌，你本回合使用此牌造成的伤害+1',
                    madai_qianxi_candidates,
                },
            })
            addLog(state, `【${name}】可发动【潜袭】`)
        }
    }

    // 若愚（界刘禅主公技·觉醒技）：准备阶段若体力值最小 → 加1体力上限并回复1点体力，获得【激将】
    if (hasSkillById(general, 'liushan_jie_ruoyu') && !general.awakened) {
        const aliveForRuoyu = state.generals.filter(g => g.alive)
        const minHpForRuoyu = aliveForRuoyu.length > 0 ? Math.min(...aliveForRuoyu.map(g => g.hp)) : general.hp
        if (general.hp <= minHpForRuoyu) {
            general.awakened = true
            general.maxHp += 1
            general.hp = Math.min(general.maxHp, general.hp + 1)
            general.acquiredSkills.push('liubei_jijiang')
            addLog(state, `【${name}】发动【若愚】觉醒！体力上限+1，回复1点体力，获得【激将】`)
        }
    }
    // 鸿举（毌丘俭觉醒技）：准备阶段“荣”≥3 且已有角色阵亡 → 摸等量牌、可替换“荣”，减1体力上限并获得【清侧】
    if (hasSkillById(general, 'guanqiujian_hongju') && !general.awakened
        && (general.generalPile?.length ?? 0) >= 3
        && state.generals.some(g => !g.alive)) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'guanqiujian_hongju',
                skillName: '鸿举',
                description: `“荣”${general.generalPile!.length}张：摸等量牌，可用若干张手牌替换等量“荣”（至少1张），然后减1点体力上限并获得【清侧】`,
            },
        })
        addLog(state, `【${name}】可发动【鸿举】`)
    }

    // 凿险（邓艾觉醒技）：准备阶段“田”≥3 → 减1体力上限，获得急袭
    if (hasSkillById(general, 'dengai_zaoxian') && !general.awakened
        && (general.generalPile?.length ?? 0) >= 3) {
        general.awakened = true
        general.maxHp = Math.max(0, general.maxHp - 1)
        if (general.hp > general.maxHp) general.hp = general.maxHp
        general.acquiredSkills.push('dengai_jixi')
        addLog(state, `【${name}】发动【凿险】觉醒！减1体力上限，获得【急袭】`)
    }

    // 德彰（羊祜觉醒技）：准备阶段若没有“绥”→ 减1体力上限，获得【卫戍】
    if (hasSkillById(general, 'yanghu_dezhang') && !general.awakened
        && !(general.huaiyuanSui ?? []).some(id => general.hand.some(c => c.id === id))) {
        general.awakened = true
        general.maxHp = Math.max(0, general.maxHp - 1)
        if (general.hp > general.maxHp) general.hp = general.maxHp
        general.huaiyuanSui = []
        general.acquiredSkills.push('yanghu_weishu')
        addLog(state, `【${name}】发动【德彰】觉醒！减1体力上限，获得【卫戍】`)
    }

    // 成章（界曹植觉醒技）：准备阶段造成与受到的伤害值之和≥7 → 回复1点体力、摸一张牌、修改【酒诗】
    if (hasSkillById(general, 'caozhi_jie_chengzhang') && !general.awakened
        && (general.damageDealtTotal ?? 0) + (general.damageTakenTotal ?? 0) >= 7) {
        general.awakened = true
        general.hp = Math.min(general.maxHp, general.hp + 1)
        const czDrawn = drawCards(state, 1)
        general.hand.push(...czDrawn)
        general.jiushiModified = true
        addLog(state, `【${name}】发动【成章】觉醒！回复1点体力，摸${czDrawn.length}张牌，修改【酒诗】`)
    }

    // 昭讨（杜预觉醒技）：准备阶段，若发动过至少3次“三陈” → 减1点体力上限并获得【破竹】
    if (hasSkillById(general, 'duyu_zhaotao') && !general.awakened
        && (general.sanchenTotal ?? 0) >= 3) {
        general.awakened = true
        general.maxHp = Math.max(0, general.maxHp - 1)
        if (general.hp > general.maxHp) general.hp = general.maxHp
        general.acquiredSkills.push('duyu_pozhou')
        addLog(state, `【${name}】发动【昭讨】觉醒！减1点体力上限，获得【破竹】`)
    }

    // 拜印（神司马懿·觉醒技）：准备阶段若“忍”≥4 → 减1点体力上限，获得【极略】
    if (hasSkillById(general, 'simayi_shen_baiyin') && !general.awakened
        && (general.renjieMarks ?? 0) >= 4) {
        general.awakened = true
        general.maxHp = Math.max(0, general.maxHp - 1)
        if (general.hp > general.maxHp) general.hp = general.maxHp
        grantJilue(state, general)
        addLog(state, `【${name}】发动【拜印】觉醒！减1点体力上限（${general.hp}/${general.maxHp}），获得【极略】`)
    }

    // 战神（吕布-竞）：准备阶段，选择一项未获得的效果获得直到本局结束
    if (hasSkillById(general, 'lvbu_jing_zhanshen')) {
        const gained = general.zhanshenEffects ?? []
        const available: { action: string; label: string }[] = []
        if (!gained.includes(1)) available.push({ action: '1', label: '摸牌阶段多摸一张牌' })
        if (!gained.includes(2)) available.push({ action: '2', label: '使用【杀】造成的伤害+1' })
        if (!gained.includes(3)) available.push({ action: '3', label: '使用【杀】可额外选择一个目标' })
        if (!gained.includes(4) && hasSkillById(general, 'lvbu_jing_xiaoxiong')
            && general.seatRole !== SeatRole.COMMANDER) {
            available.push({ action: '4', label: '出牌阶段可以多使用一张【杀】（先锋技）' })
        }
        if (available.length > 0) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'lvbu_jing_zhanshen',
                    skillName: '战神',
                    description: '选择一项未获得的效果获得直到本局结束',
                    options: available,
                },
            })
            addLog(state, `【${name}】可发动【战神】选择一项效果`)
        }
    }

    // 登锋（谋张辽）：准备阶段，选择一名其他角色并选择一项；背水失去 1 点体力
    if (hasSkillById(general, 'zhangliao_mou_dengfeng')) {
        const dengfengCandidates = state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g, idx }) => g.alive && idx !== state.generals.indexOf(general))
            .map(({ idx }) => idx)
        if (dengfengCandidates.length > 0) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'zhangliao_mou_dengfeng',
                    skillName: '登锋',
                    description: '选择一项：1.选择其装备区里至多两张牌，令其获得之；2.你从牌堆中获得一张【杀】',
                    options: DENGFENG_OPTIONS,
                },
            })
            addLog(state, `【${name}】可发动【登锋】`)
        }
    }

    // 返乡（SP孙尚香觉醒技）：场上有“已受伤且被你【良助】令其摸牌”的角色 → 加1体力上限、回复1体力、改吴势力并获得枭姬
    if (hasSkillById(general, 'sp_sunshangxiang_fanxiang') && !general.awakened
        && state.generals.some((g) => g.alive && g.hp < g.maxHp
            && (general.liangzhuHelped ?? []).includes(g.generalId))) {
        general.awakened = true
        general.maxHp += 1
        if (!general.noRecoverUntilKill) general.hp = Math.min(general.hp + 1, general.maxHp)
        general.kingdomOverride = 'wu'
        general.acquiredSkills.push('sunshangxiang_xiaoji')
        addLog(state, `【${name}】发动【返乡】觉醒！体力上限+1并回复1点体力，势力变更为“吴”，获得【枭姬】`)
    }

    // 绝地（祖茂）：准备阶段，若有“引兵”牌，可（非锁定）选择一项：
    // 1.移去所有“引兵”并将手牌摸至体力上限；2.令一名角色（不限体力、可含自己）获得所有“引兵”，
    // 然后其回复 1 点体力并摸等量的牌。
    if (hasSkillById(general, 'zumao_juedi') && (general.generalPile?.length ?? 0) > 0) {
        const selfIdx = state.generals.indexOf(general)
        const candidates = state.generals
            .map((g, idx) => ({ g, idx }))
            .filter(({ g }) => g.alive)
            .map(({ idx }) => idx)
        const juediOptions: { action: string; label: string }[] = [
            { action: 'draw', label: '移去所有“引兵”牌，将手牌摸至体力上限' },
        ]
        if (candidates.length > 0) {
            juediOptions.push({ action: 'give', label: '令一名角色获得所有“引兵”牌，然后其回复1点体力并摸等量的牌' })
        }
        // 文本「你可以选择一项」：列出放弃项（方案 A：带 options 的窗口没有放弃项会被判强制窗）
        juediOptions.push({ action: 'decline', label: '不发动' })
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: selfIdx,
            context: {
                skillId: 'zumao_juedi',
                skillName: '绝地',
                description: `“引兵”${general.generalPile!.length}张，选择一项`,
                options: juediOptions,
                zumao_juedi_candidates: candidates,
            },
        })
        addLog(state, `【${name}】询问是否发动【绝地】`)
    }

    // 推锋（李通 / 界李通）：准备阶段移去所有“锋”，摸等量牌并获得等量额外【杀】次数（界版另无距离限制）
    if (hasSkillById(general, 'litong_tuifeng') && (general.generalPile?.length ?? 0) > 0) {
        const count = general.generalPile!.length
        enterDiscardPile(state, ...general.generalPile!)
        general.generalPile = []
        const drawn = drawCards(state, count)
        general.hand.push(...drawn)
        general.extraSlashCount = (general.extraSlashCount ?? 0) + count
        const tuifengJie = hasSkillById(general, 'litong_jie_tuifeng')
        if (tuifengJie) general.slashNoRangeTurn = true
        addLog(state, `【${name}】发动【推锋】，移去 ${count} 张“锋”，摸 ${drawn.length} 张牌，本回合【杀】次数上限+${count}${tuifengJie ? '且无距离限制' : ''}`)
    }

    // 洛神（甄姬）：文案是「你可以进行判定」——先询问是否发动，确认后才翻判定牌
    if (hasSkillById(general, 'zhenji_luoshen') && ensureDeck(state)) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'zhenji_luoshen',
                skillName: '洛神',
                description: '进行判定，若结果为黑色则获得此牌并可重复此流程',
            },
        })
        addLog(state, `【${name}】可发动【洛神】`)
    }

    // 志继（姜维觉醒技）：准备阶段无手牌→减1体力上限→获得观星→选择回1血或摸2牌
    if (hasSkillById(general, 'jiangwei_zhiji') && !general.awakened && general.hand.length === 0) {
        general.awakened = true
        general.maxHp = Math.max(0, general.maxHp - 1)
        if (general.hp > general.maxHp) general.hp = general.maxHp
        general.acquiredSkills.push(general.generalId === 'jiangwei_jie'
            ? 'zhugeliang_jie_guanxing'
            : 'zhugeliang_guanxing')
        addLog(state, `【${name}】发动【志继】觉醒！减1体力上限，获得【观星】`)

        // 让玩家选择：回1血 或 摸2牌
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'jiangwei_zhiji_choice',
                skillName: '志继',
                description: '选择回复1点体力 或 摸2张牌',
            },
        })
    }

    // 魂姿（孙策觉醒技）：标版体力1→减1上限；界版体力1→加1上限、获得界英姿+英魂，随即二选一
    const hunziJie = hasSkillById(general, 'sunce_jie_hunzi')
    const sunyiHunzi = hasSkillById(general, 'sunyi_hunzi')
    if ((hasSkillById(general, 'sunce_hunzi') || hunziJie || sunyiHunzi) && !general.awakened
        && general.hp === 1) {
        general.awakened = true
        if (hunziJie) {
            general.maxHp += 1
        } else {
            general.maxHp = Math.max(0, general.maxHp - 1)
            if (general.hp > general.maxHp) general.hp = general.maxHp
        }
        general.acquiredSkills.push(hunziJie || sunyiHunzi ? 'zhouyu_jie_yingzi' : 'zhouyu_yingzi', 'sunjian_yinghun')
        addLog(state, `【${name}】发动【魂姿】觉醒！${hunziJie ? '加1' : '减1'}体力上限，获得【英姿】和【英魂】`)
        // 界版文本是「然后你选择一项」，觉醒当场就问，不再拖到结束阶段
        if (hunziJie) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'sunce_jie_hunzi',
                    skillName: '魂姿',
                    description: '觉醒：选择一项——摸两张牌，或回复1点体力',
                    mandatory: true,
                    options: [
                        { action: 'draw', label: '摸两张牌' },
                        { action: 'recover', label: '回复1点体力' },
                    ],
                },
            })
        }
    }

    // 举义（诸葛诞·觉醒技）：已受伤且体力上限大于存活角色数，摸至体力上限并获得【崩坏】【威重】
    if (hasSkillById(general, 'zhugedan_juyi') && !general.awakened
        && general.hp < general.maxHp
        && general.maxHp > state.generals.filter(g => g.alive).length) {
        general.awakened = true
        const jyNeed = Math.max(0, general.maxHp - general.hand.length)
        const jyDrawn = jyNeed > 0 ? drawCards(state, jyNeed) : []
        general.hand.push(...jyDrawn)
        general.acquiredSkills.push('zhugedan_benghuai', 'zhugedan_weizhong')
        addLog(state, `【${name}】发动【举义】觉醒！摸${jyDrawn.length}张牌，获得【崩坏】和【威重】`)
    }

    // 勤学（界吕蒙·觉醒技）：准备阶段同样可以觉醒
    maybeQinxue(state, general)

    // 英魂（孙坚）：准备阶段→选一名其他角色+选模式（摸X弃1 / 摸1弃X，X=损失体力）
    // 刚到自己的回合：问计（SP刘琦）②的隐身结束
    maybeClearWenjiShadow(state, general)
    maybeJiaohaoPrepare(state, general)
    maybeZhangrenFuniRoundStart(state)
    maybeSimazhaoZhaoxiongPrepare(state, general)
    // 调虎离山只持续到上一回合结束：任何新回合开始时统一清除
    clearDiaohuShadows(state)
    // 避乱（士燮）只持续到本回合结束：新回合开始时统一清除
    clearShixieBili(state)
    clearZhangrenFuniTurn(state)
    maybeClearLixingAsked(state)
    // 识变（吴懿）：每轮开始时选一名其他角色（按轮去重）
    maybeWuyiShibian(state, general)
    // 界孙坚的文本没有「若你已受伤」：满血时 X=0 也能发动（摸0弃1 / 摸1弃0）
    if (hasSkillById(general, 'sunjian_yinghun')
        && (general.generalId === 'sunjian_jie' || general.hp < general.maxHp)) {
        const others = state.generals.filter(g => g.alive && g !== general)
        if (others.length > 0) {
            const sunjian_yinghun_lostHp = resolveSkillX(
                state, general, 'sunjian_yinghun', 'x', general.maxHp - general.hp)
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_YINGHUN_CHOOSE,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    sunjian_yinghun_lostHp,
                },
            })
        }
    }

    // 裂胆（夏侯杰）：自己准备阶段检查“裂”标记死亡；其他角色的准备阶段摸牌并成长/获得标记
    maybeXiahoujieLiedanOwnPrep(state, general)
    if (!general.alive) return
    maybeXiahoujieLiedanOtherPrep(state, general)

    // 刚谏（田丰）：其他角色的准备阶段，可令其视为对田丰使用一张【杀】
    maybeTianfengGangjian(state, general)

    // ── 观星（诸葛亮）：准备阶段，观看牌堆顶X张（X=存活角色数，最多5），分配至牌堆顶/底
    if (hasSkillById(general, 'zhugeliang_guanxing') || general.acquiredSkills.includes('zhugeliang_guanxing')) {
        const alive = state.generals.filter(g => g.alive).length
        // 界诸葛亮/界姜维：观看5张（存活角色小于4时改为3张），其余为存活数
        const base = general.generalId === 'zhugeliang_jie' || general.generalId === 'jiangwei_jie'
            ? (alive < 4 ? 3 : 5)
            : Math.min(alive, 5)
        const countBase = resolveSkillX(state, general, 'zhugeliang_guanxing', 'x', base)
        const count = Math.min(countBase, state.deck.length)
        if (count > 0) {
            // 先询问是否发动，确认后才把牌从牌堆移出；放弃时原样放回牌堆顶
            const cards = state.deck.splice(0, count)
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'zhugeliang_guanxing',
                    skillName: '观星',
                    description: `观看牌堆顶${count}张牌，并将任意张置于牌堆顶或牌堆底`,
                    guanxingCards: cards,
                },
            })
            addLog(state, `【${name}】可发动【观星】`)
        }
    }

    // 替身（界张飞）：限定技，准备阶段可将体力回复至体力上限，摸以此法回复的体力值数张牌
    if (hasSkillById(general, 'zhangfei_tishen') && general.alive
        && general.hp < general.maxHp
        && !general.usedLimitedSkills.includes('zhangfei_tishen')) {
        const tsRecover = general.maxHp - general.hp
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'zhangfei_tishen',
                skillName: '替身',
                description: `将体力回复至${general.maxHp}点，并摸${tsRecover}张牌`,
                zhangfei_tishen_recoverCount: tsRecover,
            },
        })
        addLog(state, `【${name}】可发动【替身】`)
    }

    // 陷嗣①（刘封）：准备阶段，将至多两名角色的各一张牌置于你的武将牌上，称为“逆”
    if (hasSkillById(general, 'liufeng_xiansi')
        && state.generals.some(g => g.alive && g !== general
            && (g.hand.length > 0 || Object.values(g.equip).some(Boolean)))) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'liufeng_xiansi',
                skillName: '陷嗣',
                description: '将至多两名角色的各一张牌置于你的武将牌上，称为“逆”',
            },
        })
        addLog(state, `【${name}】可发动【陷嗣】`)
    }

    // 密图（SP伏皇后）：准备阶段，令至多三名角色各摸一张牌并展示，然后可与指定的一名角色拼点
    if (hasSkillById(general, 'fuhuanghou_sp_mitu')
        && state.generals.filter(g => g.alive).length >= 2) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'fuhuanghou_sp_mitu',
                skillName: '密图',
                description: '选择至多三名角色：各摸一张牌并展示，然后其可与一名角色拼点',
                candidateIndices: state.generals.map((g, idx) => ({ g, idx }))
                    .filter(({ g }) => g.alive).map(({ idx }) => idx),
                multi: true,
                maxPicks: 3,
            },
        })
        addLog(state, `【${name}】可发动【密图】`)
    }

    // 帝力（神孙权）：技能数大于体力上限时觉醒
    if (maybeSunquanShenDianli(state, general)) return

    // 驭衡（神孙权）：回合开始时，可弃置任意张花色不同的牌，随机获得等量技能直到回合结束
    if (hasSkillById(general, 'sunquan_shen_yuheng') && general.hand.length > 0) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_PICK_CARD,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'sunquan_shen_yuheng', skillName: '驭衡',
                description: '弃置任意张花色不同的牌，随机获得等量技能（回合结束时失去并摸等量牌）',
                count: general.hand.length,
                mode: 'discard',
                candidateCardIds: general.hand.map(c => c.id),
            },
        })
        addLog(state, `【${name}】可发动【驭衡】`)
    }

    // 蜜饴（曹轶）：准备阶段
    maybeCaoyiMiyiStart(state, general)
    // ☆辅汉（李严）：限定技，准备阶段从五张蜀势力武将牌中选两张各获得一个技能
    maybeLiyanFuhanStart(state, general)
    // 翊正（曹嵩）：直到曹嵩下回合开始，到期清除
    maybeCaosongYizhengOwnerTurnStart(state, general)
    // 枕戈（万年公主）：准备阶段令一名角色攻击范围 +1，满足条件可令其视为使用【杀】
    maybeWannianZhengePrep(state, general)
    // 熊扰（牛辅）：限定技，准备阶段封印其他角色本回合非锁定/非限定技能并回上限摸牌
    maybeNiufuXiongRaoPrep(state, general)
    // ── 如果准备阶段有待处理的技能（洛神/观星/英魂等），等待完成后再继续
    // 完成后由各响应 handler 中的 continueFromPrepPhase() 推进到判定阶段
    if (state.pendingResponseQueue.length > 0) {
        // 前面的准备阶段询问把流程挡在【共谋】之前时，别把【跋扈】一起吞掉
        resolveDeferredBahu(state, general)
        return
    }

    // 共谋（势桓阶）：准备阶段与一名其他角色交换手牌并互相授予临时技能
    triggerHuanjieShiGongmou(state, general)
    // 丰积（陈登）：回合开始时手牌数不少于上回合结束即摸两张
    maybeChendengFengjiStart(state, general)
    // 清政（桓阶）：X 增大时三选一
    maybeHuanjieQingzheng(state, general)
    // 猝袭（神张辽）：其他角色的回合开始时
    triggerZhangliaoShenCuxi(state, general)
    // 识预（王元姬）：其他角色的回合开始时猜测其本回合使用的牌的类别
    maybeWangyuanjiShiyuTurnStart(state, general)
    // 率俭（王元姬）：自己的回合开始时，压缩牌数全场最多的角色
    maybeWangyuanjiShuaijian(state, general, 'start')
    // 镇军（界于禁）：准备阶段弃置一名角色 X 张牌
    maybeZhenjunPrepare(state, general)
    // 备诛（孙峻）：回合开始时，交换两个相邻的选项并重置数字
    maybeBeizhuSwap(state, general)
    // 宗室（刘表）：回合开始时，可防止本回合造成的伤害、把判定/弃牌阶段改为重铸一张牌
    if (maybeZongshiTurnStart(state, general)) return
    // 理贤（谋黄月英）：已添加三种牌名时，准备阶段可发动
    maybeHuangyueyingMouLixianPrep(state, general)
    if (state.pendingResponseQueue.length > 0) {
        return
    }

    // ── 箜声（界周妃）：准备阶段可将当前回合角色的任意张牌扣置于其武将牌上
    if (hasSkillById(general, 'zhoufei_kongsheng')
        && (general.hand.length > 0 || Object.values(general.equip).some(Boolean))) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'zhoufei_kongsheng',
                skillName: '箜声',
                description: '将当前回合角色的任意张牌扣置于其武将牌上，本回合结束阶段你可以使用其中一张，然后其获得其余的牌',
                zhoufei_kongsheng_holderIndex: state.activeGeneralIndex,
                zhoufei_kongsheng_resume: 'prep',
            },
        })
        return
    }

    // ── 神速（夏侯渊）：回合开始选择跳阶段视为杀
    if (hasSkillById(general, 'xiahouyuan_shensu') && !general.skillsUsedThisTurn.includes('xiahouyuan_shensu')) {
        if (general.generalId === 'xiahouyuan_jie') {
            const hasShensuEquip = Object.values(general.equip).some(Boolean)
                || general.hand.some(c => c.category === CardCategory.EQUIPMENT)
            const shensuOptions = [
                { action: 'one', label: '①跳过判定和摸牌阶段' },
                { action: 'two', label: '②跳过出牌阶段并弃置一张装备牌' },
                { action: 'three', label: '③翻面' },
                { action: 'one_two', label: '①②' },
                { action: 'one_three', label: '①③' },
                { action: 'two_three', label: '②③' },
                { action: 'all', label: '①②③' },
                { action: 'decline', label: '不发动' },
            ].filter(o => hasShensuEquip || !o.action.includes('two'))
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'xiahouyuan_shensu_jie',
                    skillName: '神速',
                    description: '选择至多三项，每项视为使用一张无距离限制的【杀】',
                    options: shensuOptions,
                },
            })
            return
        }
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'xiahouyuan_shensu_1',
                skillName: '神速一',
                description: '跳过判定和摸牌阶段，视为对一名角色使用一张杀',
            },
        })
        return // 等待响应，后续由 handler 继续推进回合
    }

    // 飞扬（斗地主地主技）：判定阶段开始时，若判定区有牌，可弃2张手牌再弃置判定区一张牌
    if (maybeFeiyang(state, general)) return

    // 勇略（韩浩史涣）：其他角色的判定阶段开始时，若其在攻击范围内，可弃其判定牌并视为使用【杀】
    if (triggerYonglueQueue(state, general)) return

    // 星卜（谯周）：准备阶段弃置一张手牌
    if (triggerXingbuPrepDiscard(state, general)) return
    // 知命（谯周）：准备阶段摸一张，然后可置顶一张
    if (triggerZhiming(state, general, 'prep')) return
    // 四论（周不疑）：准备阶段
    if (maybeSilunPrep(state, general)) return
    // 贤膺（秦朗）：准备阶段
    if (maybeXianyingPrep(state, general)) return

    // 怀兵（SP刘封）：准备阶段获得两名角色各一张手牌，再按红色牌数改写体力较少者的下个回合
    // 放在准备阶段链的末尾：发动后由 prepSkill 标记接回 continueFromPrepPhase
    if (maybeHuaibingPrep(state, general)) return

    // 并驱（SP诸葛亮）：准备阶段与一名其他角色各声明一种普通锦囊牌
    if (maybeBingquPrep(state, general)) return

    // 诛宦（何进）：准备阶段展示并弃置所有【杀】，令一名其他角色二选一
    maybeZhuhuanPrepPhase(state, general)
    // 残肆（笮融）：准备阶段回复体力并令一名其他角色依次承受杀/决斗/火攻
    maybeCansiPrep(state, general)

    // 役魂（界左慈）：准备阶段获得一张指定花色的牌（可能连带触发“新生”）
    if (hasSkillById(general, 'zuoci_jie_yihun') && general.yihunSuit) {
        gainYihunCard(state, general, '准备阶段')
    }

    // 独断（谋鲁肃）：回合开始摸一张牌，重排本回合的四个阶段
    if (maybeDuduanTurnStart(state)) return

    // 指逆（王必）：准备阶段选一名其他角色，展示/重铸/弃置其三张牌
    if (maybeWangbiZhini(state, general)) return

    // 凶算（李傕郭汜）：准备阶段摸三张 → 选一名角色造成 1 点伤害并重置其一个限定技
    if (maybeLijueXiongsuan(state, general)) return

    // 将驰（曹彰）：准备阶段令自己与一名其他角色本回合使用基本牌后翻面，含自己则摸三张
    if (maybeCaozhangJiangchi(state, general)) return

    // 焰靖（皇甫嵩）：准备阶段指定一名其他角色造成 1 点火焰伤害，再跳过双方各 X 个阶段
    if (maybeYanjingPrep(state, general)) return

    // 乘流（闪王濬）：准备阶段对装备区牌数少于你的角色造成1点伤害或视为使用火【杀】
    if (maybeChengliuTurnStartAsk(state, general)) return

    // 伏枥（廖化）：准备阶段交换手牌中的【闪】
    if (maybeLiaohuaFuxiPrep(state, general)) return

    // 当先（廖化）：回合开始选择并执行两个阶段
    if (maybeLiaohuaDangxian(state, general)) return

    // 飞扬（欢乐成双 4 号位限定技）：准备阶段，若判定区有牌，可弃2张手牌再弃置判定区一张牌
    if (maybeHuanleFeiyang(state, general)) return

    // 秘会（SP貂蝉）：六阶段计划接管后续阶段，否则照常进入判定阶段
    planResumeOrJudge(state)
}

export function triggerFrontFlipSkills(state: GameState, general: GeneralInstance): void {
    const nm = getGeneralName(general)
    for (const g of state.generals) {
        if (!g.alive || g === general) continue
        if (hasSkillById(g, 'chenqun_faen')) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(g),
                context: {
                    skillId: 'chenqun_faen', skillName: '法恩',
                    description: `令【${nm}】摸一张牌`,
                    chenqun_faen_targetIndex: state.generals.indexOf(general),
                },
            })
        }
    }
    if (hasSkillById(general, 'caoren_mou_jiewei')) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'caoren_mou_jiewei_front', skillName: '解围',
                description: `摸${general.armorPoints ?? 0}张牌（等同护甲值），可以弃置一张牌，然后移动场上的一张牌`,
            },
        })
    }
}




/** 长袖可固定的观星 X（界诸葛亮/界姜维走各自基础值；其余为存活数且最多 5）。 */
registerSkillXVariable({
    skillId: 'zhugeliang_guanxing',
    key: 'x',
    evaluate: (state, general) => {
        const alive = state.generals.filter((g) => g.alive).length
        return general.generalId === 'zhugeliang_jie' || general.generalId === 'jiangwei_jie'
            ? (alive < 4 ? 3 : 5)
            : Math.min(alive, 5)
    },
})
