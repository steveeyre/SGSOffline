/**
 * 判定阶段之后的阶段衔接：摸牌（含突袭/英姿的可选张数）、出牌阶段入口、
 * 出牌阶段被跳过时的弃牌衔接。
 *
 * 方向：本模块 → turn-action-phase / turn-discard-phase /
 * turn-judge-phase，回合收尾与 4 个结算原语由 initTurnPhaseFlow 注入。
 */
import { runPhaseEndHooks } from './game-actions/phase-end-hooks'
import {
    Card,
    EQUIP_SLOT_ORDER,
    GameState,
    GeneralInstance,
    ResponseType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getHandLimit } from './game-state'
import { drawCards } from './deck'
import { noteDeckDraws } from './combat-stats'
import { applyDrawPhaseHooks } from './rule-hooks'
import { generalHasSkill as hasSkillById } from './skill-state'
import { getGeneralName } from './generals'
import { beginActionPhase } from './turn-action-phase'
import { enterDiscardPhase, maybeQiaobian, maybeSkipDiscardPhase, resolveNishouSwaps } from './turn-discard-phase'
import { maybeGuixiang } from './turn-judge-phase'
import { maybeZhurongMouYalian } from './game-actions/wangyun-zu-skills'
import { maybeKuizhuPhaseEnd } from './game-actions/sunliang-jie-skills'
import { canZhenglun } from './game-actions/luji-skills'
import { askZhangliaoJieTuxi } from './game-actions/classic-extra-skills'
import { askDongzhuoHengzheng } from './game-actions/dongzhuo-jie-skills'
import { maybeZhenji } from './game-actions/lusu-sp-skills'
import { maybeWangjunTalang } from './game-actions/zhangni-skills'
import { maybeLiujinQixinOnDraw } from './game-actions/liujinliupei-skills'
import { resolveChengfanDrawPhase } from './game-actions/sunquan-zhi-skills'
import { cangxinDrawCount } from './game-actions/buzhi-skills'
import { resolveSkillX } from './game-actions/skill-x'
import { maybeShuomengPhaseEnd } from './shuomeng'
import { maybePianchongPhaseEnd } from './pianchong'
import { maybeSunlubanSpDangfaPhaseEnd } from './game-actions/sunluban-sp-skills'
import { duduanAtBoundary, duduanContinue } from './turn-duduan'
import { kingdomCount } from './game-actions/base'
import { yuxiDrawBonus } from './game-actions/treasures'
import { maybeTansheng } from './game-actions/yujin-sp-skills'
import { notifyLordJucaiOnSkip } from './game-actions/lord-skills'
import { maybeWangrongDrawPhase } from './game-actions/wangrong-skills'
import { noteQianlongGain } from './game-actions/caomao-sp-skills'
import { pangyuGanyiActive, resolvePangyuGanyiNeighborDraws } from './game-actions/pangyu-xiahoushang-skills'
import { maybePangjiBiguoDrawEnd } from './game-actions/mou-new-batch-skills'

export interface TurnPhaseFlowDeps {
    finishTurn: typeof import('./turn-finish').finishTurn
    maybeHongyuan: typeof import('./game-actions/skill-hooks').maybeHongyuan
    maybeShanduanPhase: typeof import('./game-actions/skill-hooks').maybeShanduanPhase
    maybeZhuri: typeof import('./game-actions/skill-core').maybeZhuri
    triggerShuliangDraw: typeof import('./game-actions/skill-hooks').triggerShuliangDraw
}

let finishTurn: TurnPhaseFlowDeps['finishTurn']
let maybeHongyuan: TurnPhaseFlowDeps['maybeHongyuan']
let maybeShanduanPhase: TurnPhaseFlowDeps['maybeShanduanPhase']
let maybeZhuri: TurnPhaseFlowDeps['maybeZhuri']
let triggerShuliangDraw: TurnPhaseFlowDeps['triggerShuliangDraw']

export function initTurnPhaseFlow(deps: TurnPhaseFlowDeps): void {
    finishTurn = deps.finishTurn
    maybeHongyuan = deps.maybeHongyuan
    maybeShanduanPhase = deps.maybeShanduanPhase
    maybeZhuri = deps.maybeZhuri
    triggerShuliangDraw = deps.triggerShuliangDraw
}

