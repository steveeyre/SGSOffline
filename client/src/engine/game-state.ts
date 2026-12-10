import {
    Faction,
    SeatRole,
    GameMode,
    GeneralDefinition,
    GeneralInstance,
    EquipZone,
    GameState,
    GameStateClientView,
    GeneralClientView,
    TurnPhase,
    SkillDefinition,
    CardSuit,
    Card,
    ResponseType,
    PendingResponse,
    FxEvent,
    LogMeta,
    isSpireVariant,
} from 'sgsoffline-shared'
import { getGeneralById, skillMatches } from './generals'
import { generalHasSkill, type SkillHolder } from './skill-state'
import { pendingCtx, type PendingContext } from './pending-context'
import { cardFullName, isSlashName } from './card-utils'
import { recordSkillMeta } from './combat-stats'
import { inferLogMeta } from './log-meta'

/**
 * 从武将定义创建武将实例
 */
export function createGeneralInstance(
    def: GeneralDefinition,
    playerId: string,
    faction: Faction,
    seatRole: SeatRole
): GeneralInstance {
    return {
        generalId: def.id,
        playerId,
        faction,
        seatRole,
        hp: def.startingHp ?? def.maxHp,
        maxHp: def.maxHp,
        hand: [],
        equip: {} as EquipZone,
        judgeZone: [],
        alive: true,
        usedLimitedSkills: [],
        hasActed: false,
        awakened: false,
        skillsUsedThisTurn: [],
        acquiredSkills: [],
        rendeGivenThisTurn: 0,
        rendeHealedThisTurn: false,
        rendeReceivedThisPhase: [],
        chained: false,
        wineDrunk: false,
        generalPile: [],
        abolishedSlots: [],
        flipped: false,
        armorPoints: def.startingArmor ?? 0,
    }
}

/** 技能发动询问时可以一并提交的目标/手牌（供界面提前收集输入） */
export interface ActivationInputsSpec {
    targetSelectOnActivate?: boolean
    minTargets?: number
    maxTargets?: number
    targetCandidates?: number[]
    cardSelectOnActivate?: boolean
    minCards?: number
    maxCards?: number
    candidateCardIds?: string[]
}

const hasCardsInArea = (g: GeneralInstance): boolean =>
    g.hand.length > 0 || Object.values(g.equip).some(Boolean)

/** 带砺（罗宪）/ 火攻等公开亮出的牌：始终对所有角色可见 */
function visibleHand(g: GeneralInstance, fullyVisible: boolean): Card[] | undefined {
    if (fullyVisible) return g.hand
    const revealed = g.revealedCardIds?.length ? g.revealedCardIds : g.dailiCardIds
    if ((revealed?.length ?? 0) === 0) return undefined
    return g.hand.filter(c => revealed!.includes(c.id))
}

/**
 * 技能在“是否发动”询问上可提前声明的输入。
 * 声明后界面会让玩家先点角色/手牌，点“发动”时一次性提交，引擎直接结算，不再二次询问。
 * 返回 null 表示该技能仍走“确认→再询问”的两段式。
 */
