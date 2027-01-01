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
    CardCategory,
    Card,
    ResponseType,
    PendingResponse,
    FxEvent,
    LogMeta,
    EquipmentCardName,
    isSpireVariant,
    type BloodyBattleClientView,
    type BloodyDraftClientView,
} from 'sgsoffline-shared'
import { getGeneralById, skillMatches } from './generals'
import { generalHasSkill, type SkillHolder, generalIdHasSkill } from './skill-state'
import { pendingCtx, type PendingContext } from './pending-context'
import { cardFullName, isSlashName } from './card-utils'
import { recordSkillMeta } from './combat-stats'
import { inferLogMeta, parseJudgeLogFx, parsePhaseSkipLog } from './log-meta'
import { PRESELECT_CARD_SKILL_IDS, PRESELECT_TARGET_SKILL_IDS } from './activation-preselect'
import { resolveSkillX } from './game-actions/skill-x'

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
    /** 选项型询问：每个选项各自要求的选牌张数 */
    optionCardCounts?: Record<string, number>
    /** 选项型询问：每个选项各自的合法目标 */
    optionTargetCandidates?: Record<string, number[]>
    /** 选项型询问：哪些选项允许一次预选多名目标 */
    optionTargetMulti?: Record<string, boolean>
    /** 选项型询问：目标手牌数之和的约束（如党伐需等于 X） */
    optionTargetSum?: Record<string, number>
}

const hasCardsInArea = (g: GeneralInstance): boolean =>
    g.hand.length > 0 || Object.values(g.equip).some(Boolean)

/**
 * 矫诏（司马懿-竞）声明成某个牌名后可选的目标。
 * 与结算层保持同一口径：杀按攻击范围、顺手按距离 1、过拆要目标身上有牌、决斗不设距离。
 * 声明二（视为使用）与声明一（把展示的牌当该牌）目标一致，只在“牌从哪来”上不同。
 */