export function finishJudgePhaseAndContinue(
    state: GameState,
    general: GeneralInstance,
    skipAction: boolean,
    skipDraw: boolean,
): void {
    // 说盟（孙乾）/ 偏宠（闪郭照）：判定阶段结束的检查点（跳过 / 摸牌标记要塞回续接里）
    if (state.pendingResponseQueue.length === 0
        && (maybePianchongPhaseEnd(state, 'judge', { skipAction, skipDraw })
            || maybeShuomengPhaseEnd(state, 'judge', { skipAction, skipDraw }))) return
    runPhaseEndHooks(state)
    // 溃诛（界孙亮）：判定阶段结束时
    if (state.pendingResponseQueue.length === 0 && maybeKuizhuPhaseEnd(state, general)) return
    const name = getGeneralName(general)
    // 牙镰（谋祝融）：判定阶段结束时结算
    maybeZhurongMouYalian(state, general, 'judge')
    // 截輜（界徐晃）：本回合的摸牌阶段被跳过
    if (skipDraw) notifyDrawPhaseSkipped(state, general)

    // 泥首（屈晃）：本阶段结束，执行待结算的手牌交换
    resolveNishouSwaps(state)
    // 逐日（谋姜维）：判定阶段结束时手牌数变化则拼点
    maybeZhuri(state, general)

    // 党伐（SP孙鲁班）：判定阶段结束时
    if (state.pendingResponseQueue.length === 0
        && maybeSunlubanSpDangfaPhaseEnd(state, 'judge', { skipAction, skipDraw })) return

    finishJudgePhaseAfterDangfa(state, general, skipAction, skipDraw)
}

/** 判定阶段处理完党伐询问后的收尾：独断计划判定 → 摸牌阶段 */
export function finishJudgePhaseAfterDangfa(
    state: GameState,
    general: GeneralInstance,
    skipAction: boolean,
    skipDraw: boolean,
): void {
    // 独断（谋鲁肃）：判定阶段结束，按本回合的阶段计划决定下一步走哪个阶段
    const duduanPlan = general.duduanPlan
    if (duduanPlan) {
        // 判定给出的跳过（乐不思蜀 / 兵粮寸断）落到对应阶段时才生效
        duduanPlan.skipAction = duduanPlan.skipAction || skipAction
        duduanPlan.skipDraw = duduanPlan.skipDraw || skipDraw
        if (duduanAtBoundary(state, general, 'draw')) return
    }

    runDrawPhase(state, general, skipAction, skipDraw)
}

/** 输粮①：询问由 game-actions 注入；队列变长即表示需要停下等待响应 */
function maybeShuliangDraw(state: GameState, general: GeneralInstance, skipAction: boolean): boolean {
    const before = state.pendingResponseQueue.length
    triggerShuliangDraw(state, general, skipAction)
    return state.pendingResponseQueue.length > before
}