function activationInputsFor(state: GameState, pending: PendingResponse): ActivationInputsSpec | null {
    if (pending.type !== ResponseType.SKILL_ACTIVATE_CONFIRM) return null
    const ctx = pendingCtx(pending)
    if (!ctx?.skillId) return null
    // 选项型询问本身就是“选什么”，不叠加目标/选牌（献图例外：选项只决定交牌张数）
    if ((ctx.options as unknown[] | undefined)?.length && ctx.skillId !== 'zhangsong_xiantu') return null
    const selfIdx = pending.targetGeneralIndex
    const self = state.generals[selfIdx]
    if (!self?.alive) return null
    const others = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx)
    const otherIndices = others.map(({ i }) => i)

    switch (ctx.skillId) {
        case 'liubei_jie_jijiang': {
            // 激将：边锋先点一张能当【杀】用的牌，再点「发动」
            const slashes = self.hand.filter(c => isSlashLikeCard(c)).map(c => c.id)
            if (slashes.length === 0) return null
            return { cardSelectOnActivate: true, minCards: 1, maxCards: 1, candidateCardIds: slashes }
        }
        case 'cuiyan_yajun':
        case 'luxun_mou_yujin': {
            // 雅俊 / 诱进：开拼点前就点好对手与自己的拼点牌，确认后直接进拼点
            const pinOpponents = others.filter(({ g }) => g.hand.length > 0).map(({ i }) => i)
            if (pinOpponents.length === 0 || self.hand.length === 0) return null
            return {
                targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: pinOpponents,
                cardSelectOnActivate: true, minCards: 1, maxCards: 1, candidateCardIds: self.hand.map(c => c.id),
            }
        }
        case 'zhangliao_tuxi': {
            const candidates = others.filter(({ g }) => g.hand.length > 0).map(({ i }) => i)
            if (candidates.length === 0) return null
            return { targetSelectOnActivate: true, minTargets: 1, maxTargets: 2, targetCandidates: candidates }
        }
        case 'sunjian_wulie': {
            if (otherIndices.length === 0) return null
            return {
                targetSelectOnActivate: true, minTargets: 1,
                maxTargets: Math.max(1, self.hp - 1), targetCandidates: otherIndices,
            }
        }
        case 'bulianshi_zhuiyi': {
            if (otherIndices.length === 0) return null
            return { targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: otherIndices }
        }
        case 'zhoufang_youdi': {
            if (otherIndices.length === 0) return null
            return { targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: otherIndices }
        }
        case 'xuezong_jiexun': {
            if (otherIndices.length === 0) return null
            return { targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: otherIndices }
        }
        case 'yangzhong_zu_kudu': {
            if (otherIndices.length === 0 || self.hand.length < 2) return null
            return {
                targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: otherIndices,
                cardSelectOnActivate: true, minCards: 2, maxCards: 2, candidateCardIds: self.hand.map(c => c.id),
            }
        }
        case 'liufeng_xiansi': {
            const candidates = others.filter(({ g }) => hasCardsInArea(g)).map(({ i }) => i)
            if (candidates.length === 0) return null
            return { targetSelectOnActivate: true, minTargets: 1, maxTargets: 2, targetCandidates: candidates }
        }
        case 'lingtong_xuanfeng': {
            const candidates = ((ctx.lingtong_xuanfeng_candidates as number[] | undefined) ?? []).filter(i => state.generals[i]?.alive)
            if (candidates.length === 0) return null
            return { targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: candidates }
        }
        // ── 确认后立刻选一名角色（目标集合由询问上下文直接给出） ──
        case 'kanze_xiashu':
        case 'caorui_huituo': {
            if (otherIndices.length === 0) return null
            return { targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: otherIndices }
        }
        case 'zhangsong_qiangshi': {
            const candidates = others.filter(({ g }) => g.hand.length > 0).map(({ i }) => i)
            if (candidates.length === 0) return null
            return { targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: candidates }
        }
        case 'xiaoqiao_tianxiang': {
            // 界小乔可弃装备区的♥牌，候选无法在“手牌点选”里表达，确认后再发选牌询问
            const hasHeart = (c: Card) => c.suit === CardSuit.HEART
                || (c.suit === CardSuit.SPADE
                    && (getGeneralById(self.generalId)?.skills.some(s => s.id === 'xiaoqiao_hongyan') ?? false))
            const hearts = self.hand.filter(hasHeart).map(c => c.id)
            if (hearts.length === 0 || otherIndices.length === 0) return null
            return {
                targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: otherIndices,
                cardSelectOnActivate: true, minCards: 1, maxCards: 1, candidateCardIds: hearts,
            }
        }
        case 'zhangsong_xiantu': {
            if (self.hand.length === 0) return null
            return {
                cardSelectOnActivate: true, minCards: 1, maxCards: 2,
                candidateCardIds: self.hand.map(c => c.id),
            }
        }
        case 'zhangxiu_congjian':
        case 'sunqian_qianya':
        case 'xunyu_jieming': {
            const raw = (ctx.zhangxiu_congjian_candidates ?? ctx.candidateIndices ?? ctx.xunyu_jieming_candidates) as number[] | undefined
            const candidates = (raw ?? []).filter(i => state.generals[i]?.alive)
            if (candidates.length === 0) return null
            return { targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: candidates }
        }
        case 'zhanghe_qiaobian': {
            if (self.hand.length === 0) return null
            return { cardSelectOnActivate: true, minCards: 1, maxCards: 1, candidateCardIds: self.hand.map(c => c.id) }
        }
        case 'litong_tuifeng':
        case 'litong_jie_tuifeng': {
            if (self.hand.length === 0) return null
            return { cardSelectOnActivate: true, minCards: 1, maxCards: 1, candidateCardIds: self.hand.map(c => c.id) }
        }
        case 'pangtong_sp_guolun_swap': {
            // 过论已展示对方那张牌，这里让玩家挑自己交换出去的那张
            if (self.hand.length === 0) return null
            return {
                cardSelectOnActivate: true, minCards: 1, maxCards: 1,
                candidateCardIds: self.hand.map(c => c.id),
            }
        }
        case 'doudizhu_feiyang': {
            if (self.hand.length < 2) return null
            return { cardSelectOnActivate: true, minCards: 2, maxCards: 2, candidateCardIds: self.hand.map(c => c.id) }
        }
        case 'zhoufei_kongsheng': {
            if (self.hand.length === 0) return null
            return {
                cardSelectOnActivate: true, minCards: 1, maxCards: self.hand.length,
                candidateCardIds: self.hand.map(c => c.id),
            }
        }
        case 'lvboshe_qingjun': {
            if (otherIndices.length === 0) return null
            return { targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: otherIndices }
        }
        case 'wangji_jie_qizhi': {
            const candidates = ((ctx.wangji_qizhi_jieCandidates as number[] | undefined)
                ?? otherIndices).filter(i => state.generals[i]?.alive)
            if (candidates.length === 0) return null
            return { targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: candidates }
        }
        default:
            return null
    }
}