function jiaozhaoTargetsFor(
    state: GameState,
    owner: GeneralInstance,
    name: string,
): number[] {
    const selfIdx = state.generals.indexOf(owner)
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => {
            if (!g.alive || i === selfIdx) return false
            const range = getAttackRange(owner, g, state.generals)
            if (name === 'attack' || name === 'fire_slash' || name === 'thunder_slash') {
                return range.inRange
            }
            if (name === 'dismantle') {
                return g.hand.length > 0 || Object.values(g.equip).some(Boolean) || g.judgeZone.length > 0
            }
            if (name === 'steal') return range.distance <= 1 && hasCardsInArea(g)
            return true
        })
        .map(({ i }) => i)
}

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
    // 选项型询问本身就是“选什么”，不叠加目标/选牌；只有下面这几个技能把“选项”当确认键用
    // （献图按选项定交牌张数；秉纪/制衡/矫诏按选项定结算方式，目标与牌在点选项前就选好）
    const optionsWithInputs = new Set([
        'zhangsong_xiantu', 'zhaoyan_sp_bingji_choose', 'sunquan_sp_zhiheng_use', 'jiaozhao_declare',
        // 克己（SP吕蒙）：把「弃置N张牌，改为摸牌阶段」这个选项当确认键，先选好牌再点选项
        'lvmeng_sp_keji_use',
        // 党伐（SP孙鲁班）：先点好手牌数之和为 X 的任意名角色，再点「发动【党伐】」选项
        'sunluban_sp_dangfa',
        // 清约（仓慈）：选项就是确认键，先点好要弃的两张牌，再点「摸一张牌并弃置两张牌，防止此伤害」
        'cangci_qingyue',
    ])
    if ((ctx.options as unknown[] | undefined)?.length && !optionsWithInputs.has(ctx.skillId)
        && !PRESELECT_TARGET_SKILL_IDS.has(ctx.skillId) && !PRESELECT_CARD_SKILL_IDS.has(ctx.skillId)) return null
    const selfIdx = pending.targetGeneralIndex
    const self = state.generals[selfIdx]
    if (!self?.alive) return null
    const others = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== selfIdx)
    const otherIndices = others.map(({ i }) => i)

    switch (ctx.skillId) {
        case 'cuiyan_yajun':
        case 'luxun_shan_yujin': {
            // 雅俊 / 诱进：开拼点前就点好对手与自己的拼点牌，确认后直接进拼点
            const pinOpponents = others.filter(({ g }) => g.hand.length > 0).map(({ i }) => i)
            if (pinOpponents.length === 0 || self.hand.length === 0) return null
            return {
                targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: pinOpponents,
                cardSelectOnActivate: true, minCards: 1, maxCards: 1, candidateCardIds: self.hand.map(c => c.id),
            }
        }
        case 'liuqi_wenji': {
            // 问计（刘琦）：确认后要先选一名有牌的其他角色交牌，候选与结算层同口径
            const candidates = others.filter(({ g }) => hasCardsInArea(g)).map(({ i }) => i)
            if (candidates.length === 0) return null
            return { targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: candidates }
        }
        case 'wangyi_miji': {
            // 秘计：确认前可先选好交牌对象与要交出的手牌；确认后先摸牌，再直接按预选交牌。
            // 摸到的牌在确认前还看不到，所以手牌只列出当前已有的；张数按已损失体力（X）封顶。
            const x = Math.max(0, Number(ctx.wangyi_miji_drawCount ?? resolveSkillX(undefined, self, 'wangyi_miji', 'x', self.maxHp - self.hp)))
            if (x <= 0 || otherIndices.length === 0) return null
            const spec: ActivationInputsSpec = {
                targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: otherIndices,
            }
            if (self.hand.length > 0) {
                spec.cardSelectOnActivate = true
                spec.minCards = 0
                spec.maxCards = Math.min(x, self.hand.length)
                spec.candidateCardIds = self.hand.map(c => c.id)
            }
            return spec
        }
        case 'zhurong_lierend': {
            // 烈刃：确认前先点好自己的拼点牌（修备生效且自己有装备时只能选装备区的牌）
            // 修备可能在任意参与者身上（含通过“获得技能”临时取得），必须走状态层判断
            const opp = state.generals[Number(ctx.zhurong_lierend_targetIndex)]
            if (!opp?.alive) return null
            const xiubei = generalHasSkill(self, 'lukang_zu_xiubei')
                || generalHasSkill(opp, 'lukang_zu_xiubei')
            const equips = Object.values(self.equip).filter((c): c is Card => !!c)
            const ids = xiubei && equips.length > 0 ? equips.map(c => c.id) : self.hand.map(c => c.id)
            if (ids.length === 0) return null
            return { cardSelectOnActivate: true, minCards: 1, maxCards: 1, candidateCardIds: ids }
        }
        case 'lvmeng_sp_keji_use': {
            // 克己：把选项当确认键，先点好要弃置的牌（手牌或装备），点选项即弃牌摸牌并结束回合
            const n = 1 + (self.jiejiangBoost ?? 0)
            const ids = [
                ...self.hand.map(c => c.id),
                ...Object.values(self.equip).filter((c): c is Card => !!c).map(c => c.id),
            ]
            const count = Math.min(n, ids.length)
            if (count <= 0) return null
            return {
                cardSelectOnActivate: true, minCards: count, maxCards: count, candidateCardIds: ids,
                optionCardCounts: { keji_yes: count },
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
        case 'chentai_zu_dongxu_damage': {
            // 动虚（阳）：令被抵消的杀依然造成伤害前，先选自己装备区一张牌与一名其他角色作为移装目标
            if (self.dongxuYang === false || otherIndices.length === 0) return null
            const equipIds = Object.values(self.equip)
                .filter((c): c is Card => !!c)
                .map(c => c.id)
            if (equipIds.length === 0) return null
            return {
                targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: otherIndices,
                cardSelectOnActivate: true, minCards: 1, maxCards: 1, candidateCardIds: equipIds,
            }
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
                    && generalIdHasSkill(self.generalId, 'xiaoqiao_hongyan'))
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
        case 'sunjian_shan_juelie': {
            // 绝烈：确认前就点好要弃的牌（手牌或装备），确认即结算，不再二次选牌
            const max = Number(ctx.sunjian_shan_juelie_max) || 0
            const ids = [
                ...self.hand.map(c => c.id),
                ...Object.values(self.equip).filter((c): c is Card => !!c).map(c => c.id),
            ]
            if (max <= 0 || ids.length === 0) return null
            return { cardSelectOnActivate: true, minCards: 1, maxCards: Math.min(max, ids.length), candidateCardIds: ids }
        }
        case 'zhaoyan_sp_bingji_choose': {
            // 秉纪：先点目标，再点「桃」或「杀」即结算；该目标走不通的那一项置灰
            const alive = (list: unknown) => ((list as number[] | undefined) ?? []).filter(i => state.generals[i]?.alive)
            const peach = alive(ctx.zhaoyan_sp_bingji_peachTargets)
            const slash = alive(ctx.zhaoyan_sp_bingji_slashTargets)
            const union = [...new Set([...peach, ...slash])]
            if (union.length === 0) return null
            return {
                targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: union,
                optionTargetCandidates: { peach, slash },
            }
        }
        case 'sunquan_sp_zhiheng_use': {
            // SP孙权制衡：选「弃至 X 张」时先把要弃的牌点好；「摸」那项不需要选牌
            const need = Number(ctx.sunquan_sp_zhiheng_discardCount) || 0
            const ids = [
                ...self.hand.map(c => c.id),
                ...Object.values(self.equip).filter((c): c is Card => !!c).map(c => c.id),
            ]
            if (need <= 0 || ids.length < need) return null
            return {
                cardSelectOnActivate: true, minCards: need, maxCards: need, candidateCardIds: ids,
                optionCardCounts: { zhiheng_down: need },
            }
        }
        case 'jiaozhao_declare': {
            // 矫诏：先点好目标，再点牌名——需要目标的那几张牌就当场结算，不需要目标的照旧只声明
            const owner = state.generals[Number(ctx.simayi_jing_jiaozhao_ownerIndex)] ?? self
            const perName: Record<string, number[]> = {}
            for (const name of ['attack', 'fire_slash', 'thunder_slash', 'dismantle', 'steal', 'duel']) {
                const list = jiaozhaoTargetsFor(state, owner, name)
                if (list.length > 0) perName[name] = list
            }
            const union = [...new Set(Object.values(perName).flat())]
            if (union.length === 0) return null
            return {
                targetSelectOnActivate: true, minTargets: 0, maxTargets: 1, targetCandidates: union,
                optionTargetCandidates: perName,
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
        case 'doudizhu_feiyang':
        case 'huanle_feiyang': {
            if (self.hand.length < 2) return null
            return { cardSelectOnActivate: true, minCards: 2, maxCards: 2, candidateCardIds: self.hand.map(c => c.id) }
        }
        case 'guojia_mou_tiandu': {
            // 天妒：阳面确认前先点好要弃的两张手牌（确认即弃牌进锦囊面板）；
            // 阴面确认即判定，不需要预选。清单里的通用「1 张牌」口径对阳面是错的
            if (self.tianduYang === false || self.hand.length < 2) return null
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
            // 候选由触发时按“不是此牌目标”筛出（含使用者自己），不能回落 otherIndices 把牌的目标也放进来
            const raw = (ctx.wangji_qizhi_jieCandidates as number[] | undefined)
                ?? (ctx.wangji_qizhi_candidates as number[] | undefined)
            const candidates = (raw ?? []).filter(i => state.generals[i]?.alive)
            if (candidates.length === 0) return null
            return { targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: candidates }
        }
        // ── 第五批：目标 + 手牌 / 多张牌等需要专用口径的技能 ──
        case 'chendeng_sp_wangzu':
        case 'luxun_mou_junmou': {
            if (self.hand.length === 0) return null
            return { cardSelectOnActivate: true, minCards: 1, maxCards: 1, candidateCardIds: self.hand.map(c => c.id) }
        }
        case 'caocao_hengshuo': {
            // 横槊：确认后先选一张手牌中的【杀】，再选一名魏势力角色
            const slashIds = self.hand.filter(c => isSlashName(String(c.name))).map(c => c.id)
            const weiTargets = others
                .filter(({ g }) => (g.kingdomOverride ?? getGeneralById(g.generalId)?.kingdom ?? 'qun') === 'wei')
                .map(({ i }) => i)
            if (slashIds.length === 0 || weiTargets.length === 0) return null
            return {
                targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: weiTargets,
                cardSelectOnActivate: true, minCards: 1, maxCards: 1, candidateCardIds: slashIds,
            }
        }
        case 'caosong_lilu': {
            // 礼赂：确认后先选其他角色，再交至少一张手牌（先摸到手牌上限；只能预选当前已有的手牌）
            if (otherIndices.length === 0) return null
            const spec: ActivationInputsSpec = {
                targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: otherIndices,
            }
            if (self.hand.length > 0) {
                spec.cardSelectOnActivate = true
                spec.minCards = 0
                spec.maxCards = self.hand.length
                spec.candidateCardIds = self.hand.map(c => c.id)
            }
            return spec
        }
        case 'huanggai_jie_kurou': {
            // 苦肉①：确认后先选其他角色，再选一张自己的手牌/装备牌交牌
            if (otherIndices.length === 0) return null
            const ids = [
                ...self.hand.map(c => c.id),
                ...Object.values(self.equip).filter((c): c is Card => !!c).map(c => c.id),
            ]
            if (ids.length === 0) return null
            return {
                targetSelectOnActivate: true, minTargets: 1, maxTargets: 1, targetCandidates: otherIndices,
                cardSelectOnActivate: true, minCards: 1, maxCards: 1, candidateCardIds: ids,
            }
        }
        case 'cangci_qingyue': {
            // 清约：选项就是确认键，先把要弃的两张牌（手牌/装备区）点好，再点「摸牌弃牌防伤害」
            const ids = [
                ...self.hand.map(c => c.id),
                ...Object.values(self.equip).filter((c): c is Card => !!c).map(c => c.id),
            ]
            if (ids.length < 2) return null
            return {
                cardSelectOnActivate: true, minCards: 2, maxCards: 2, candidateCardIds: ids,
                optionCardCounts: { confirm: 2 },
            }
        }
        case 'caochun_shanjia': {
            // 缮甲：确认后摸三张再弃 X 张；只能预选当前手牌（摸到的新牌确认后才看得到）
            const x = Number(ctx.caochun_shanjia_discardCount) || 0
            const ids = self.hand.map(c => c.id)
            if (x <= 0 || ids.length === 0) return null
            const max = Math.min(x, ids.length)
            return { cardSelectOnActivate: true, minCards: 1, maxCards: max, candidateCardIds: ids }
        }
        case 'weizi_liejie': {
            // 烈节：确认后弃至多三张自己的牌（手牌/装备）
            const ids = [
                ...self.hand.map(c => c.id),
                ...Object.values(self.equip).filter((c): c is Card => !!c).map(c => c.id),
            ]
            if (ids.length === 0) return null
            return { cardSelectOnActivate: true, minCards: 1, maxCards: Math.min(3, ids.length), candidateCardIds: ids }
        }
        case 'sunluban_sp_dangfa': {
            // 党伐：选项当确认键，先选好手牌数之和为 X 的任意名角色，再点「发动【党伐】」
            const alive = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
            const x = Math.max(0, resolveSkillX(state, self, 'sunluban_sp_dangfa', 'x', alive.length))
            if (x <= 0 || alive.length === 0) return null
            return {
                targetSelectOnActivate: true, minTargets: 1, maxTargets: alive.length, targetCandidates: alive,
                optionTargetCandidates: { confirm: alive },
                optionTargetMulti: { confirm: true },
                optionTargetSum: { confirm: x },
            }
        }
        default: {
            // 通用前置输入：清单里的技能在确认后还会插一条「选目标 / 选牌」，
            // 这里把候选一次给出，界面即可先点后发动；引擎收到提交的子集就直接结算。
            const wantsTarget = PRESELECT_TARGET_SKILL_IDS.has(ctx.skillId)
            const wantsCard = PRESELECT_CARD_SKILL_IDS.has(ctx.skillId)
            if (!wantsTarget && !wantsCard) return null
            const spec: ActivationInputsSpec = {}
            if (wantsTarget) {
                const alive = state.generals.map((g, i) => ({ g, i })).filter(({ g }) => g.alive).map(({ i }) => i)
                if (alive.length === 0) return null
                spec.targetSelectOnActivate = true
                spec.minTargets = 1
                spec.maxTargets = 1
                spec.targetCandidates = alive
            }
            if (wantsCard) {
                const cards = [...self.hand.map(c => c.id), ...Object.values(self.equip).filter(Boolean).map(c => c!.id)]
                if (cards.length === 0) return null
                spec.cardSelectOnActivate = true
                spec.minCards = 1
                spec.maxCards = 1
                spec.candidateCardIds = cards
            }
            // 选项当确认键的询问：每个「要目标 / 要牌」的选项各自认同一份候选，
            // 界面据此判断「已点的目标/已选的牌」能不能配这一项。
            const optActions = ((ctx.options as { action?: string }[] | undefined) ?? [])
                .map(o => o.action).filter((a): a is string => !!a && a !== 'decline')
            if (optActions.length) {
                if (wantsTarget && spec.targetCandidates) {
                    spec.optionTargetCandidates = Object.fromEntries(optActions.map(a => [a, spec.targetCandidates!]))
                }
                if (wantsCard) {
                    spec.optionCardCounts = Object.fromEntries(optActions.map(a => [a, 1]))
                }
            }
            return spec.targetSelectOnActivate || spec.cardSelectOnActivate ? spec : null
        }
    }
}

/** 给待响应询问补上技能可提前选择的输入（复制一份，避免污染引擎状态） */
function describePendingResponse(state: GameState, pending?: PendingResponse): PendingResponse | undefined {
    if (!pending) return undefined
    const spec = activationInputsFor(state, pending)
    if (!spec) return pending
    return { ...pending, context: { ...pending.context, ...spec } }
}

/** 血战到底：把禁选/布阵与对局态按视角脱敏（对方未亮出的布阵、备选池与待选手牌不下发） */
function buildBloodyViewsFor(state: GameState, myFaction: Faction): {
    bloodyDraft?: BloodyDraftClientView
    bloodyBattle?: BloodyBattleClientView
} {
    const draft = state.bloodyDraft
    let bloodyDraft: BloodyDraftClientView | undefined
    let revealed = false
    if (draft) {
        revealed = draft.deployReady[Faction.WARM] && draft.deployReady[Faction.COOL]
        const deploy: Partial<Record<Faction, string[]>> = {}
        if (revealed) {
            deploy[Faction.WARM] = [...draft.deploy[Faction.WARM]]
            deploy[Faction.COOL] = [...draft.deploy[Faction.COOL]]
        } else if (draft.deployReady[myFaction]) {
            deploy[myFaction] = [...draft.deploy[myFaction]]
        }
        bloodyDraft = {
            candidates: [...draft.candidates],
            banned: [...draft.banned],
            banCursor: draft.banCursor,
            picked: {
                [Faction.WARM]: [...draft.picked[Faction.WARM]],
                [Faction.COOL]: [...draft.picked[Faction.COOL]],
            },
            pickCursor: draft.pickCursor,
            deployReady: { ...draft.deployReady },
            deploy,
        }
    }
    const bb = state.bloodyBattle
    if (!bb) return { bloodyDraft }
    const other = myFaction === Faction.WARM ? Faction.COOL : Faction.WARM
    const reserves: Partial<Record<Faction, string[]>> = {}
    if (revealed) {
        reserves[Faction.WARM] = [...bb.reserves[Faction.WARM]]
        reserves[Faction.COOL] = [...bb.reserves[Faction.COOL]]
    } else {
        reserves[myFaction] = [...bb.reserves[myFaction]]
    }
    let pendingReplace: BloodyBattleClientView['pendingReplace']
    if (bb.pendingReplace) {
        const p = bb.pendingReplace
        if (p.side === myFaction) {
            pendingReplace = {
                ...p,
                candidates: [...p.candidates],
                handCardIds: [...p.handCardIds],
            }
        } else {
            pendingReplace = {
                seatIndex: p.seatIndex,
                side: p.side,
                candidates: [],
                handCardIds: [],
                stage: p.stage,
                chosenGeneralId: p.chosenGeneralId,
            }
        }
    }
    const bloodyBattle: BloodyBattleClientView = {
        reserves,
        deaths: { ...bb.deaths },
        actedSeats: [...bb.actedSeats],
        waitingActorSide: bb.waitingActorSide,
        pendingReplace,
        turnAbortedByDeath: bb.turnAbortedByDeath,
    }
    return { bloodyDraft, bloodyBattle }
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

    const generals: GeneralClientView[] = state.generals.map((g, gi) => {
        const isMine = g.playerId === myPlayerId
        const extraMarks = g as unknown as {
            zhangrangXingDuhaiSuitsByOwner?: Record<string, string[]>
            caozhenShiSifeng?: Card[]
            sunyiJiqiaoCards?: Card[]
            caoxianYiCards?: Card[]
            zerongFozongCards?: Card[]
        }
        // “筹进” / “蠹” 的标记数据挂在施加者身上，投影到被标记的角色卡面
        const choujinMarked = state.generals.some(o =>
            o.dianhuTargetIndex === gi && generalHasSkill(o, 'huangquan_dianhu'))
        const duhaiSuits = new Set<string>()
        for (const o of state.generals) {
            const ownerSuitMap = (o as unknown as {
                zhangrangXingDuhaiSuitsByOwner?: Record<string, string[]>
            }).zhangrangXingDuhaiSuitsByOwner
            for (const suit of ownerSuitMap?.[String(gi)] ?? []) duhaiSuits.add(suit)
        }
        const huaiyuanSuiMarks = (g.huaiyuanSui ?? [])
            .filter(id => g.hand.some(c => c.id === id)).length
        const annoTurn = state.turnSerial ?? 0
        const annoRound = state.roundSerial ?? 0
        const annoPhaseKey = state.turnPhase === TurnPhase.ACTION
            ? `${annoTurn}:${state.turnPhase}:${state.actionPhaseSerial ?? 0}`
            : `${annoTurn}:${state.turnPhase}`
        const taoluanTurnPrefix = `${annoTurn}:`
        const taoluanSuitsThisTurn = (g.zhangrangTaoluanSuitTurnKeys ?? [])
            .filter(k => k.startsWith(taoluanTurnPrefix))
            .map(k => k.slice(taoluanTurnPrefix.length) as CardSuit)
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
            // 明牌口径 = 明置（revealedCardIds）＋ 展示后标记为“带砺”的牌（dailiCardIds），与 visibleHand 对外公开的牌一致
            revealedCards: g.hand.filter(c => (g.revealedCardIds ?? []).includes(c.id) || (g.dailiCardIds ?? []).includes(c.id)),
            equip: g.equip,
            // 同裳（向宠）：本轮共享装备的伙伴座位（跨轮 / 伙伴已阵亡时不投，界面据此显示共享的装备按钮）
            tongshangPartner: g.tongshangRound === (state.roundSerial ?? 0)
                && g.tongshangPartner !== undefined && state.generals[g.tongshangPartner]?.alive
                ? g.tongshangPartner : undefined,
            judgeZone: g.judgeZone,
            alive: g.alive,
            hasActed: g.hasActed,
            awakened: g.awakened,
            zhongyiCards: g.zhongyiCards,
            zhangliangFang: g.zhangliangFang,
            skillsUsedThisTurn: g.skillsUsedThisTurn,
            usedLimitedSkills: g.usedLimitedSkills,
            qiangyiUsedSeats: g.qiangyiUsedSeats,
            shuzhiLimited: g.shuzhiLimited,
            extraSlashTargets: g.extraSlashTargets,
            futongDuanjuTurn: g.futongDuanjuTurn,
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
            zhishiMarks: g.zhishiMarks,
            lastUsedCard: g.lastUsedCard,
            damageDealtThisTurn: g.damageDealtThisTurn ?? 0,
            damageTakenThisTurn: g.damageTakenThisTurn ?? 0,
            lieMarks: g.lieMarks,
            juzhanYang: g.juzhanYang,
            fenyueYang: g.fenyueYang,
            douzhenYang: g.douzhenYang,
            panghongPingzhiYang: g.panghongPingzhiYang,
            // 其余转换技当前形态：技能按钮与武将卡都要显示阴阳，不能只看引擎实例
            tianduYang: g.tianduYang,
            longnuYang: g.longnuYang,
            chigangYang: g.chigangYang,
            jiexuanYang: g.jiexuanYang,
            miaoyanYang: g.miaoyanYang,
            zhangliao_xing_weifeng_yang: g.zhangliao_xing_weifeng_yang,
            luxun_sp_congfeng_yang: g.luxun_sp_congfeng_yang,
            shenshiYin: g.shenshiYin,
            chengwangYang: g.chengwangYang,
            fuyaoYang: g.fuyaoYang,
            pangtongShenFengliaoYang: g.pangtongShenFengliaoYang,
            guanguYang: g.guanguYang,
            feibaiYang: g.feibaiYang,
            chenzhiQuanShiYang: g.chenzhiQuanShiYang,
            luxunMouJunmouYang: g.luxunMouJunmouYang,
            yangfengXuetuYang: g.yangfengXuetuYang,
            guojiaSpXianmouYang: g.guojiaSpXianmouYang,
            pangtongMouYinmouYang: g.pangtongMouYinmouYang,
            acquiredSkills: g.acquiredSkills,
            tempSkills: g.tempSkills,
            lostSkills: g.lostSkills,
            // 智迟：免疫只在“受伤所在回合”内有效
            zhichiImmune: g.zhichiImmuneTurn !== undefined
                && g.zhichiImmuneTurn === state.activeGeneralIndex,
            // 矫诏（司马懿-竞）：展示牌/声明牌名/强化等级/每轮限一次的记录
            jiaozhaoCardId: g.jiaozhaoCardId,
            jiaozhaoAs: g.jiaozhaoAs,
            jiaozhaoUpgrade: g.jiaozhaoUpgrade,
            jiaozhaoMod1Round: g.jiaozhaoMod1Round,
            jiaozhaoMod2Round: g.jiaozhaoMod2Round,
            // 醇醪（界程普）：本轮以此法使用【酒】需移去的“醇”数（轮 = roundSerial）
            chunlaoCost: g.chunlaoWineRound !== undefined
                && g.chunlaoWineRound === (state.roundSerial ?? 0)
                ? (g.chunlaoWineCount ?? 0) : 0,
            // 珠（李肃）：标记数
            pearlMarks: g.pearlMarks,
            // 毒（加强版牌堆）：标记数
            poisonMarks: g.poisonMarks,
            // 各武将的可见“标记”数量：一并投影，武将卡按数量展示
            zhiMarks: g.zhiMarks,
            wankangMarks: g.wankangMarks,
            ranshangMarks: g.ranshangMarks,
            luanzhanMarks: g.luanzhanMarks,
            fanxinBaoNu: g.fanxinBaoNu,
            xiahoujieLieMarks: g.xiahoujieLieMarks,
            laiyingerSha: g.laiyingerSha,
            mimengCount: g.mimengCount,
            yingMark: g.yingMark === true,
            tongxieMarked: g.tongxieBy !== undefined && !!state.generals[g.tongxieBy]?.alive,
            yanzhuMarked: g.yanzhuMarked === true,
            huaiyuanSuiMarks,
            yingmenVisitors: g.yingmenVisitors?.length ?? 0,
            choujinMarked,
            juelieMarks: g.fudaoBrokenOwners?.length ?? 0,
            duhaiMarks: duhaiSuits.size,
            fubingCount: g.fubing?.length ?? 0,
            shifengCards: extraMarks.caozhenShiSifeng?.length ?? 0,
            jiqiaoCards: extraMarks.sunyiJiqiaoCards?.length ?? 0,
            yiCards: extraMarks.caoxianYiCards?.length ?? 0,
            fozongCards: extraMarks.zerongFozongCards?.length ?? 0,
            // 忍（神司马懿）：标记数（极略消耗 / 拜印觉醒都用它）
            renjieMarks: g.renjieMarks,
            // 判定区已废除（雄乱 / 烈誓）：来源技能名供 UI 提示
            abolishedJudgeZone: g.abolishedJudgeZone,
            abolishedJudgeZoneSource: g.abolishedJudgeZoneSource,
            // 嚣翻（彭羕）：本回合是否失效
            xiaofanDisabledTurn: g.xiaofanDisabledTurn,
            // 联诛（吴匡）：本回合无法整理手牌（只认当前回合号，换回合自动解除）
            wukuangNoArrange: g.wukuangTurn !== undefined
                && g.wukuangTurn === (state.turnSerial ?? 0),
            // 排异（界钟会）/ 称象（界曹冲）：阶段状态与加成
            paiyiUsesPhase: g.paiyiUsesPhase,
            paiyiLimitPhase: g.paiyiLimitPhase,
            // 怀异（界公孙渊）：本阶段已发动次数
            huaiyiUsesPhase: g.huaiyiUsesPhase,
            chengxiangBonus: g.chengxiangBonus,
            // 镇胆（闪赵云）/ 宽释（阚泽）：本轮状态与施加者（轮 = roundSerial）
            basicUsedThisRound: g.basicUsedRound === (state.roundSerial ?? 0)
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
            // 镇御（谋朱然）「本轮」失效：写入侧用 currentRound = roundSerial，读取必须同口径
            zhenyuDisabled: g.zhenyuUsedName !== undefined
                && g.zhenyuUsedRound === (state.roundSerial ?? 0),
            // 点盏（族荀采）/ 三恇（族荀谌）：本轮已使用过的花色 / 类别（技能标注用，跨轮自动清空）
            dianzhanSuits: g.dianzhanRound === (state.roundSerial ?? 0) ? (g.dianzhanSuits ?? []) : [],
            sankuangCategories: g.sankuangRound === (state.roundSerial ?? 0)
                ? (g.sankuangCategories ?? []) : [],
            // 扩展技能标注：限次 / 已用类别 / 已用花色等追踪状态
            usedCardCategories: (g.usedCardCategories ?? []) as CardCategory[],
            taoluanNames: g.zhangrangTaoluanNames ?? [],
            taoluanSuitsThisTurn,
            shixiRecords: g.shixiRecords ?? [],
            mingdianNamesThisRound: g.mingdianRound === annoRound ? (g.mingdianNames ?? []) : [],
            zunjianSuitsThisPhase: (g.zunjianSuitsPhase ?? []) as CardSuit[],
            jianzhuanUsedOptions: g.jianzhuanPhaseKey === annoPhaseKey
                ? (g.jianzhuanUsedOptions ?? []) : [],
            jianzhuanRemovedOptions: g.jianzhuanRemovedOptions ?? [],
            danshouItems: g.danshouItems ?? [],
            zhongyunHpUsed: g.zhongyunHpTurn === state.turnSerial,
            zhongyunHandUsed: g.zhongyunHandTurn === state.turnSerial,
            jixiangNamesThisTurn: g.jixiangTurn === state.turnSerial ? (g.jixiangNames ?? []) : [],
            yuanlvNamesThisRound: g.yuanlvRound === annoRound ? (g.yuanlvNames ?? []) : [],
            shijiNamesThisRound: g.shijiRound === annoRound ? (g.shijiNames ?? []) : [],
            xiangfuUsedThisTurn: g.xiangfuTurn === state.turnSerial ? (g.xiangfuUsed ?? []) : [],
            jianlouSubtypesThisTurn: g.jianlouTurn === state.turnSerial ? (g.jianlouSubtypes ?? []) : [],
            bixinDeclaredCounts: (g.bixinDeclaredCounts ?? {}) as Record<string, number>,
            bixinStage: g.zhangzhi_bixin_stage ?? 0,
        }
    })

    const bloodyViews = buildBloodyViewsFor(state, myFaction)
    return {
        variant: state.variant,
        phase: state.phase,
        mode: state.mode,
        oddityMode: state.oddityMode,
        poolVersion: state.poolVersion,
        weaponEnhance: state.weaponEnhance === true,
        landlordPick: state.landlordPick,
        landlordHumanSide: state.landlordHumanSide,
        pairPick: state.pairPick,
        pairHumanSide: state.pairHumanSide,
        fourDraft: state.fourDraft,
        fourHumanSide: state.fourHumanSide,
        bloodyDraft: bloodyViews.bloodyDraft,
        bloodyHumanSide: state.bloodyHumanSide,
        bloodyBattle: bloodyViews.bloodyBattle,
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
        roundSerial: state.roundSerial,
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
            negateCount: state.negateWindow.negateCount ?? 0,
            lunshiEligible: state.negateWindow.lunshiEligible,
        } : undefined,
        roundState: state.roundState,
        harvestPool: state.harvestPool,
        delayedPindianPairs: (state.delayedPindians ?? []).map(p => ({
            initiatorIndex: p.initiatorIndex,
            opponentIndex: p.opponentIndex,
            skillName: p.skillName,
        })),
        // 单机/热座的对局日志就是本机内存里的完整记录，不截断；
        // 界面只负责按需渲染最近若干条，早先的日志仍可展开查看
        matchId: state.matchId,
        log: state.log.filter(e => !e.privateTo || e.privateTo === myPlayerId),
        fx: state.fx,
    }
}

/**
 * 添加日志条目
 * structured 用于已经知道事件语义的生产者；缺省时由写入边界从文案补全。
 */
export function addLog(state: GameState, text: string, structured?: LogMeta, privateTo?: string): void {
    const seq = (state.logSeq ?? 0) + 1
    state.logSeq = seq
    // 生产者给的字段优先，推断只用来补齐（flags / 技能名等）。
    // 反过来会让「已知座位」的日志丢掉关键事件标记，而那正是复盘要用的。
    const inferred = inferLogMeta(state, text)
    const round = state.roundState?.roundNumber
    // 回合号由写入边界统一补：战略层判断「本回合队友打过谁」需要它，
    // 否则暖二连/冷四连的第二个出手者拿不到接力信息。
    const meta = (inferred || structured) ? { ...inferred, round, ...structured } : undefined
    state.log.push({
        timestamp: Date.now(), text, seq, matchId: state.matchId, meta,
        ...(privateTo ? { privateTo } : {}),
    })
    if (meta) recordSkillMeta(state, meta)
    // 技能真正发动（非“可发动”询问、非结算明细）也进入「最近行动」动作流
    if (meta?.skillName && meta.actorSeat !== undefined && !meta.skillDetail
        && !meta.flags?.includes('awaken')) {
        addFx(state, {
            kind: 'skill',
            actor: meta.actorSeat,
            targets: meta.targetSeats ?? [],
            skillName: meta.skillName,
            ...(meta.transformCardName ? { transformCardName: meta.transformCardName } : {}),
        })
    }
    // 觉醒：此前只打了 awakening 标记、没有对应的动作流事件（skill 分支又显式排除了 awaken）。
    // 只认「觉醒！」/「觉醒：」这类完成结算的日志，避免把「满足觉醒条件」提前记成已觉醒。
    if (meta?.flags?.includes('awaken') && meta.actorSeat !== undefined
        && /觉醒[！!：:]/.test(text)) {
        addFx(state, {
            kind: 'awaken',
            actor: meta.actorSeat,
            targets: meta.targetSeats ?? [],
            ...(meta.skillName ? { skillName: meta.skillName } : {}),
        })
    }
    // 判定翻牌与阶段跳过是「最近行动」此前完全没收录的两类动作：
    // 日志写入边界统一解析纯翻牌行 / 实际生效的跳过行，避免各武将分支各自漏记。
    const judgeFx = parseJudgeLogFx(state, text)
    if (judgeFx) {
        addFx(state, {
            kind: 'judge',
            ...(judgeFx.actorSeat !== undefined ? { actor: judgeFx.actorSeat } : {}),
            ...(judgeFx.judgeName ? { judgeName: judgeFx.judgeName } : {}),
            ...(judgeFx.judgeCardName ? { judgeCardName: judgeFx.judgeCardName } : {}),
        })
    }
    const phaseFx = parsePhaseSkipLog(state, text)
    if (phaseFx) {
        addFx(state, {
            kind: 'phase_skip',
            actor: phaseFx.actorSeat,
            phases: phaseFx.phases,
            ...(phaseFx.reason ? { reason: phaseFx.reason } : {}),
        })
    }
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
 * 当前操作玩家是否控制此武将。
 * 同阵营即同一操作方：斗地主两名农民各有独立 playerId，但仍由同一侧统一操作。
 */
export function controlsGeneral(
    state: GameState,
    playerId: string,
    general: { playerId: string; faction: Faction } | null | undefined,
): boolean {
    if (!general) return false
    if (general.playerId === playerId) return true
    const ownFaction = state.players[playerId]?.faction
    return !!ownFaction && general.faction === ownFaction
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
    allGenerals: ReadonlyArray<{ alive: boolean; wenjiShadow?: boolean; diaohuShadow?: boolean }>
): number {
    // 问计（SP刘琦）/ 调虎离山的「隐身」不计入座次：既不算在距离里，也够不到别人
    const aliveSeats = allGenerals.filter((g) => g.alive && !g.wenjiShadow && !g.diaohuShadow)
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
    /** 万年公主【枕戈】：该角色已累计获得的攻击范围加成（至多 +5） */
    wannianZhengeRange?: number
    qimouDistanceReduce?: number
    /** 飏驹（闪马超）：本回合已对其他角色使用牌的张数，用于距离 -1 */
    yangjuUsed?: number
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
    /** 横野（谋吕蒙）：攻击范围加值（本局累加） */
    lvmengMouHengyeRange?: number
    /** 坐瞻（闪诸葛诞）：坐瞻角色的座位 */
    zuozhanSeats?: number[]
    /** 阑干（闪诸葛诞）：已因阑干减少的攻击范围 */
    langanPenalty?: number
    /** 保京（谋公孙瓒）：本角色的攻击范围增减值（-1/+1） */
    baojingMod?: number
    /** 神速（SP夏侯渊）：额外回合内使用牌无距离限制 */
    shensuNoRange?: boolean
    /** 魅步（孙鲁育）：本阶段计算与这个座位的距离视为 1 */
    meibuSeat?: number
    /** 勤国（吕岱）：本回合攻击范围加值 */
    qinguoRangeBonus?: number
    /** 伺攻（霍峻）：技能限制次数累计加值 */
    huojunBonus?: number
    /** 伺攻（霍峻）：攻击范围累计加值 */
    huojunRangeBonus?: number
    /** 伺攻（霍峻）：出牌阶段【杀】限制次数累计加值 */
    huojunSlashBonus?: number
}

/**
 * 计算攻击范围
 * 实际攻击范围 = 武器攻击范围（默认1）- 出击方-1马加成 - 马术技能 + 防守方+1马加成 + 镇卫技能
 */
/**
 * 同裳（向宠）：本轮共享装备的伙伴（双向 + 存活校验）。
 * 向宠本人读自己记下的 `tongshangPartner`；伙伴一侧反查本轮指定了自己的向宠
 * （每轮开始 maybeTongshangRoundStart 会重写 / 清空，上一轮的残留不会带进下一轮）。
 */
function tongshangPartnerOf(g: RangeSubject, all: RangeSubject[]): RangeSubject | undefined {
    if (!g.alive) return undefined
    const gp = g as { tongshangPartner?: number }
    if (generalHasSkill(g, 'xiangchong_tongshang') && typeof gp.tongshangPartner === 'number') {
        const p = all[gp.tongshangPartner]
        return p && p !== g && p.alive ? p : undefined
    }
    const idx = all.indexOf(g)
    if (idx < 0) return undefined
    return all.find((x) => x !== g && x.alive
        && generalHasSkill(x, 'xiangchong_tongshang')
        && (x as { tongshangPartner?: number }).tongshangPartner === idx)
}

/**
 * 场上点数为 K 的牌数（六龙骖驾的 X）。
 * 「场上」按装备区与判定区计；扣置在装备牌下的牌不算场上的牌。
 */
export function countLiulongKings(allGenerals: RangeSubject[]): number {
    let n = 0
    for (const g of allGenerals) {
        if (!g.alive) continue
        for (const card of Object.values(g.equip ?? {})) {
            if (card && card.value === 13) n += 1
        }
        for (const card of (g as { judgeZone?: Card[] }).judgeZone ?? []) {
            if (card.value === 13) n += 1
        }
    }
    return n
}

/**
 * 与攻击范围相关的技能位。
 *
 * 一次 `getAttackRange` 原本要对同一个 attacker 连问十几次「有没有这个技能」，而距离又要对
 * 每个候选目标各算一遍：剖面里 `getAttackRange` 6% 自耗时之外，还带出一大串 `generalHasSkill`。
 * 技能来源没变过的角色（全池绝大多数）这几项的答案只取决于 generalId，所以按 generalId
 * 判成一组位存起来，之后每条距离只查一次。
 */
const RB_MASHU = 1 << 0
const RB_YANGJU = 1 << 1
const RB_QIANJU = 1 << 2
const RB_TUNTIAN = 1 << 3
const RB_ZHUIJI = 1 << 4
const RB_SHANDUAN = 1 << 5
const RB_ZHENQIAO = 1 << 6
const RB_ZUOZHAN = 1 << 7
const RB_JIAODI = 1 << 8
const RB_WENPIN = 1 << 9

const RANGE_SKILL_BITS: ReadonlyArray<readonly [string, number]> = [
    ['machao_mashu', RB_MASHU],
    ['pangde_mashu', RB_MASHU],
    ['madai_mashu', RB_MASHU],
    ['machao_shan_yangju', RB_YANGJU],
    ['caoxiu_qianju', RB_QIANJU],
    ['dengai_tuntian', RB_TUNTIAN],
    ['machao_sp_zhuiji', RB_ZHUIJI],
    ['zhouchu_shanduan', RB_SHANDUAN],
    ['liubei_shan_zhenqiao', RB_ZHENQIAO],
    ['zhugedan_shan_zuozhan', RB_ZUOZHAN],
    ['gongsunzan_mou_jiaodi', RB_JIAODI],
    ['wenpin_zhenwei', RB_WENPIN],
]

const rangeBitsCache = new Map<string, number>()

function rangeSkillBits(g: RangeSubject): number {
    // 失去/获得/临时技能或义绝标记一变，答案就不再只取决于 generalId
    const changed = g.yijueNoSkillTurn !== undefined
        || (g.lostSkills !== undefined && g.lostSkills.length > 0)
        || (g.acquiredSkills !== undefined && g.acquiredSkills.length > 0)
        || (g.tempSkills !== undefined && g.tempSkills.length > 0)
    if (!changed) {
        const hit = rangeBitsCache.get(g.generalId)
        if (hit !== undefined) return hit
    }
    let bits = 0
    for (const [id, bit] of RANGE_SKILL_BITS) {
        if (hasSkillOnGeneral(g, id)) bits |= bit
    }
    if (!changed) rangeBitsCache.set(g.generalId, bits)
    return bits
}

export function getAttackRange(
    attacker: RangeSubject,
    target: RangeSubject,
    allGenerals: RangeSubject[]
): { inRange: boolean; distance: number; baseDistance: number; range: number; modifiers: DistanceModifier[] } {
    // 伏匿（张任）：攻击范围始终为 0；有【影】进入弃牌堆后本回合无距离限制
    if ((attacker as { generalId?: string }).generalId === 'zhangren') {
        const baseDist = getSeatDistance(attacker, target, allGenerals)
        if ((attacker as { funiRangeActive?: boolean }).funiRangeActive) {
            return { inRange: true, distance: 0, baseDistance: baseDist, range: 999, modifiers: [] }
        }
        return { inRange: false, distance: baseDist, baseDistance: baseDist, range: 0, modifiers: [] }
    }
    const bits = rangeSkillBits(attacker)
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
    // 避乱（士燮）：其他角色本回合计算与士燮的距离+1
    if ((target as { shixieBiliActive?: boolean }).shixieBiliActive) apply('避乱', 1)
    // 势敌（星黄忠）：回合内与其他角色距离-1；回合外其他角色与其距离+1
    if (hasSkillOnGeneral(attacker as never, 'huangzhong_xing_shidi') && (attacker as never as { huangzhongXingOwnTurn?: boolean }).huangzhongXingOwnTurn) {
        apply('势敌', -1)
    }
    if (hasSkillOnGeneral(target as never, 'huangzhong_xing_shidi') && !(target as never as { huangzhongXingOwnTurn?: boolean }).huangzhongXingOwnTurn) {
        apply('势敌', 1)
    }

    // 马术技能：马超/庞德/马岱/转马超 → 攻击其他角色距离-1
    if ((bits & RB_MASHU) !== 0) apply('马术', -1)

    // 飏驹（闪马超）：本回合每对其他角色使用一张牌，与其他角色的距离 -1
    if ((bits & RB_YANGJU) !== 0 && (attacker.yangjuUsed ?? 0) > 0) {
        apply('飏驹', -Math.min(attacker.yangjuUsed ?? 0, effectiveDist))
    }

    // 镇卫（文聘 / 文聘-竞）：对方计算与己方其他角色距离+1
    const wenpinAlly = attacker.faction !== target.faction
        ? allGenerals.find(g =>
            g.alive && g !== target && g.faction === target.faction
            && (rangeSkillBits(g) & RB_WENPIN) !== 0
        )
        : undefined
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

    
    // 魅步（孙鲁育）：弃的牌不为【杀】或黑色锦囊时，目标本阶段计算与她的距离视为1
    if (attacker.meibuSeat !== undefined
        && allGenerals.indexOf(target) === attacker.meibuSeat
        && effectiveDist > 1) {
        apply('魅步', 1 - effectiveDist)
    }

    // 龙烬（界赵云）：觉醒后的五个回合内，计算与其他角色的距离视为1
    if ((attacker.longjinTurnsLeft ?? 0) > 0 && effectiveDist > 1) {
        apply('龙烬', 1 - effectiveDist)
    }

    // 狩虎（凌烈）：本回合计算与目标角色的距离+1
    if ((attacker as any).linglieShouhuDistTargets?.some((d: { idx: number }) => d.idx === allGenerals.indexOf(target))) {
        apply('狩虎', 1)
    }

    // 千驹（曹休）：计算与其他角色的距离-X（X为已损失的体力值）
    if ((bits & RB_QIANJU) !== 0) {
        apply('千驹', -Math.min(Math.max(0, attacker.maxHp - attacker.hp), effectiveDist))
    }

    // 六龙骖驾（宝物，锁定）：X = 所有角色场上点数为 K 的牌数（同裳：共享伙伴的宝物）
    // 只在真的有人戴这件宝物时才数：全场的 K 点扫描是 O(人数 × 装备数)，
    // 而绝大多数距离计算与它无关（剖面里它是 getAttackRange 里的第二大开销）
    const attackerLiulong = attacker.equip.treasure?.name === EquipmentCardName.LIULONG_CANJIA
        || attackerPartner?.equip.treasure?.name === EquipmentCardName.LIULONG_CANJIA
    const targetLiulong = target.equip.treasure?.name === EquipmentCardName.LIULONG_CANJIA
        || targetPartner?.equip.treasure?.name === EquipmentCardName.LIULONG_CANJIA
    if (attackerLiulong || targetLiulong) {
        const liulongX = countLiulongKings(allGenerals)
        if (liulongX > 0) {
            if (attackerLiulong) apply('六龙骖驾', -Math.min(liulongX, effectiveDist))
            if (targetLiulong) apply('目标六龙骖驾', liulongX)
        }
    }

    // 屯田（界邓艾）：计算与其他角色的距离-X（X为“田”的数量）
    if ((bits & RB_TUNTIAN) !== 0) {
        apply('屯田', -Math.min(attacker.generalPile?.length ?? 0, effectiveDist))
    }

    // 追击（SP马超）：与体力值不大于你的角色计算距离视为1
    if ((bits & RB_ZHUIJI) !== 0 && target.hp <= attacker.hp && effectiveDist > 1) {
        apply('追击', 1 - effectiveDist)
    }

    // 弓骑（韩当）：本阶段攻击范围无限
    if (attacker.infiniteRangePhase) {
        return { inRange: true, distance: effectiveDist, baseDistance: baseDist, range: 999, modifiers }
    }

    // 神速（SP夏侯渊）：额外回合内使用牌无距离限制
    if (attacker.shensuNoRange) {
        return { inRange: true, distance: effectiveDist, baseDistance: baseDist, range: 999, modifiers }
    }

    // 同裳（向宠）：共享武器，攻击范围取双方武器的较大者
    const ownWeaponRange = Math.max(0,
        (attacker.equip.weapon?.attackRange ?? 1) + (attacker.dufengBonus ?? 0)
        + (attacker.shizeBonus ?? 0))
    const weaponRange = Math.max(ownWeaponRange, attackerPartner?.equip.weapon?.attackRange ?? 0)

    // 善断（周处）：本阶段攻击范围基数改为分配的数值（武器范围更大时取其大者）
    const shanduanRange = (bits & RB_SHANDUAN) !== 0
        && typeof attacker.shanduanRange === 'number'
        ? attacker.shanduanRange : 0

    // 怀远（羊祜）：攻击范围+X（永久加值）
    const huaiyuanRange = attacker.huaiyuanRange ?? 0
    // 振鞘①（闪刘备）：攻击范围 +1
    const zhenqiaoRange = (bits & RB_ZHENQIAO) !== 0 ? 1 : 0
    // 坐瞻（闪诸葛诞）：攻击范围 +X（坐瞻角色当前体力值的最大者，至多5）；阑干每选一项再 -1
    const zuozhanSeats = attacker.zuozhanSeats ?? []
    const zuozhanRange = (bits & RB_ZUOZHAN) !== 0 && zuozhanSeats.length > 0
        ? Math.min(5, Math.max(0, ...zuozhanSeats.map((i) => allGenerals[i]?.hp ?? 0)))
        : 0
    const langanPenalty = attacker.langanPenalty ?? 0
    // 剿狄（谋公孙瓒）：攻击范围为体力值数（武器、坐骑以外的加值仍照常叠加）
    const jiaodiRange = (bits & RB_JIAODI) !== 0 ? Math.max(1, attacker.hp) : 0
    // 保京（谋公孙瓒）：攻击范围 ±1（施加在被调整的角色身上）
    const baojingRange = attacker.baojingMod ?? 0
    // 骑射②（星黄忠）：攻击范围+X（X为装备区里的牌数）
    const qisheRange = hasSkillOnGeneral(attacker as never, 'huangzhong_xing_qishe')
        ? resolveSkillX(undefined, attacker as never, 'huangzhong_xing_qishe', 'x',
            Object.values(attacker.equip ?? {}).filter(Boolean).length) : 0

    const qinguoRange = attacker.qinguoRangeBonus ?? 0
    const huojunRange = attacker.huojunRangeBonus ?? attacker.huojunBonus ?? 0
    const ningzhunRange = (attacker as any).linglieNingzhunRange ?? 0
    const hengyeRange = hasSkillOnGeneral(attacker, 'lvmeng_mou_hengye') ? (attacker.lvmengMouHengyeRange ?? 0) : 0
    // 枕戈（万年公主）：被选择过的角色攻击范围累计 +1（至多 +5），永久生效
    const zhengeRange = attacker.wannianZhengeRange ?? 0
    let baseRange = jiaodiRange > 0
        ? Math.max(1, jiaodiRange + huaiyuanRange + zhenqiaoRange + zuozhanRange - langanPenalty + baojingRange + qinguoRange + huojunRange + ningzhunRange + hengyeRange + qisheRange + zhengeRange)
        : Math.max(1, Math.max(weaponRange, shanduanRange)
            + huaiyuanRange + zhenqiaoRange + zuozhanRange - langanPenalty + baojingRange + qinguoRange + huojunRange + ningzhunRange + hengyeRange + qisheRange + zhengeRange)
    // 奋剑（族陈泰）：本回合攻击范围-1（至多减至0），允许低于通常的 1 点下限
    baseRange = Math.max(0, baseRange - (attacker.fenjianRangePenalty ?? 0))
    // 诏缚（界孙休主公技·锁定技）：拥有者距离为1的角色视为在其他吴势力角色的攻击范围内
    const zhaofuOwner = allGenerals.find(g => g.alive && g !== attacker && generalHasSkill(g, 'sunxiu_jie_zhaofu'))
    if (zhaofuOwner && ((attacker as any).kingdomOverride ?? getGeneralById(attacker.generalId)?.kingdom ?? 'qun') === 'wu') {
        const zhaofuNear = getSeatDistance(zhaofuOwner, target, allGenerals) === 1
        if (zhaofuNear) {
            const zhaofuRange = Math.max(baseRange, effectiveDist)
            modifiers.push({ label: '诏缚', value: zhaofuRange - baseRange })
            return {
                inRange: true,
                distance: effectiveDist,
                baseDistance: baseDist,
                range: zhaofuRange,
                modifiers,
            }
        }
    }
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
export function getHandLimit(general: GeneralInstance, allGenerals?: GeneralInstance[]): number {
    // 怀兵（SP刘封）：本回合弃牌阶段的手牌上限「改为」红色牌数量
    if (general.huaibingCount !== undefined) return Math.max(0, general.huaibingCount)
    // 亢锐（SP张翼）：本回合造成伤害后手牌上限为0
    if (general.kangruiHandLimitZero) return 0
    let delta = general.handLimitDelta ?? 0
    // 血裔（界袁绍主公技·锁定技）：每有一个其他群势力角色，手牌上限+2
    if (allGenerals && hasSkillOnGeneral(general, 'yuanshao_jie_xueyi')) {
        delta += 2 * allGenerals.filter(g => g.alive && g !== general
            && (g.kingdomOverride ?? getGeneralById(g.generalId)?.kingdom ?? 'qun') === 'qun').length
    }
    // 整兵（闪张辽）：重铸【杀】累计获得的手牌上限
    if (hasSkillOnGeneral(general, 'zhangliao_shan_zhengbing')) delta += general.zhengbinHandLimit ?? 0
    // 称象（数曹冲）：你的手牌上限 +2
    if (hasSkillOnGeneral(general, 'caochong_shu_chengxiang')) delta += 2
    // 骑射②（星黄忠）：你的手牌上限+X（X 为装备区内的牌数）
    if (hasSkillOnGeneral(general, 'huangzhong_xing_qishe')) {
        delta += resolveSkillX(undefined, general, 'huangzhong_xing_qishe', 'x',
            Object.values(general.equip ?? {}).filter(Boolean).length)
    }
    // 佐军（谋沮授）：被标记的牌不计入手牌上限
    delta += general.hand.filter(c => c.zuojunTagged).length
    // 黠慧①（董白）：黑色牌不计入手牌上限
    if (hasSkillOnGeneral(general, 'dongbai_xiahui')) {
        delta += general.hand.filter(c => c.suit === CardSuit.SPADE || c.suit === CardSuit.CLUB).length
    }
    // 隽谋·阴（谋陆逊）：发动时选定的手牌不计入手牌上限（后续摸到的同色牌仍计入）
    const lxIds = general.luxunMouJunmouNoLimitCardIds ?? []
    if (lxIds.length > 0) {
        delta += general.hand.filter(c => lxIds.includes(c.id)).length
    }
    // 羽化①（诸葛果）：非基本牌不计入手牌上限
    if (hasSkillOnGeneral(general, 'zhugeguo_yuhua')) {
        delta += general.hand.filter(c => c.category !== CardCategory.BASIC).length
    }
    // 黠慧②（董白）：他人拿到的“黠慧”黑牌在体力值减少前连弃置都不允许，
    // 所以也不能计入弃牌阶段的超量要求 —— 否则会出现「必须弃、又不许弃」的死锁。
    delta += general.hand.filter(c => c.xiahuiTagged && general.hp >= (c.xiahuiHp ?? 0)).length
    // 锦帆（星甘宁）：“铃”在引擎里仍留在 hand，但不属于手牌，不计入手牌上限
    delta += (general.lingCards ?? []).filter(c => general.hand.some(h => h.id === c.id)).length
    // 瞒天过海（董昭·妙略的衍生牌）：此牌不计入你的手牌上限
    delta += general.hand.filter(c => c.name === 'mantian_guohai').length
    // 永久上限修正（流矢/魄袭等）：不随回合清零
    delta -= general.handLimitPenalty ?? 0
    // 永久上限加值（精策②「你的手牌上限+1」，文本没有期限）：不随回合清零
    delta += general.permanentHandLimit ?? 0
    // 流矢②（曹性）：令当前回合角色本回合手牌上限-1（回合结束清零）
    delta -= general.liushiTurnPenalty ?? 0
    // 严教（张昌蒲）：未分组牌数大于 1 时本回合手牌上限-1（回合结束清零）
    delta -= general.zhangchangpuTurnPenalty ?? 0
    // 厉名（袁涣）：本回合手牌上限-1；选定的基本牌牌名不计入手牌上限
    delta -= general.yuanhuanLimingPenalty ?? 0
    const limingExempt = general.yuanhuanLimingExemptNames ?? []
    if (limingExempt.length > 0) {
        delta += general.hand.filter(c => c.category === CardCategory.BASIC && limingExempt.includes(String(c.name))).length
    }
    // 破降（傅佥）：以此法获得的牌本回合不计入手牌上限
    const pojiangIds = general.fuqianPojianDrawIds ?? []
    if (pojiangIds.length > 0) {
        delta += general.hand.filter(c => pojiangIds.includes(c.id)).length
    }
    // 巨贾（糜竺）：手牌上限+X（X 为体力上限）
    if (hasSkillOnGeneral(general, 'mizhu_jujia')) delta += resolveSkillX(undefined, general, 'mizhu_jujia', 'x', general.maxHp)
    // 绝境（神赵云）：手牌上限+2
    if (hasSkillOnGeneral(general, 'zhaoyun_shen_juejing')) delta += 2
    // 明鉴（曹叡）：其下个回合手牌上限+1
    if (general.mingjianBonus) delta += 1
    // 惠民（界曹节）：手牌上限+X，至其下个回合开始（回合开始时清零）
    if (hasSkillOnGeneral(general, 'caojie_jie_huimin')) delta += general.caojieJieHuiminBonus ?? 0
    // 和煦（董予安）：每有一个类别的非伤害牌，手牌上限+1（最多 3 个类别）
    if (hasSkillOnGeneral(general, 'dongyuan_hexu')) {
        const cats = new Set<string>()
        const areaCards = [
            ...general.hand,
            ...Object.values(general.equip).filter((c): c is Card => !!c),
        ]
        for (const c of areaCards) {
            if (isNonDamageCardForHexu(c)) cats.add(String(c.category))
        }
        delta += Math.min(3, cats.size)
    }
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
    // 横野④（谋吕蒙）：手牌上限 +X（本局累加，最多+3）
    if (hasSkillOnGeneral(general, 'lvmeng_mou_hengye')) delta += general.lvmengMouHengyeHandLimit ?? 0
    // 润微（陆郁生）：本阶段手牌上限±1
    delta += general.runweiDelta ?? 0
    // 平襄（神姜维）：本局游戏手牌上限改为体力上限
    if (general.shenjiangweiHandLimitMaxHp) return Math.max(0, general.maxHp + delta)
    // 急攻（郭图逢纪）：本回合手牌上限等于本阶段造成的伤害值
    if (general.jigongActive) return Math.max(0, (general.damageDealtThisTurn ?? 0) + delta)
    if (general.handLimitOverride !== undefined) {
        return Math.max(0, general.handLimitOverride + delta)
    }
    // 不屈（周泰）：武将牌上有“创”时，手牌上限等于“创”数
    if (hasSkillOnGeneral(general, 'zhoutai_buqu') && (general.generalPile?.length ?? 0) > 0) {
        return Math.max(0, (general.generalPile?.length ?? 0) + delta)
    }
    // 英姿（界周瑜）：弃牌阶段改为把手牌调整至三张（不再按体力/体力上限计）
    // 神威②（吕玲绮）：你的手牌上限+2
    if (hasSkillOnGeneral(general, 'lvlingqi_shenwei')) delta += 2
    let limit = hasSkillOnGeneral(general, 'zhouyu_jie_yingzi')
        ? 3
        : hasSkillOnGeneral(general, 'dongzhuo_xing_zhenbian')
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
    // 邀作（谋陈琳）：以此法获得的牌不计入手牌上限
    if (hasSkillOnGeneral(general, 'chenlin_mou_yaozuo') && (general.chenlinMouYaozuoFreeHandIds?.length ?? 0) > 0) {
        const freeIds = general.chenlinMouYaozuoFreeHandIds!
        limit += general.hand.filter(c => freeIds.includes(c.id)).length
    }
    // 宏策（谋庞统）：以此法摸到的牌不计入手牌上限
    limit += general.hand.filter(c => c.pangtongMouNoHandLimit).length
    // 宜室（夏侯徽）：以此法摸到的红牌本回合不计入手牌上限
    const yishiFreeIds = general.xiahouhuiYishiNoHandLimitIds ?? []
    if (yishiFreeIds.length > 0) limit += general.hand.filter(c => yishiFreeIds.includes(c.id)).length
    return Math.max(0, limit + delta)
}

/**
 * 缮垣（张特）：手牌中指定类别的牌是否为「最多」（数量 > 0 且不少于另外两类）。
 * 类别按基本牌 / 锦囊牌 / 装备牌三类统计；并列最多时三类都算满足。
 */
export function zhangteHasMostCategory(general: GeneralInstance, category: CardCategory): boolean {
    if (!hasSkillOnGeneral(general, 'zhangte_shanyuan')) return false
    const countOf = (cat: CardCategory) => general.hand.filter(c => c.category === cat).length
    const n = countOf(category)
    if (n <= 0) return false
    return [CardCategory.BASIC, CardCategory.TRICK, CardCategory.EQUIPMENT]
        .filter(cat => cat !== category)
        .every(cat => n >= countOf(cat))
}

/** 牌名是否为【杀】（含火杀/雷杀/冰杀/刺杀）；名单唯一来源在 card-utils */
export function isSlashLikeCard(card: Card): boolean {
    return isSlashName(card.name)
}

/** 和煦用：非伤害牌（杀类基本牌与直伤锦囊以外的牌） */
function isNonDamageCardForHexu(card: Card): boolean {
    if (isSlashLikeCard(card)) return false
    return !['duel', 'barbarians', 'arrows', 'fire_attack'].includes(String(card.name))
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

    // 血战到底：任一方累计阵亡 6 名武将即失败
    if (state.mode === GameMode.BLOODY_BATTLE) {
        const deaths = state.bloodyBattle?.deaths
        if ((deaths?.[Faction.COOL] ?? 0) >= 6) {
            return { over: true, winnerFaction: Faction.WARM, reason: '冷色方累计阵亡6名武将' }
        }
        if ((deaths?.[Faction.WARM] ?? 0) >= 6) {
            return { over: true, winnerFaction: Faction.COOL, reason: '暖色方累计阵亡6名武将' }
        }
        return { over: false }
    }

    // 4v4：任一方主公阵亡即结束，另一方获胜；造王击杀敌方忠臣可提前判胜
    if (state.mode === GameMode.FOUR_VS_FOUR) {
        if (state.fourZaowangWinFaction) {
            return { over: true, winnerFaction: state.fourZaowangWinFaction, reason: '造王：敌方忠臣被击杀' }
        }
        const warmLord = state.generals.find((g) => g.faction === Faction.WARM && g.seatRole === SeatRole.FOUR_LORD)
        const coolLord = state.generals.find((g) => g.faction === Faction.COOL && g.seatRole === SeatRole.FOUR_LORD)
        if (!warmLord?.alive) {
            return { over: true, winnerFaction: Faction.COOL, reason: '暖方主公阵亡' }
        }
        if (!coolLord?.alive) {
            return { over: true, winnerFaction: Faction.WARM, reason: '冷方主公阵亡' }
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