/** 摸牌阶段：摸牌与摸牌阶段结束时的技能询问，随后进入出牌阶段（或被跳过时直接进弃牌） */
export function runDrawPhase(
    state: GameState,
    general: GeneralInstance,
    skipAction: boolean,
    skipDraw: boolean,
): void {
    const name = getGeneralName(general)
    // ── 摸牌阶段
    // 承帆（志孙权）：锁定技，摸牌阶段改为从牌堆/弃牌堆获得指定点数的牌。
    // 它替换的是“摸牌”本身，因此跳过突袭/好施等摸牌阶段询问，但“摸牌阶段结束时”的技能仍会触发。
    if (!skipDraw && hasSkillById(general, 'sunquan_zhi_chengfan')) {
        state.turnPhase = TurnPhase.DRAW
        resolveChengfanDrawPhase(state, general)
        skipDraw = true
    }
    if (!skipDraw && general.shuliangReplaced) {
        // 输粮①（李丰）：本次摸牌阶段改为获得“粮”，不再摸牌，直接走摸牌阶段结束时的技能
        general.shuliangReplaced = false
        state.turnPhase = TurnPhase.DRAW
        addLog(state, `【${getGeneralName(general)}】的摸牌阶段改为获得“粮”，不再摸牌`)
        if (runDrawPhaseEndSkills(state, general, skipAction)) return
        finishDrawPhaseTail(state, general, skipAction)
        return
    }
    if (!skipDraw) {
        state.turnPhase = TurnPhase.DRAW
        // 吉卜 / 吉占（王荣）：摸牌阶段改为吉卜（21点）或吉占（猜大小），或正常摸牌
        if (maybeWangrongDrawPhase(state, general, skipAction)) return
        // 礼赂（曹嵩）：摸牌阶段改为将手牌摸至体力上限（至多五张），然后交给一名其他角色至少一张手牌
        if (hasSkillById(general, 'caosong_lilu')) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'caosong_lilu',
                    skillName: '礼赂',
                    description: `改为将手牌摸至${Math.min(5, general.maxHp)}张，然后交给一名其他角色至少一张手牌？`,
                    options: [
                        { action: 'confirm', label: '发动礼赂' },
                        { action: 'decline', label: '不发动' },
                    ],
                    caosong_lilu_owner: state.generals.indexOf(general),
                    caosong_lilu_skipAction: skipAction,
                },
            })
            addLog(state, `【${name}】可发动【礼赂】`)
            return
        }
        // 输粮①（��丰）：其他角色的摸牌阶段开始时，可令其改为获得“粮”
        if (maybeShuliangDraw(state, general, skipAction)) return
        // 善断（周处）：摸牌阶段开始时分配摸牌数
        if (maybeShanduanPhase(state, general, 'draw', skipAction)) return
        // 踏浪（王濬）：摸牌阶段改为与手牌多 1 张的角色交换手牌
        if (maybeWangjunTalang(state, general, skipAction)) return
        // 贵相（族吴苋）：第 X 个阶段改为出牌阶段
        if (maybeGuixiang(state, general, 'draw')) return

        // 宽释（阚泽）/ 猝袭（神张辽）：两者共用「跳过下个摸牌阶段」的标记，日志按 reason 归因
        if (general.skipDrawNextTurn) {
            general.skipDrawNextTurn = false
            const skipReason = general.skipDrawReason ?? '宽释'
            general.skipDrawReason = undefined
            addLog(state, `【${name}】因【${skipReason}】跳过摸牌阶段`)
            notifyDrawPhaseSkipped(state, general)
            // 同整论：跳过摸牌阶段时先把 turnPhase 推出去，避免「怀橘」的 +1 摸牌按旧 DRAW 补发
            state.turnPhase = TurnPhase.ACTION
            beginActionPhase(state, general)
            return
        }

        // 巧变（张郃）：摸牌阶段入口询问是否弃一张手牌跳过摸牌阶段
        if (maybeQiaobian(state, general, 'draw', { zhanghe_qiaobian_draw_skipAction: skipAction })) return

        // 赈济（SP鲁肃）：跳过摸牌阶段并视为使用【五谷丰登】
        if (maybeZhenji(state, general, skipAction)) return

        // 横征（界董卓）：没有手牌或体力值为 1 时，可放弃摸牌，改为获得每名其他角色区域内的一张牌
        if (askDongzhuoHengzheng(state, general, skipAction)) return

        // 奋励（朱桓）：手牌数为全场最多，可跳过摸牌阶段
        if (hasSkillById(general, 'zhuhuan_fenli')
            && !general.skillsUsedThisTurn.includes('zhuhuan_fenli_draw')
            && isHandMaxOverall(state, general)) {
            general.skillsUsedThisTurn.push('zhuhuan_fenli_draw')
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'zhuhuan_fenli_draw',
                    skillName: '奋励',
                    description: '你的手牌数为全场最多：跳过摸牌阶段？',
                    zhuhuan_fenli_skipAction: skipAction,
                },
            })
            addLog(state, `【${name}】可发动【奋励】跳过摸牌阶段`)
            return
        }

        // 整论（陆绩）：『橘』数小于体力上限时可跳过摸牌阶段，获得 1 个『橘』，再把牌摸至 X（X=橘数）
        if (hasSkillById(general, 'luji_zhenglun') && canZhenglun(general)) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'luji_zhenglun',
                    skillName: '整论',
                    description: `跳过摸牌阶段，获得1个“橘”，然后摸至${(general.orangeMarks ?? 0) + 1}张牌？`,
                },
            })
            return
        }

        // 好施（鲁肃 / 界鲁肃）：多摸两张，若手牌大于5则将一半交给手牌最少的其他角色
        const haoshiId = hasSkillById(general, 'lusu_jie_haoshi') ? 'lusu_jie_haoshi'
            : hasSkillById(general, 'lusu_haoshi') ? 'lusu_haoshi' : undefined
        if (haoshiId) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: haoshiId,
                    skillName: '好施',
                    description: '多摸两张牌；若手牌大于5，将一半（向下取整）交给手牌最少的一名其他角色',
                    skipAction,
                },
            })
            return
        }

        // 弘援（诸葛瑾）：摸牌阶段少摸一张，令至多两名其他角色各摸一张
        if (hasSkillById(general, 'zhugejin_hongyuan')) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'zhugejin_hongyuan',
                    skillName: '弘援',
                    description: '少摸一张牌，令至多两名其他角色各摸一张牌',
                    skipAction,
                },
            })
            addLog(state, `【${name}】可发动【弘援】`)
            return
        }

        // 裸衣（界许褚）：亮出牌堆顶 X 张（X 为空白装备栏数），获得其中的基本牌/武器牌/【决斗】并放弃摸牌
        const luoyiX = EQUIP_SLOT_ORDER.filter((slot) => !general.equip[slot]).length
        if (hasSkillById(general, 'xuchu_jie_luoyi') && state.deck.length > 0 && luoyiX > 0) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'xuchu_jie_luoyi',
                    skillName: '裸衣',
                    description: `亮出牌堆顶${luoyiX}张牌（X=你的空白装备栏数），获得其中的基本牌/武器牌/【决斗】并放弃摸牌，本回合【杀】和【决斗】伤害+1`,
                },
            })
            return
        }

        // 袭爵（张虎乐綝）：移去1个“爵”，发动一次【突袭】
        if (hasSkillById(general, 'zhanghuyuechen_xijue') && (general.jueMarks ?? 0) > 0
            && state.generals.some(g => g.alive && g !== general && g.hand.length > 0)) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'zhangliao_tuxi',
                    skillName: '袭爵·突袭',
                    description: `移去1个“爵”（共${general.jueMarks}个），代替摸牌，获取至多2名其他角色的各一张手牌`,
                    skipAction,
                    xijueCost: true,
                    targetSelectOnActivate: true,
                    maxTargets: 2,
                },
            })
            return
        }

        // 界张辽【突袭】是「摸牌阶段结束时弃牌换抢牌」，走下面单独的询问，不再走这里的少摸牌流程
        if (!hasSkillById(general, 'zhangliao_jie_tuxi')
            && (hasSkillById(general, 'zhangliao_tuxi')
                || hasSkillById(general, 'zhanghuyuechen_tuxi'))) {
            const tuxiOthers = state.generals.filter(
                g => g.alive && g !== general && g.hand.length > 0
            )
            const zhangliao_tuxi_cap = general.generalId === 'zhangliao' ? 2 : (hasYingziSkill(general) ? 3 : 2)
            if (tuxiOthers.length > 0) {
                state.pendingResponseQueue.push({
                    type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                    targetGeneralIndex: state.generals.indexOf(general),
                    context: {
                        skillId: 'zhangliao_tuxi',
                        skillName: '突袭',
                        description: general.generalId === 'zhangliao'
                            ? `放弃摸牌，获得至多${Math.min(2, tuxiOthers.length)}名角色的各一张手牌`
                            : `少摸若干张牌（至少一张，至多${Math.min(zhangliao_tuxi_cap, tuxiOthers.length)}张），然后获得等量名其他角色的各一张手牌`,
                        skipAction,
                        zhangliao_tuxi_cap,
                        targetSelectOnActivate: true,
                        maxTargets: Math.min(zhangliao_tuxi_cap, tuxiOthers.length),
                    },
                })
                return
            } else {
                const drawn = drawForTurn(state, general, 2)
                general.hand.push(...drawn)
                addLog(state, `【${name}】摸了 ${drawn.length} 张牌`)
                noteQianlongGain(state, general, drawn)
            }
        } else if (hasSkillById(general, 'lidian_xunxun') && state.deck.length > 0) {
            state.pendingResponseQueue.push({
                type: ResponseType.SKILL_ACTIVATE_CONFIRM,
                targetGeneralIndex: state.generals.indexOf(general),
                context: {
                    skillId: 'lidian_xunxun',
                    skillName: '恂恂',
                    description: '观看牌堆顶四张牌，将其中两张任意顺序置于牌堆顶，其余置于牌堆底',
                    skipAction,
                },
            })
            return
        } else {
            let drawCount = 2
            if (hasYingziSkill(general)) {
                drawCount = 3
            }
            // 神威①（吕玲绮）：摸牌阶段多摸两张
            if (hasSkillById(general, 'lvlingqi_shenwei')) drawCount += 2
            // 军屯（SP邓艾）：额定摸牌数被技能调整后取代基础值
            if (general.juntunDrawCount !== undefined) drawCount = general.juntunDrawCount
            // 善断（周处）：本阶段分配的摸牌数取代基础值
            if (general.shanduanDraw !== undefined) drawCount = general.shanduanDraw
            // 劫营（神甘宁）：持有“营”时摸牌阶段多摸一张
            if (general.yingMark) drawCount += 1
            // 诈降（界黄盖）：摸牌阶段多摸 X 张（X 为已损失体力值）
            if (hasSkillById(general, 'huanggai_zhaxiang')) {
                drawCount += Math.max(0, (general.maxHp ?? general.hp) - general.hp)
            }
            // 督粮（李严）：其下个回合摸牌阶段多摸两张牌
            if ((general.duliangDrawBonusCount ?? 0) > 0) {
                drawCount += general.duliangDrawBonusCount!
                general.duliangDrawBonusCount = 0
            }

            const drawn = drawForTurn(state, general, drawCount)
            general.hand.push(...drawn)
            addLog(state, `【${name}】摸了 ${drawn.length} 张牌${drawCount > 2 && !pangyuGanyiActive(state) ? '（英姿+1）' : ''}`)
            noteQianlongGain(state, general, drawn)
            maybeHongyuan(state, general, drawn.length)
        }
    }

    if (runDrawPhaseEndSkills(state, general, skipAction)) return

    // ── 出牌阶段 / 直接弃牌
    finishDrawPhaseTail(state, general, skipAction)
}