/** 给待响应询问补上技能可提前选择的输入（复制一份，避免污染引擎状态） */
function describePendingResponse(state: GameState, pending?: PendingResponse): PendingResponse | undefined {
    if (!pending) return undefined
    const spec = activationInputsFor(state, pending)
    if (!spec) return pending
    return { ...pending, context: { ...pending.context, ...spec } }
}

/**
 * 将服务端完整 GameState 转换为特定玩家视图（脱敏）
 * - 己方武将可见手牌
 * - 对方武将只显示手牌数量
 */
export function toClientView(
    state: GameState,
    myPlayerId: string
): GameStateClientView {
    const myPlayer = state.players[myPlayerId]
    const myFaction = myPlayer?.faction ?? Faction.WARM

    const generals: GeneralClientView[] = state.generals.map((g) => {
        const isMine = g.playerId === myPlayerId
        return {
            generalId: g.generalId,
            kingdom: g.kingdomOverride ?? getGeneralById(g.generalId)?.kingdom ?? 'qun',
            faction: g.faction,
            seatRole: g.seatRole,
            hp: g.hp,
            maxHp: g.maxHp,
            handCount: g.hand.length,
            // 3v3 同阵营手牌可见，便于对队友精确指定顺手牵羊等；带砺牌、火攻亮出的牌公开
            hand: visibleHand(g, isMine || g.faction === myFaction),
            revealedCards: g.hand.filter(c => (g.revealedCardIds ?? []).includes(c.id)),
            equip: g.equip,
            judgeZone: g.judgeZone,
            alive: g.alive,
            hasActed: g.hasActed,
            awakened: g.awakened,
            zhongyiCards: g.zhongyiCards,
            skillsUsedThisTurn: g.skillsUsedThisTurn,
            usedLimitedSkills: g.usedLimitedSkills,
            qiangyiUsedSeats: g.qiangyiUsedSeats,
            shuzhiLimited: g.shuzhiLimited,
            extraSlashTargets: g.extraSlashTargets,
            chained: g.chained,
            wineDrunk: g.wineDrunk,
            wineBonusAttackNo: g.wineBonusAttackNo,
            generalPile: g.generalPile,
            // 箜声（周妃）：武将牌上的牌尚未结算
            kongshengActive: g.kongshengActive,
            // 屯储（李丰）：武将牌上的“粮”
            liangCards: g.liangCards?.length ?? 0,
            abolishedSlots: g.abolishedSlots,
            orangeMarks: g.orangeMarks,
            jueMarks: g.jueMarks,
            flipped: g.flipped,
            armorPoints: g.armorPoints ?? 0,
            damageDealtThisTurn: g.damageDealtThisTurn ?? 0,
            damageTakenThisTurn: g.damageTakenThisTurn ?? 0,
            lieMarks: g.lieMarks,
            juzhanYang: g.juzhanYang,
            fenyueYang: g.fenyueYang,
            douzhenYang: g.douzhenYang,
            acquiredSkills: g.acquiredSkills,
            tempSkills: g.tempSkills,
            lostSkills: g.lostSkills,
            // 智迟：免疫只在“受伤所在回合”内有效
            zhichiImmune: g.zhichiImmuneTurn !== undefined
                && g.zhichiImmuneTurn === state.activeGeneralIndex,
            // 矫诏（郭皇后）：展示牌/声明牌名/强化等级/每轮限一次的记录
            jiaozhaoCardId: g.jiaozhaoCardId,
            jiaozhaoAs: g.jiaozhaoAs,
            jiaozhaoUpgrade: g.jiaozhaoUpgrade,
            jiaozhaoMod1Round: g.jiaozhaoMod1Round,
            jiaozhaoMod2Round: g.jiaozhaoMod2Round,
            // 醇醪（界程普）：本轮以此法使用【酒】需移去的“醇”数
            chunlaoCost: g.chunlaoWineRound !== undefined
                && g.chunlaoWineRound === state.roundState?.roundNumber
                ? (g.chunlaoWineCount ?? 0) : 0,
            // 珠（李肃）：标记数
            pearlMarks: g.pearlMarks,
            // 雄乱（张绣）：判定区已废除
            abolishedJudgeZone: g.abolishedJudgeZone,
            // 嚣翻（彭羕）：本回合是否失效
            xiaofanDisabledTurn: g.xiaofanDisabledTurn,
            // 排异（界钟会）/ 称象（界曹冲）：阶段状态与加成
            paiyiUsesPhase: g.paiyiUsesPhase,
            paiyiLimitPhase: g.paiyiLimitPhase,
            // 怀异（界公孙渊）：本阶段已发动次数 / 上限
            huaiyiUsesPhase: g.huaiyiUsesPhase,
            huaiyiLimitPhase: g.huaiyiLimitPhase,
            chengxiangBonus: g.chengxiangBonus,
            // 镇胆（闪赵云）/ 宽释（阚泽）：本轮状态与施加者
            basicUsedThisRound: g.basicUsedRound === state.roundState?.roundNumber
                ? g.basicUsedThisRound : undefined,
            zhendanDisabledRound: g.zhendanDisabledRound,
            kuanshiSourceIndex: g.kuanshiSourceIndex,
            // 龙怒（神刘备）：转换技本阶段形态（UI/自对弈据此开放转化入口）
            longnuFirePhase: g.longnuFirePhase,
            longnuThunderPhase: g.longnuThunderPhase,
            // 族陈群 / 族陈泰：技能状态
            dongxuYang: g.dongxuYang,
            fenjianUsed: g.fenjianUsed,
            fenjianRangePenalty: g.fenjianRangePenalty,
            shizeBonus: g.shizeBonus,
            shanduanRange: g.shanduanRange,
            huaiyuanRange: g.huaiyuanRange,
            gezhiLockCategories: g.gezhiLockTurn === state.turnSerial
                ? g.gezhiLockCategories : undefined,
            weijingRound: g.weijingRound,
            xuanzhuYang: g.xuanzhuYang,
            xuanzhuUsed: g.xuanzhuTurn !== undefined && g.xuanzhuTurn === state.turnSerial,
            zhengbinCount: g.zhengbinCount,
            zhengbinOptions: g.zhengbinOptions,
            qiongtuUsed: g.qiongtuTurn !== undefined && g.qiongtuTurn === state.turnSerial,
            xianzhuCategories: g.xianzhuCategories,
            zhenyuDisabled: g.zhenyuUsedName !== undefined
                && g.zhenyuUsedRound === (state.roundState?.roundNumber ?? 0),
        }
    })

    return {
        variant: state.variant,
        phase: state.phase,
        mode: state.mode,
        oddityMode: state.oddityMode,
        poolVersion: state.poolVersion,
        landlordPick: state.landlordPick,
        landlordHumanSide: state.landlordHumanSide,
        pairPick: state.pairPick,
        pairHumanSide: state.pairHumanSide,
        myPlayerId,
        myFaction,
        pickState: state.pickState,
        deployState: state.deployState,
        generals,
        deckCount: state.deck.length,
        discardTop: state.discard[state.discard.length - 1],
        discard: state.discard,
        turnPhase: state.turnPhase,
        activePlayerFaction: state.activePlayerFaction,
        currentActionUnit: state.currentActionUnit,
        activeGeneralIndex: state.activeGeneralIndex,
        turnSerial: state.turnSerial,
        attackUsedThisTurn: state.attackUsedThisTurn,
        slashUsedThisTurn: state.slashUsedThisTurn,
        pendingResponse: describePendingResponse(state, state.pendingResponseQueue[0]),
        negateWindow: state.negateWindow ? {
            trickCardName: state.negateWindow.trickCardName,
            trickTargetName: state.negateWindow.trickTargetName,
            isCurrentlyNegated: state.negateWindow.isCurrentlyNegated,
            anyoneHasNegate: state.negateWindow.anyoneHasNegate,
            startedAt: state.negateWindow.startedAt,
            lastNegateByIdx: state.negateWindow.lastNegateByIdx,
        } : undefined,
        roundState: state.roundState,
        harvestPool: state.harvestPool,
        // 单机/热座的对局日志就是本机内存里的完整记录，不截断；
        // 界面只负责按需渲染最近若干条，早先的日志仍可展开查看
        matchId: state.matchId,
        log: [...state.log],
        fx: state.fx,
    }
}

