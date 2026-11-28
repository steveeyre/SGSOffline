/**
 * 公共结算底座：失去牌、失去装备、回复体力，以及挂在这些时机上的技能触发。
 *
 * 响应表（responses/*）与 index.ts 都依赖这一层，所以它必须只依赖引擎的
 * 其它模块，不能再反向引用 game-actions 内的任何文件。
 */
import {
    GameState,
    GeneralInstance,
    Card,
    ResponseType,
    EquipSlot,
    EquipmentCardName,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getAttackRange, isSlashLikeCard } from '../game-state'
import { drawCards } from '../deck'
import { getGeneralById, getGeneralName } from '../generals'
import { recordHeal } from '../combat-stats'
import { generalHasSkill as hasSkill, isSkillSuppressedByWansha } from '../skill-state'
import { pendingCtx } from '../pending-context'
import { BasicCardName, CardCategory, CardSuit } from 'sgsoffline-shared'

// ─────────────────────────────────────────────────────────────
// 枭姬（孙尚香）：失去装备区牌时摸2张；他人回合改为询问
// ─────────────────────────────────────────────────────────────
export function triggerXiaoji(state: GameState, general: GeneralInstance): void {
    const isJieXiaoji = hasSkill(general, 'sunshangxiang_jie_xiaoji')
    if (!hasSkill(general, 'sunshangxiang_xiaoji') && !isJieXiaoji) return
    if (!general.alive) return
    if (state.deck.length === 0) return
    const skillId = isJieXiaoji ? 'sunshangxiang_jie_xiaoji' : 'sunshangxiang_xiaoji'
    if (!isJieXiaoji && state.activeGeneralIndex === state.generals.indexOf(general)) {
        const bonus = drawCards(state, 2)
        general.hand.push(...bonus)
        addLog(state, `【${getGeneralName(general)}】发动【枭姬】摸 ${bonus.length} 张牌`)
        return
    }
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId,
            skillName: '枭姬',
            description: isJieXiaoji
                ? '你失去了装备区里的一张牌，是否摸两张牌？'
                : '失去装备区里的牌，摸两张牌',
        },
    })
}

/**
 * 屯田（界邓艾）：回合外失去牌后，或回合内弃置【杀】后判定，
 * 非♥则将判定牌置于武将牌上（“田”）
 * @param activeIdx 失去牌时的回合角色下标：动作跨越回合切换（弃牌阶段弃完直接进入下一回合）时，
 *                  必须用动作开始时的行动者判断“回合内/回合外”，不能用此刻的行动者
 */
export function checkTuntian(
    state: GameState,
    general: GeneralInstance,
    discardedCard?: Card,
    activeIdx: number = state.activeGeneralIndex,
): void {
    if (!general.alive || !hasSkill(general, 'dengai_tuntian')) return
    const guardIdx = state.generals.indexOf(general)
    // 回合内只有弃置【杀】才触发；回合外任意失去牌都触发
    if (activeIdx === guardIdx && !(discardedCard && isSlashLikeCard(discardedCard))) return
    if (state.deck.length === 0) return
    // 同一次失去牌可能同时被直接调用和差集检测命中，已在队列中就不再重复询问
    if (state.pendingResponseQueue.some(p => pendingCtx(p).skillId === 'dengai_tuntian'
        && p.targetGeneralIndex === guardIdx)) return
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'dengai_tuntian',
            skillName: '屯田',
            description: '进行判定，若结果不为♥，将判定牌置于武将牌上（田）',
        },
    })
}