/**
 * 摸牌阶段结束时的技能询问（突袭 / 眩惑 / 弼政 / 将驰 / 双雄）。
 * 返回 true 表示已排队、需要停下等待响应。
 * 抽成独立函数：输粮把摸牌替换成“获得粮”后，不再摸牌但这一段仍要照常询问。
 */
export function runDrawPhaseEndSkills(
    state: GameState,
    general: GeneralInstance,
    skipAction: boolean,
): boolean {
    const name = getGeneralName(general)
    // 突袭（界张辽）：摸牌阶段结束时，弃置至多两张手牌，然后获得等量名其他角色的各一张手牌
    if (hasSkillById(general, 'zhangliao_jie_tuxi')
        && askZhangliaoJieTuxi(state, general, skipAction)) {
        return true
    }

    // 眩惑（界法正）：摸牌阶段结束时，交两张手牌给一名其他角色，并令其对另一名角色使用【杀】/【决斗】或交出所有手牌
    if (hasSkillById(general, 'fazheng_jie_xuanhuo') && general.hand.length >= 2
        && state.generals.filter(g => g.alive && g !== general).length >= 2) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'fazheng_jie_xuanhuo',
                skillName: '眩惑',
                description: '将两张手牌交给一名其他角色，并选择另一名其他角色，令其视为使用【杀】/【决斗】或将所有手牌交给你',
                skipAction,
            },
        })
        addLog(state, `【${name}】可发动【眩惑】`)
        return true
    }

    // 双雄①（界颜良文丑）：摸牌阶段结束时，可弃置一张牌，本回合与其颜色不同的牌可当【决斗】
    if (hasSkillById(general, 'yanliang_shuangxiong') && general.hand.length > 0) {
        state.pendingResponseQueue.push({
            type: ResponseType.SKILL_ACTIVATE_CONFIRM,
            targetGeneralIndex: state.generals.indexOf(general),
            context: {
                skillId: 'yanliang_shuangxiong',
                skillName: '双雄',
                description: '弃置一张牌，本回合与弃置牌颜色不同的手牌可当【决斗】使用',
                skipAction,
            },
        })
        return true
    }

    // 愎果（逄纪）：摸牌阶段结束时，弃置一张牌改为从牌堆获得每个类型各一张
    if (hasSkillById(general, 'pangji_biguo')
        && maybePangjiBiguoDrawEnd(state, general, skipAction)) {
        return true
    }

    return false
}