/**
 * 添加日志条目
 * structured 用于已经知道事件语义的生产者；缺省时由写入边界从文案补全。
 */
export function addLog(state: GameState, text: string, structured?: LogMeta): void {
    const seq = (state.logSeq ?? 0) + 1
    state.logSeq = seq
    // 生产者给的字段优先，推断只用来补齐（flags / 技能名等）。
    // 反过来会让「已知座位」的日志丢掉关键事件标记，而那正是复盘要用的。
    const inferred = inferLogMeta(state, text)
    const round = state.roundState?.roundNumber
    // 回合号由写入边界统一补：战略层判断「本回合队友打过谁」需要它，
    // 否则暖二连/冷四连的第二个出手者拿不到接力信息。
    const meta = (inferred || structured) ? { ...inferred, round, ...structured } : undefined
    state.log.push({ timestamp: Date.now(), text, seq, matchId: state.matchId, meta })
    if (meta) recordSkillMeta(state, meta)
}

/** 记录一条动效事件；只保留尾部 40 条，避免长对局无限增长 */
export function addFx(state: GameState, ev: Omit<FxEvent, 'seq'>): void {
    const seq = (state.fxSeq ?? 0) + 1
    state.fxSeq = seq
    const list = state.fx ?? (state.fx = [])
    list.push({ ...ev, seq })
    if (list.length > 40) list.splice(0, list.length - 40)
}