/** 连营（界陆逊）：失去最后的手牌后，可令至多 X 名角色各摸一张牌（X 为此次失去的手牌数） */
export function triggerLianying(state: GameState, general: GeneralInstance, lostCount = 1): void {
    if (!general.alive || general.hand.length > 0) return
    // 死谏（势田丰）：失去最后一张手牌后
    maybeTianfengSijian(state, general)
    if (!hasSkill(general, 'luxun_jie_lianying')) return
    if (state.deck.length === 0) return
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive)
        .map(({ i }) => i)
    if (candidates.length === 0) return
    const maxTargets = Math.min(Math.max(1, lostCount), candidates.length)
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: state.generals.indexOf(general),
        context: {
            skillId: 'luxun_jie_lianying',
            skillName: '连营',
            description: `你失去了最后的手牌，可令至多${maxTargets}名角色各摸一张牌`,
            lianyingMax: maxTargets,
            targetSelectOnActivate: true,
            minTargets: 1,
            maxTargets,
            targetCandidates: candidates,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【连营】`)
}

/** 失去装备区的牌：清空装备栏，并在【白银狮子】离场时回复1点体力 */
export function clearEquipSlot(
    state: GameState,
    owner: GeneralInstance,
    slotName: string,
): Card | undefined {
    const slot = slotName as keyof GeneralInstance['equip']
    const card = owner.equip[slot]
    if (!card) return undefined
    delete owner.equip[slot]
    if (card.name === EquipmentCardName.SILVER_LION && owner.alive && owner.hp < owner.maxHp) {
        recoverHp(state, owner, 1)
        addLog(state, `【${getGeneralName(owner)}】失去【白银狮子】，回复1点体力`)
    }
    return card
}

/**
 * 从手牌或装备区移除一张牌但不放入弃牌堆（用于国色/断粮等放入判定区的场景）
 * 仍然触发枭姬
 */
export function detachCardFromHandOrEquip(
    state: GameState,
    general: GeneralInstance,
    cardId: string,
): Card | { error: string } {
    general.lostCardTurn = state.turnSerial
    const handIdx = general.hand.findIndex(c => c.id === cardId)
    if (handIdx >= 0) {
        const card = general.hand.splice(handIdx, 1)[0]
        checkTuntian(state, general, card)
        triggerLianying(state, general)
        return card
    }
    for (const slot of Object.values(EquipSlot)) {
        if (general.equip[slot]?.id === cardId) {
            // 奇才②（界黄月英）：其他角色弃置你装备区里的防具牌时，取消之
            if (slot === EquipSlot.ARMOR && hasSkill(general, 'huangyueying_qicai')
                && general.generalId === 'huangyueying_jie'
                && state.generals[state.activeGeneralIndex] !== general) {
                addLog(state, `【${getGeneralName(general)}】【奇才】取消了防具的弃置`)
                return { error: '【奇才】取消了防具的弃置' }
            }
            const card = general.equip[slot]!
            clearEquipSlot(state, general, slot)
            triggerXiaoji(state, general)
            checkTuntian(state, general)
            return card
        }
    }
    return { error: '找不到该牌' }
}

/**
 * 回复体力：统一入口。燃己（谋姜维）在杀死角色前不能回复体力，
 * 桃园结义、青囊、濒死求桃、先辅等所有治疗都走这里。返回实际回复量。
 */
export function recoverHp(state: GameState, target: GeneralInstance | null | undefined, amount: number): number {
    if (!target || amount <= 0) return 0
    if (target.noRecoverUntilKill) {
        addLog(state, `【${getGeneralName(target)}】【燃己】杀死角色前不能回复体力，治疗无效`)
        return 0
    }
    const before = target.hp
    target.hp = Math.min(target.maxHp, target.hp + amount)
    const healed = target.hp - before
    recordHeal(state, target, healed)
    return healed
}

/**
 * 「这名角色现在有没有这个技能」的唯一实现。（含失去技能与义绝失效）
 * 本文件内直接叫 hasSkill，对外保留同名导出；不要在这里再包一层转发函数。
 */
export { hasSkill }

/**
 * 死谏（势田丰）：失去最后一张手牌后 / 进入濒死状态时，每回合限两次。
 * 选项 1 标记一名其他角色；选项 2 令当前回合角色摸两张牌；
 * 此时没有角色濒死则可以“背水”：同时选择所有选项，然后失去X点体力（X为已发动背水的次数+1）。
 */
export function maybeTianfengSijian(state: GameState, general: GeneralInstance): void {
    if (!general.alive || !hasSkill(general, 'tianfeng_shi_sijian')) return
    if (isSkillSuppressedByWansha(state, general)) return
    const turn = state.turnSerial ?? 0
    if (general.sijianTurn !== turn) {
        general.sijianTurn = turn
        general.sijianUsed = 0
    }
    if ((general.sijianUsed ?? 0) >= 2) return
    const selfIdx = state.generals.indexOf(general)
    if (state.pendingResponseQueue.some(p => p.type === ResponseType.SKILL_ACTIVATE_CONFIRM
        && p.targetGeneralIndex === selfIdx && pendingCtx(p).skillId === 'tianfeng_shi_sijian')) return
    const canBeishui = !state.generals.some(g => g.alive && g.hp <= 0)
    const options = [
        { action: 'opt1', label: '选择一名其他角色：其使用下一张牌后需弃置一张牌' },
        { action: 'opt2', label: '令当前回合角色摸两张牌' },
    ]
    if (canBeishui) {
        options.push({
            action: 'beishui',
            label: `背水：同时选择所有选项，然后失去${(general.sijianBeishuiCount ?? 0) + 1}点体力`,
        })
    }
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: selfIdx,
        context: {
            skillId: 'tianfeng_shi_sijian',
            skillName: '死谏',
            description: '选择一项',
            options,
            sijianCanBeishui: canBeishui,
        },
    })
    addLog(state, `【${getGeneralName(general)}】可发动【死谏】`)
}

// ── 通用工具：牌查找、区域判定、势力/座次、牌的保留价值 ──

/** 述志（界曹操）：被修改为限定技的技能是否已经用掉 */
export function isLimitedSkillSpent(general: GeneralInstance, skillId: string): boolean {
    return general.shuzhiLimited === skillId && general.usedLimitedSkills.includes(skillId)
}

/** 手牌数是否为全场唯一最多（骄恣） */
export function isUniqueHandMax(state: GameState, general: GeneralInstance): boolean {
    const mine = general.hand.length
    return state.generals.every((g) => !g.alive || g === general || g.hand.length < mine)
}

/**
 * 记录“本回合失去牌数”，供定品（势陈群）统计失去牌最多的角色。
 * 失去牌的入口很多（弃置、交给他人、被他人获得、使用），各处按需调用。
 */
export function noteCardLoss(state: GameState, general: GeneralInstance, count = 1): void {
    if (count <= 0 || !general) return
    const turn = state.turnSerial ?? 0
    if (general.cardLossTurn !== turn) {
        general.cardLossTurn = turn
        general.cardLossCount = 0
    }
    general.cardLossCount = (general.cardLossCount ?? 0) + count
}

/** 阶段键：回合序号 + 阶段（用于“每阶段限一次”） */
export function currentPhaseKey(state: GameState): string {
    // 出牌阶段要带上实例序号：殿军/贵相/观微会在同一回合再造一个出牌阶段，
    // 只按 turnSerial+turnPhase 取值会让「每阶段限一次」退化成「每回合限一次」。
    const base = `${state.turnSerial ?? 0}:${state.turnPhase}`
    return state.turnPhase === TurnPhase.ACTION ? `${base}:${state.actionPhaseSerial ?? 0}` : base
}

/** 轮次序号（每名存活角色各行动一次记为一轮） */
export function currentRound(state: GameState): number {
    return state.roundSerial ?? 0
}

/** 势力（魏/蜀/吴/群），可被“变更势力”改写 */
export function kingdomOf(general: GeneralInstance | undefined): string {
    if (!general) return 'qun'
    return general.kingdomOverride ?? getGeneralById(general.generalId)?.kingdom ?? 'qun'
}

/** 势力 id → 中文名。开局选势力、变更势力的提示文案共用这一份 */
export const KINGDOM_NAMES: Record<string, string> = { wei: '魏', shu: '蜀', wu: '吴', qun: '群' }

// ── 苟得（孟达）──────────────────────────────────────────────
/** 苟得的四项：与执行的位掩码对应 */
export const GOUDE_DRAW = 1

export const GOUDE_DISCARD_HAND = 2

/** 记录“同势力角色本回合执行过某项”，供回合结束时的【苟得】选择 */
export function markGoude(state: GameState, actor: GeneralInstance | null, bit: number): void {
    if (!actor) return
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, 'mengda_goude')) continue
        if (kingdomOf(owner) !== kingdomOf(actor)) continue
        if (owner.goudeTurn !== state.turnSerial) {
            owner.goudeTurn = state.turnSerial
            owner.goudeMask = 0
        }
        owner.goudeMask = (owner.goudeMask ?? 0) | bit
    }
}

/**
 * 奋激的兜底检测：手牌减少的入口太多（顺牌、拆牌、技能弃置……），
 * 这里用动作前后的手牌差集补齐，只处理“非本人回合被他人弄丢手牌”的情况。
 */
export const fenjiActiveLoss = new WeakMap<GameState, Map<number, number>>()

/** 登记本人“主动使用/弃置”造成的手牌减少；奋激只把其余失去算作被动 */
export function noteFenjiActiveLoss(state: GameState, general: GeneralInstance, count = 1): void {
    const idx = state.generals.indexOf(general)
    if (idx < 0) return
    const map = fenjiActiveLoss.get(state) ?? new Map<number, number>()
    map.set(idx, (map.get(idx) ?? 0) + count)
    fenjiActiveLoss.set(state, map)
}

// 手牌/装备通用操作工具

/**
 * 从手牌或装备区查找一张牌（不移除）
 * @returns 找到的 Card，或 undefined
 */
export function findCardInHandOrEquip(general: GeneralInstance, cardId: string): Card | undefined {
    const hand = general.hand.find(c => c.id === cardId)
    if (hand) return hand
    for (const slot of Object.values(EquipSlot)) {
        if (general.equip[slot]?.id === cardId) return general.equip[slot]!
    }
    return undefined
}

/** 在全场（弃牌堆/手牌/装备区）查找一张牌，用于回溯伤害来源的牌面花色 */
export function findCardAnywhere(state: GameState, cardId: string): Card | undefined {
    const inDiscard = state.discard.find(c => c.id === cardId)
    if (inDiscard) return inDiscard
    for (const general of state.generals) {
        const found = findCardInHandOrEquip(general, cardId)
        if (found) return found
    }
    return undefined
}

/** 目标区域（手牌 / 装备区 / 判定区）里是否有牌 */
export function hasCardInArea(general: GeneralInstance): boolean {
    return general.hand.length > 0
        || Object.values(general.equip).some(Boolean)
        || general.judgeZone.length > 0
}

/** 战神（吕布-竞）：是否已获得指定编号的效果 */
export function zhanshenEffect(general: GeneralInstance | null | undefined, effect: number): boolean {
    return !!general && hasSkill(general, 'lvbu_jing_zhanshen')
        && (general.zhanshenEffects ?? []).includes(effect)
}

/** 恪守（陆抗）：是否能凑出两张颜色相同的手牌 */
export function sameColorPairAvailable(general: GeneralInstance): boolean {
    const red = general.hand.filter(c => c.suit === CardSuit.HEART || c.suit === CardSuit.DIAMOND).length
    return red >= 2 || general.hand.length - red >= 2
}

// ── 忍戒 / 拜印 / 连破 / 极略（神司马懿）────────────────────────

/** 忍戒（神司马懿）：当前“忍”标记数量 */
export function renjieMarksOf(general: GeneralInstance): number {
    return general.renjieMarks ?? 0
}

/** 极略：移去 1 枚“忍”作为发动代价；不足时返回 false（不发动） */
export function spendRenjie(state: GameState, general: GeneralInstance): boolean {
    const marks = renjieMarksOf(general)
    if (marks <= 0) return false
    general.renjieMarks = marks - 1
    addLog(state, `【${getGeneralName(general)}】【极略】移去1枚“忍”（剩余${general.renjieMarks}枚）`)
    return true
}

/** 记录本回合使用过的基本牌（活墨：本回合用过的基本牌不能再被转化） */
export function indexOfGeneral(state: GameState, general: GeneralInstance): number {
    return state.generals.indexOf(general)
}

/**
 * 重置武将牌的统一入口。
 * 结营（神刘备）：拥有【结营】的角色即将重置时取消之，返回 false 表示重置被取消。
 */
export function tryResetChain(state: GameState, general: GeneralInstance, reason: string): boolean {
    if (!general.alive || !general.chained) return false
    if (hasSkill(general, 'liubei_shen_jieying')) {
        addLog(state, `【${getGeneralName(general)}】【结营】取消了武将牌的重置（${reason}）`)
        return false
    }
    general.chained = false
    general.jieyingBonus = false
    addLog(state, `【${getGeneralName(general)}】重置（${reason}）`)
    return true
}

/**
 * 视为使用的虚拟牌登记表。虚拟牌不进入手牌/装备/弃牌堆，dealDamage 用
 * findCardAnywhere 找不到它，会漏掉 didDamage 标记（谋溃、侵凌按“是否造成过伤害”结算都依赖它）。
 */
export const virtualCardRegistry = new Map<string, Card>()

/** 镇御（谋朱然）：本轮已用过同名牌且还没用同名牌的手牌解除失效 */
export function zhenyuBlockedReason(state: GameState, general: GeneralInstance): string | undefined {
    if (!general.alive || !hasSkill(general, 'zhuran_mou_zhenyu')) return '你没有此技能'
    if (general.zhenyuUsedName && general.zhenyuUsedRound === currentRound(state)) return '本轮已发动过【镇御】'
    if (!state.generals.some(g => g.alive && !g.chained)) return '没有未横置的角色'
    return undefined
}

/** 横置目标：优先未横置的敌人，其次其他角色，最后自己 */
export function pickZhenyuChainTarget(state: GameState, owner: GeneralInstance): GeneralInstance | undefined {
    const pool = state.generals.filter(g => g.alive && !g.chained)
    return [...pool].sort((a, b) => {
        const aFoe = a.faction !== owner.faction ? 1 : 0
        const bFoe = b.faction !== owner.faction ? 1 : 0
        return bFoe - aFoe || b.hand.length - a.hand.length
    })[0]
}

/** 镇御：记录本轮以此法使用的基本牌牌名 */
export function markZhenyuUsed(state: GameState, general: GeneralInstance, name: string): void {
    general.zhenyuUsedName = name
    general.zhenyuUsedRound = currentRound(state)
}

/** 使用手牌中与镇御记录相同的基本牌后，技能立即恢复 */
export function clearZhenyuOnHandBasic(general: GeneralInstance, name: string): void {
    if (!general.zhenyuUsedName) return
    if (general.zhenyuUsedName === name) general.zhenyuUsedName = undefined
}

/** 牌的类别名称（强识等技能日志用） */
export function cardCategoryLabel(category: CardCategory): string {
    return category === CardCategory.BASIC ? '基本牌'
        : category === CardCategory.TRICK ? '锦囊牌'
            : category === CardCategory.EQUIPMENT ? '装备牌' : '牌'
}

/** 手牌保留价值：越高越不想弃掉（弃牌 / 离魂交还等自动选牌共用） */
export function cardKeepValue(c: Card): number {
    if (c.name === BasicCardName.PEACH) return 100
    if (c.name === BasicCardName.DODGE) return 80
    if (c.name === BasicCardName.ATTACK || c.name === BasicCardName.FIRE_SLASH
        || c.name === BasicCardName.THUNDER_SLASH) return 70
    if (c.name === BasicCardName.WINE) return 55
    if (c.category === CardCategory.EQUIPMENT) return 50
    return 30
}

/** 自动挑选一张价值最低的手牌 */
export function lowValueCard(general: GeneralInstance, filter: (c: Card) => boolean = () => true): Card | undefined {
    return [...general.hand].filter(filter).sort((a, b) => cardKeepValue(a) - cardKeepValue(b))[0]
}

// ── 通用工具：牌查找、区域判定、势力/座次、牌的保留价值 ──

/**
 * 下面几个 exp* 是「新增武将技能」时期的临时前缀，本身不含语义（exp 不是 expansion）。
 * 读作普通工具函数即可：expAliveIdx=存活下标、expAttackRange=攻击范围、expCategoryName=牌类别名。
 * 新代码不要再加 exp 前缀；改名要连同 10 个文件的调用点一起改，留到技能实现搬家时统一处理。
 */

export function expAliveIdx(state: GameState, filter?: (g: GeneralInstance) => boolean): number[] {
    return state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && (!filter || filter(g)))
        .map(({ i }) => i)
}

export function expAttackRange(state: GameState, general: GeneralInstance): number {
    const other = state.generals.find((g) => g !== general) ?? general
    return getAttackRange(general, other, state.generals).range
}

/** 从 from 开始按座次排列（善刀的五谷丰登选牌顺序） */
export function seatOrderFrom(state: GameState, from: GeneralInstance, list: GeneralInstance[]): GeneralInstance[] {
    const n = state.generals.length
    const start = indexOfGeneral(state, from)
    return [...list].sort((a, b) =>
        ((indexOfGeneral(state, a) - start + n) % n) - ((indexOfGeneral(state, b) - start + n) % n))
}

// 族陈群 / 族陈泰（2026-11-13）

/** 同族：按武将名的姓氏判断，「族/界/SP/谋/竞/转/神」等前缀不计 */
export const CLAN_PREFIXES = ['族', '界', 'SP', '谋', '竞', '转', '神', '星', 'OL']

export function clanOf(general: GeneralInstance): string {
    let name = getGeneralById(general.generalId)?.name ?? ''
    for (const prefix of CLAN_PREFIXES) {
        if (name.startsWith(prefix)) {
            name = name.slice(prefix.length)
            break
        }
    }
    return name.slice(0, 1)
}

export function sameClan(a: GeneralInstance, b: GeneralInstance): boolean {
    const clan = clanOf(a)
    return clan.length > 0 && clan === clanOf(b)
}

// 族陆郁生 / 族陆景 / 族陆康（2026-11-13）

export function equipCardsOf(general: GeneralInstance): Card[] {
    return Object.values(general.equip).filter((c): c is Card => !!c)
}

// 族钟会 / 族钟毓 / 族钟繇（2026-11-14）

/** 三名族钟氏各自的【保族】技能 id */
export const BAOZU_SKILL_IDS = ['zhonghui_zu_baozu', 'zhongyu_zu_baozu', 'zhongyao_zu_baozu']

/** 角色当前拥有的【保族】技能 id（没有则 undefined） */
export function baozuSkillOf(general: GeneralInstance): string | undefined {
    return BAOZU_SKILL_IDS.find(id => hasSkill(general, id))
}

/** 止息 / 屯储：判断此牌能否使用。出牌前查询（legal-actions）与实际结算共用这一份判据 */
export function expansionCardUseBlocked(general: GeneralInstance, card?: Card): string | undefined {
    if (general.zhixiPhase || general.meibuZhixi) return '【止息】：本阶段不能再使用牌'
    if ((general.liangCards?.length ?? 0) > 0 && card?.name === BasicCardName.ATTACK) {
        return '【屯储】：武将牌上有“粮”，不能使用【杀】'
    }
    return undefined
}

/** 因装备替换置入弃牌堆：俭衣只认“因弃置”置入的防具牌，替换不算 */
export function pushReplacedEquip(state: GameState, card: Card): void {
    card.replacedEquipTurn = state.turnSerial
    state.discard.push(card)
}

/** 装备区牌数（区域计数的通用口径） */
export function expEquipCount(general: GeneralInstance): number {
    return Object.values(general.equip).filter(Boolean).length
}