/**
 * 摸牌阶段结束时的技能都问完之后：进入出牌阶段，或按「跳过出牌」的规则直接进弃牌阶段。
 * 抽成独立函数是因为界张辽【突袭】的结算在 game-actions 里，收尾要与之共用同一份规则。
 */
export function finishDrawPhaseTail(
    state: GameState,
    general: GeneralInstance,
    skipAction: boolean,
): void {
    // 说盟（孙乾）/ 偏宠（闪郭照）：摸牌阶段结束的检查点
    if (state.pendingResponseQueue.length === 0
        && (maybePianchongPhaseEnd(state, 'draw', { skipAction })
            || maybeShuomengPhaseEnd(state, 'draw', { skipAction }))) return
    runPhaseEndHooks(state)
    // 溃诛（界孙亮）：摸牌阶段结束时
    if (state.pendingResponseQueue.length === 0 && maybeKuizhuPhaseEnd(state, general)) return
    // 党伐（SP孙鲁班）：摸牌阶段结束时
    if (state.pendingResponseQueue.length === 0
        && maybeSunlubanSpDangfaPhaseEnd(state, 'draw', { skipAction })) return
    finishDrawPhaseAfterDangfa(state, general, skipAction)
}

/** 摸牌阶段处理完党伐询问后的收尾：进入出牌阶段或按跳过规则进弃牌 */
export function finishDrawPhaseAfterDangfa(
    state: GameState,
    general: GeneralInstance,
    skipAction: boolean,
): void {
    // 独断（谋鲁肃）：摸牌阶段结束，按阶段计划决定下一步
    if (duduanAtBoundary(state, general, 'action')) return
    if (!skipAction) {
        beginActionPhase(state, general)
    } else if (general.duduanPlan) {
        // 出牌阶段已被判定效果（乐不思蜀）跳过，继续按计划走剩下的阶段
        notifyLordJucaiOnSkip(state, general, 'phase')
        duduanContinue(state, general)
    } else {
        // 举才（界曹丕）：跳过出牌阶段
        notifyLordJucaiOnSkip(state, general, 'phase')
        // 贵相（族吴苋）：出牌阶段被跳过也要按位判定弃牌阶段是否被改写
        if (maybeGuixiang(state, general, 'discard')) return
        if (maybeSkipDiscardPhase(state, general)) return
        enterDiscardPhase(state, general)
        if (state.pendingResponseQueue.length === 0 && general.hand.length <= getHandLimit(general, state.generals)) {
            finishTurn(state)
        }
    }
}