/**
 * 防具把一张牌整个挡掉（藤甲挡普通【杀】/【万箭齐发】、仁王盾挡黑色【杀】）：
 * 这张牌不结算、也没有伤害事件，界面唯一能挂的演出就是目标身上那版「无效」。
 */
export function noteArmorNullify(state: GameState, targetIdx: number, armorId: string): void {
    if (!state.generals[targetIdx]) return
    addFx(state, { kind: 'nullify', targets: [targetIdx], cardName: armorId })
}

/** 按卡牌实例 id 找牌名（用过的牌可能已进弃牌堆） */
export function cardNameById(state: GameState, id: string): string | undefined {
    for (const g of state.generals) {
        const hit = g.hand.find((c) => c.id === id)
            ?? Object.values(g.equip).find((c) => c?.id === id)
            ?? g.judgeZone.find((c) => c.id === id)
        if (hit) return hit.name
    }
    return state.discard.find((c) => c.id === id)?.name
}

/**
 * 获取当前行动武将
 */
export function getActiveGeneral(state: GameState): GeneralInstance | undefined {
    return state.generals[state.activeGeneralIndex]
}

/**
 * 计算两个武将之间的距离（座位距离）
 * 3v3 标准座次（座次表按逆时针排列）：冷前A(0) → 冷主(1) → 冷前B(2) → 暖前B(3) → 暖主(4) → 暖前A(5)
 */
export function getSeatDistance(
    from: { alive: boolean },
    to: { alive: boolean },
    allGenerals: ReadonlyArray<{ alive: boolean }>
): number {
    const aliveSeats = allGenerals.filter((g) => g.alive)
    const fromIdx = aliveSeats.indexOf(from)
    const toIdx = aliveSeats.indexOf(to)
    if (fromIdx === -1 || toIdx === -1) return 999
    const n = aliveSeats.length
    const clockwise = (toIdx - fromIdx + n) % n
    const counterClock = (fromIdx - toIdx + n) % n
    return Math.min(clockwise, counterClock)
}

/** 距离修正明细（-1马 / +1马 / 镇卫 / 马术 / 奇谋…） */
export type DistanceModifier = { label: string; value: number }

/**
 * 距离计算需要的角色字段。
 *
 * 对局实例与客户端视图都满足这个形状：视图缺的实例级修正（奇谋、奋迅、伪溃、
 * 弓骑、独锋等）为 undefined，等价于「没有这项修正」——界面据此算出的距离与
 * 引擎一致到「视图能看见的那部分」，不再需要把视图强转成 GeneralInstance。
 */
export type RangeSubject = SkillHolder & {
    equip: EquipZone
    alive: boolean
    faction: Faction
    hp: number
    maxHp: number
    generalPile?: Card[]
    qimouDistanceReduce?: number
    fenxunTargetIndex?: number
    weikuiTargetSeat?: number
    /** 龙烬（界赵云）：觉醒后剩余回合数，>0 时计算与其他角色的距离视为 1 */
    longjinTurnsLeft?: number
    infiniteRangePhase?: boolean
    dufengBonus?: number
    shizeBonus?: number
    fenjianRangePenalty?: number
    /** 善断（周处）：本阶段攻击范围基数 */
    shanduanRange?: number
    /** 怀远（羊祜）：攻击范围加值 */
    huaiyuanRange?: number
}

/**
 * 计算攻击范围
 * 实际攻击范围 = 武器攻击范围（默认1）- 出击方-1马加成 - 马术技能 + 防守方+1马加成 + 镇卫技能
 */
/** 同裳（向宠）：本轮共享装备的伙伴（座位号记在 tongshangPartner 上） */
function tongshangPartnerOf(g: RangeSubject, all: RangeSubject[]): RangeSubject | undefined {
    const seat = (g as { tongshangPartner?: number }).tongshangPartner
    if (typeof seat !== 'number') return undefined
    return all[seat]
}

export function getAttackRange(
    attacker: RangeSubject,
    target: RangeSubject,
    allGenerals: RangeSubject[]
): { inRange: boolean; distance: number; baseDistance: number; range: number; modifiers: DistanceModifier[] } {
    const baseDist = getSeatDistance(attacker, target, allGenerals)
    // 记录每一处距离修正，出杀被拒时可以把账算给玩家看
    const modifiers: DistanceModifier[] = []
    let effectiveDist = baseDist
    const apply = (label: string, delta: number) => {
        if (delta === 0) return
        effectiveDist += delta
        modifiers.push({ label, value: delta })
    }

    // 坐骑影响（同裳：双方共享坐骑，取并集）
    const attackerPartner = tongshangPartnerOf(attacker, allGenerals)
    const targetPartner = tongshangPartnerOf(target, allGenerals)
    if (attacker.equip.minus_horse || attackerPartner?.equip.minus_horse) apply('-1马', -1)
    if (target.equip.plus_horse || targetPartner?.equip.plus_horse) apply('目标+1马', 1)

    // 马术技能：马超/庞德/马岱/转马超 → 攻击其他角色距离-1
    if (hasSkillOnGeneral(attacker, 'machao_mashu')
        || hasSkillOnGeneral(attacker, 'pangde_mashu')
        || hasSkillOnGeneral(attacker, 'madai_mashu')
        || hasSkillOnGeneral(attacker, 'machao_zhuan_mashu')) apply('马术', -1)

    // 镇卫（文聘 / 文聘-竞）：对方计算与己方其他角色距离+1
    const wenpinAlly = allGenerals.find(g =>
        g.alive && g !== target && g.faction === target.faction
        && attacker.faction !== target.faction &&
        hasSkillOnGeneral(g, 'wenpin_zhenwei')
    )
    if (wenpinAlly) apply('镇卫', 1)

    // 奇谋（魏延）：本回合与其他角色的距离-X
    if (attacker.qimouDistanceReduce) {
        apply('奇谋', -Math.min(attacker.qimouDistanceReduce, effectiveDist))
    }

    // 奋迅（丁奉）：本回合与选定角色计算距离视为1
    if (attacker.fenxunTargetIndex !== undefined
        && allGenerals.indexOf(target) === attacker.fenxunTargetIndex
        && effectiveDist > 1) {
        apply('奋迅', 1 - effectiveDist)
    }

    // 伪溃（SP曹仁）：本回合计算与选定角色的距离视为1
    if (attacker.weikuiTargetSeat !== undefined
        && allGenerals.indexOf(target) === attacker.weikuiTargetSeat
        && effectiveDist > 1) {
        apply('伪溃', 1 - effectiveDist)
    }

    // 龙烬（界赵云）：觉醒后的五个回合内，计算与其他角色的距离视为1
    if ((attacker.longjinTurnsLeft ?? 0) > 0 && effectiveDist > 1) {
        apply('龙烬', 1 - effectiveDist)
    }

    // 千驹（曹休）：计算与其他角色的距离-X（X为已损失的体力值）
    if (hasSkillOnGeneral(attacker, 'caoxiu_qianju')) {
        apply('千驹', -Math.min(Math.max(0, attacker.maxHp - attacker.hp), effectiveDist))
    }

    // 屯田（界邓艾）：计算与其他角色的距离-X（X为“田”的数量）
    if (hasSkillOnGeneral(attacker, 'dengai_tuntian')) {
        apply('屯田', -Math.min(attacker.generalPile?.length ?? 0, effectiveDist))
    }

    // 追击（SP马超）：与体力值不大于你的角色计算距离视为1
    if (hasSkillOnGeneral(attacker, 'machao_sp_zhuiji')
        && target.hp <= attacker.hp && effectiveDist > 1) {
        apply('追击', 1 - effectiveDist)
    }

    // 弓骑（韩当）：本阶段攻击范围无限
    if (attacker.infiniteRangePhase) {
        return { inRange: true, distance: effectiveDist, baseDistance: baseDist, range: 999, modifiers }
    }

    // 同裳（向宠）：共享武器，攻击范围取双方武器的较大者
    const ownWeaponRange = Math.max(0,
        (attacker.equip.weapon?.attackRange ?? 1) + (attacker.dufengBonus ?? 0)
        + (attacker.shizeBonus ?? 0) - (attacker.fenjianRangePenalty ?? 0))
    const weaponRange = Math.max(ownWeaponRange, attackerPartner?.equip.weapon?.attackRange ?? 0)

    // 善断（周处）：本阶段攻击范围基数改为分配的数值（武器范围更大时取其大者）
    const shanduanRange = hasSkillOnGeneral(attacker, 'zhouchu_shanduan')
        && typeof attacker.shanduanRange === 'number'
        ? attacker.shanduanRange : 0

    // 怀远（羊祜）：攻击范围+X（永久加值）
    const huaiyuanRange = attacker.huaiyuanRange ?? 0

    const baseRange = Math.max(weaponRange, shanduanRange) + huaiyuanRange
    return {
        inRange: effectiveDist <= baseRange,
        distance: effectiveDist,
        baseDistance: baseDist,
        range: baseRange,
        modifiers,
    }
}

/**
 * 检查武将是否拥有某技能（原生 + 觉醒/授予 + 已失去技能 + 义绝失效）。
 * 唯一实现在 skill-state，六个模块共用同一份判断，避免 AI 与引擎得出不同答案。
 */
export const hasSkillOnGeneral = generalHasSkill

/**
 * 手牌上限
 * 默认等于当前体力值；界周瑜【英姿】改为等于体力上限
 */