export function drawForTurn(state: GameState, general: GeneralInstance, count: number): Card[] {
    // 模式层的摸牌阶段修正（爬塔战法：断粮 / 甲光向日）
    count = applyDrawPhaseHooks(state, general, count)
    // 星卜（谯周）：摸牌阶段多摸两张牌
    if ((general.drawPhaseBonus ?? 0) > 0) {
        count += general.drawPhaseBonus!
        general.drawPhaseBonus = 0
    }
    // 战神①（吕布-竞）：摸牌阶段多摸一张牌
    if (hasSkillById(general, 'lvbu_jing_zhanshen')
        && (general.zhanshenEffects ?? []).includes(1)) {
        count += 1
    }
    // 雅俊①（崔琰）：摸牌阶段多摸一张牌
    if (hasSkillById(general, 'cuiyan_yajun')) {
        count += 1
    }
    // 玉玺（宝物，锁定）：摸牌阶段多摸一张牌（同裳：共享伙伴的玉玺）
    count += yuxiDrawBonus(state, general)
    // 横野①（谋吕蒙）：摸牌阶段额定摸牌数 +X（本局累加，最多+3）
    if (hasSkillById(general, 'lvmeng_mou_hengye')) count += general.lvmengMouHengyeDraw ?? 0
    // ☆庸肆①（李严）：摸牌阶段多摸势力数张牌
    if (hasSkillById(general, 'liyan_yongsi')) {
        count += kingdomCount(state)
    }
    // 英略①（谋鲁肃）：下个摸牌阶段摸牌数+2，结算后清除
    if ((general.yinglueDrawBonus ?? 0) > 0) {
        count += general.yinglueDrawBonus!
        general.yinglueDrawBonus = 0
    }
    // 止啼①（神张辽）：摸牌阶段多摸 X 张牌（X为场上被废除的装备栏数）
    if (hasSkillById(general, 'zhangliao_shen_zhiti')) {
        const abolished = resolveSkillX(state, general, 'zhangliao_shen_zhiti', 'x',
            state.generals.reduce((n, g) => n + (g.alive ? ((g.abolishedSlots ?? []) as unknown[]).length : 0), 0))
        count += abolished
    }
    // 绮胄②（势贺齐）：摸牌阶段额外摸两张牌且标记为“应机”牌
    const heqiQizhouExtra = hasSkillById(general, 'heqi_shi_qizhou') ? 2 : 0
    if (heqiQizhouExtra > 0) count += heqiQizhouExtra
    // 怀兵（SP刘封）：「改为」红色牌数量，所以在所有加值结算完之后覆盖
    if (general.huaibingCount !== undefined) count = Math.max(0, general.huaibingCount)
    // 藏心①（陆郁生）：摸牌阶段改为摸牌堆底三张中的红桃数
    if (hasSkillById(general, 'luyusheng_cangxin')) count = cangxinDrawCount(state, general)
    // 感义（庞淯）：所有角色摸牌阶段改为摸一张牌（覆盖前面的加值/改为），摸后上家与下家各摸一张
    if (pangyuGanyiActive(state)) count = 1
    if (!hasSkillById(general, 'xuyou_cunmu') || state.deck.length === 0) {
        const drawn = drawCards(state, count)
        if (heqiQizhouExtra > 0) {
            for (const c of drawn.slice(Math.max(0, drawn.length - heqiQizhouExtra))) c.yingji = true
            addLog(state, `【${getGeneralName(general)}】【绮胄】额外摸${heqiQizhouExtra}张牌并标记为“应机”牌`)
        }
        noteDeckDraws(state, drawn.slice(0, 2), { base: true })
        // 契心②（刘衿刘佩）：一次性摸两张牌后可使用一张基本牌
        maybeLiujinQixinOnDraw(state, general, drawn.length)
        resolvePangyuGanyiNeighborDraws(state, general)
        return drawn
    }
    const drawn: Card[] = []
    for (let i = 0; i < count && state.deck.length > 0; i++) {
        drawn.push(state.deck.pop()!)
    }
    if (heqiQizhouExtra > 0) {
        for (const c of drawn.slice(Math.max(0, drawn.length - heqiQizhouExtra))) c.yingji = true
        addLog(state, `【${getGeneralName(general)}】【绮胄】额外摸${heqiQizhouExtra}张牌并标记为“应机”牌`)
    }
    noteDeckDraws(state, drawn)
    noteDeckDraws(state, drawn.slice(0, 2), { base: true })
    maybeLiujinQixinOnDraw(state, general, drawn.length)
    resolvePangyuGanyiNeighborDraws(state, general)
    return drawn
}

export function notifyDrawPhaseSkipped(state: GameState, general: GeneralInstance): void {
    // 举才（界曹丕）：跳过摸牌阶段
    notifyLordJucaiOnSkip(state, general, 'phase')
    for (const owner of state.generals) {
        if (!owner.alive || owner === general) continue
        if (!hasSkillById(owner, 'xuhuang_jiezi')) continue
        if (state.deck.length === 0) continue
        const drawn = drawCards(state, 1)
        owner.hand.push(...drawn)
        addLog(state, `【${getGeneralName(owner)}】【截輜】摸 ${drawn.length} 张牌`)
    }
    // 贪生（SP于禁）：一名角色跳过摸牌阶段后，于禁与其各摸一张
    maybeTansheng(state, general)
}

export function hasYingziSkill(general: GeneralInstance): boolean {
    return hasSkillById(general, 'zhouyu_yingzi') || hasSkillById(general, 'zhouyu_jie_yingzi')
}

export function isHandMaxOverall(state: GameState, general: GeneralInstance): boolean {
    return state.generals.every(
        (g) => !g.alive || g === general || g.hand.length <= general.hand.length,
    )
}