export function getHandLimit(general: GeneralInstance): number {
    // 怀兵（SP刘封）：本回合弃牌阶段的手牌上限「改为」红色牌数量
    if (general.huaibingCount !== undefined) return Math.max(0, general.huaibingCount)
    // 亢锐（SP张翼）：本回合造成伤害后手牌上限为0
    if (general.kangruiHandLimitZero) return 0
    let delta = general.handLimitDelta ?? 0
    // 整兵（闪张辽）：重铸【杀】累计获得的手牌上限
    if (hasSkillOnGeneral(general, 'zhangliao_shan_zhengbing')) delta += general.zhengbinHandLimit ?? 0
    // 佐军（谋沮授）：被标记的牌不计入手牌上限
    delta += general.hand.filter(c => c.zuojunTagged).length
    // 黠慧①（董白）：黑色牌不计入手牌上限
    if (hasSkillOnGeneral(general, 'dongbai_xiahui')) {
        delta += general.hand.filter(c => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB).length
    }
    // 黠慧②（董白）：他人拿到的“黠慧”黑牌在体力值减少前连弃置都不允许，
    // 所以也不能计入弃牌阶段的超量要求 —— 否则会出现「必须弃、又不许弃」的死锁。
    delta += general.hand.filter(c => c.xiahuiTagged && general.hp >= (c.xiahuiHp ?? 0)).length
    // 锦帆（星甘宁）：“铃”在引擎里仍留在 hand，但不属于手牌，不计入手牌上限
    delta += (general.lingCards ?? []).filter(c => general.hand.some(h => h.id === c.id)).length
    // 永久上限修正（流矢/魄袭等）：不随回合清零
    delta -= general.handLimitPenalty ?? 0
    // 流矢②（曹性）：令当前回合角色本回合手牌上限-1（回合结束清零）
    delta -= general.liushiTurnPenalty ?? 0
    // 巨贾（糜竺）：手牌上限+X（X 为体力上限）
    if (hasSkillOnGeneral(general, 'mizhu_jujia')) delta += general.maxHp
    // 绝境（神赵云）：手牌上限+2
    if (hasSkillOnGeneral(general, 'zhaoyun_shen_juejing')) delta += 2
    // 明鉴（曹叡）：其下个回合手牌上限+1
    if (general.mingjianBonus) delta += 1
    // 穆荫（族吴苋）：永久手牌上限加成
    if (general.muyinBonus) delta += general.muyinBonus
    // 劫营（神甘宁）：持有“营”时手牌上限+1
    if (general.yingMark) delta += 1
    // 辟田（郑浑）：因弃置或受伤累计的手牌上限加值
    if (hasSkillOnGeneral(general, 'zhenghun_pitian')) delta += general.pitianBonus ?? 0
    // 结营（神刘备）：已横置的角色手牌上限+2（标记在横置时打上，重置时清除）
    if (general.jieyingBonus) delta += 2
    // 怀远（羊祜）：手牌上限+X（永久加值）
    delta += general.huaiyuanHandLimit ?? 0
    // 英略②（谋鲁肃）：下个弃牌阶段手牌上限-2（回合结束时清除）
    delta -= general.yinglueDiscardPenalty ?? 0
    // 克己②（谋吕蒙）：手牌上限+X（X为护甲值）
    if (hasSkillOnGeneral(general, 'lvmeng_mou_keji')) delta += general.armorPoints ?? 0
    // 润微（陆郁生）：本阶段手牌上限±1
    delta += general.runweiDelta ?? 0
    // 急攻（郭图逢纪）：本回合手牌上限等于本阶段造成的伤害值
    if (general.jigongActive) return Math.max(0, (general.damageDealtThisTurn ?? 0) + delta)
    if (general.handLimitOverride !== undefined) {
        return Math.max(0, general.handLimitOverride + delta)
    }
    // 不屈（周泰）：武将牌上有“创”时，手牌上限等于“创”数
    if (hasSkillOnGeneral(general, 'zhoutai_buqu') && (general.generalPile?.length ?? 0) > 0) {
        return Math.max(0, (general.generalPile?.length ?? 0) + delta)
    }
    // 红颜②（界小乔）：装备区有♥牌（含视为♥的♠）时，手牌上限等于体力上限
    const jieHongyanLimit = hasSkillOnGeneral(general, 'xiaoqiao_jie_hongyan')
        && Object.values(general.equip).some((c) =>
            !!c && (c.suit === CardSuit.HEART || c.suit === CardSuit.SPADE))
    // 英姿（界周瑜）：弃牌阶段改为把手牌调整至三张（不再按体力/体力上限计）
    let limit = hasSkillOnGeneral(general, 'zhouyu_jie_yingzi')
        ? 3
        : (hasSkillOnGeneral(general, 'dongzhuo_xing_zhenbian') || jieHongyanLimit)
            ? general.maxHp : general.hp
    // 权计（界钟会）：手牌上限增加“权”的数量
    if (hasSkillOnGeneral(general, 'zhonghui_quanji')) limit += general.generalPile?.length ?? 0
    // 清绝①（族荀莳）：手牌中每个花色仅一张的牌不计入手牌上限
    if (hasSkillOnGeneral(general, 'xunshi_zu_qingjue')) {
        const counts = new Map<CardSuit, number>()
        for (const c of general.hand) counts.set(c.suit, (counts.get(c.suit) ?? 0) + 1)
        limit += general.hand.filter(c => counts.get(c.suit) === 1).length
    }
    // 将驰（界曹彰）：以第一项跳过时，本回合【杀】不计入手牌上限
    if (general.slashNotInHandLimit) {
        limit += general.hand.filter(isSlashLikeCard).length
    }
    return Math.max(0, limit + delta)
}

/** 牌名是否为【杀】（含火杀/雷杀/冰杀/刺杀）；名单唯一来源在 card-utils */
export function isSlashLikeCard(card: Card): boolean {
    return isSlashName(card.name)
}

/**
 * 醇醪（界程普）：当你或与你相邻的角色的【杀】因弃置而置入弃牌堆后，
 * 将此【杀】置于你的武将牌上，称为“醇”（你至多拥有九张“醇”）。
 */
export function maybeChunlaoPickup(
    state: GameState,
    discardingGeneral: GeneralInstance,
    cards: Card[],
): void {
    if (cards.length === 0) return
    const owners: GeneralInstance[] = []
    for (const g of state.generals) {
        if (!g.alive || !hasSkillOnGeneral(g, 'chengpu_chunlao')) continue
        // 界程普的醇醪改为“弃置时收集”，原版仍是结束阶段主动放置
        if (!hasSkillOnGeneral(g, 'chengpu_jie_chunlao')) continue
        const nearby = g === discardingGeneral
            || getSeatDistance(g, discardingGeneral, state.generals) === 1
        if (nearby) owners.push(g)
    }
    if (owners.length === 0) return
    for (const card of cards) {
        if (!isSlashLikeCard(card)) continue
        for (const owner of owners) {
            const pile = owner.generalPile ?? (owner.generalPile = [])
            if (pile.length >= 9) continue
            const idx = state.discard.lastIndexOf(card)
            if (idx >= 0) state.discard.splice(idx, 1)
            pile.push(card)
            addLog(state, `【${getGeneralById(owner.generalId)?.name ?? owner.generalId}】【醇醪】将${cardFullName(card)}置于武将牌上，称为“醇”（${pile.length}）`)
            break
        }
    }
}

/**
 * 重置一个行动单元内所有武将的 hasActed 标志
 */
export function resetActedFlags(state: GameState, faction: Faction): void {
    state.generals
        .filter((g) => g.faction === faction)
        .forEach((g) => (g.hasActed = false))
}

/**
 * 判断游戏是否结束
 * 统率三军：任意一方主帅阵亡 → 立即结束；爬塔不走这条判定（主帅阵亡不判负）
 */
export function checkGameOver(
    state: GameState
): { over: boolean; winnerFaction?: Faction; reason?: string } {
    // 爬塔的胜负由 BattleSession 按关卡条件判定；主帅阵亡本身不判负，
    // 不能套用统率三军「主帅阵亡即结束」的规则。
    if (isSpireVariant(state.variant)) return { over: false }
    // 斗地主：地主阵亡 → 农民胜；两名农民均阵亡 → 地主胜
    if (state.mode === GameMode.DOUDIZHU) {
        const landlord = state.generals.find((g) => g.faction === Faction.WARM)
        if (!landlord?.alive) {
            return { over: true, winnerFaction: Faction.COOL, reason: '地主阵亡' }
        }
        const farmers = state.generals.filter((g) => g.faction === Faction.COOL)
        if (farmers.length > 0 && farmers.every((g) => !g.alive)) {
            return { over: true, winnerFaction: Faction.WARM, reason: '农民全部阵亡' }
        }
        return { over: false }
    }

    // 欢乐成双：某一阵营两名角色全部阵亡即判负
    if (state.mode === GameMode.HUANLE_SHUANG) {
        const warmAlive = state.generals.some((g) => g.faction === Faction.WARM && g.alive)
        const coolAlive = state.generals.some((g) => g.faction === Faction.COOL && g.alive)
        if (!warmAlive) {
            return { over: true, winnerFaction: Faction.COOL, reason: '暖色方全员阵亡' }
        }
        if (!coolAlive) {
            return { over: true, winnerFaction: Faction.WARM, reason: '冷色方全员阵亡' }
        }
        return { over: false }
    }

    const warmCommander = state.generals.find(
        (g) => g.faction === Faction.WARM && g.seatRole === SeatRole.COMMANDER
    )
    const coolCommander = state.generals.find(
        (g) => g.faction === Faction.COOL && g.seatRole === SeatRole.COMMANDER
    )

    if (!warmCommander?.alive) {
        return {
            over: true,
            winnerFaction: Faction.COOL,
            reason: '暖色方主帅阵亡',
        }
    }
    if (!coolCommander?.alive) {
        return {
            over: true,
            winnerFaction: Faction.WARM,
            reason: '冷色方主帅阵亡',
        }
    }
    return { over: false }
}


