/**
 * 出牌阶段的「这张牌现在能不能用」查询。
 *
 * 同一条规则原本被写了三遍：引擎在 handleUseCardImpl 里校验、AI 靠「真执行一次再看
 * 是否报错」试错、界面又是两张手写表（GamePage 的 dragTargetAllowed 与
 * hasUsableCardInAction）。三份实现会漂移，玩家的体感就是「按钮亮着却打不出去」
 * 或者反过来「明明能打却点不动」。
 *
 * 这里给出唯一的查询入口。范围有明确边界：只回答手牌层面的可用性与可选目标，
 * 覆盖基本牌、装备与常用锦囊；少数只在结算瞬间生效的个体技能（弼昏、款塞、设伏、
 * 作废等）不在此列——那些本来就无法在出牌前静态判断。
 */
import {
    BasicCardName, Card, CardCategory, CardSuit, EquipmentCardName, GameState, GeneralInstance,
    TrickCardName, TrickType, TurnPhase,
} from 'sgsoffline-shared'
import { getActiveGeneral, getAttackRange, isSlashLikeCard, zhangteHasMostCategory } from './game-state'
import { qiaomengBlocksCard } from './game-actions/qiaomeng-predicates'
import { isBlackCard, longnuConvertedSlash } from './card-utils'
import { currentPhaseKey, expansionCardUseBlocked, gezhiBlocksCard, hasSkill, hasWeimu, huanggaiZhaxiangFreeCard, luansuoCardAsIronChain, slashIgnoresQuota, slashQuota, wineUsableThisTurn, wukuangMiddleNoLimit, xianzhenNoLimit } from './game-actions/base'
import { caozhenSpSidiBlocksCard, handCardGateReason, jileiLocksCard, pangjiBiguoBlocksCard, slashConversionFor, xiaojueRestrictsCard, yuanhuanQushuBlocksBasic, zhangbaoLocksCard } from './game-actions/legal-gates'
import { isDamageCard } from './game-actions/generals-shared'
import { runLegalTargetGuards, runRangeFreeHooks } from './game-actions/legal-target-hooks'
import { wumouBlocked } from './fanxin-predicates'
import { getGeneralById, skillBaseId, skillMatches } from './generals'
import { skillBlockedReason } from './skill-state'
import { SKILL_USE_LIMIT, skillUseBlocked } from './skill-limit'

export interface CardUseInfo {
    /** 这张牌此刻能否使用 */
    usable: boolean
    /** 可指定的目标座位；空数组表示无目标牌或目标由引擎展开 */
    targets: number[]
    /** 不能使用的原因，可直接展示给玩家 */
    reason?: string
    /** 牌面本身只能用于响应，但技能转化后仍可用（闪、无懈）：AI 过滤时不要据此排除 */
    responseOnly?: boolean
}

/** 目标由引擎内部展开、玩家不需要点选的锦囊（空 targets 是它们的正确用法，不能当成「缺目标」） */
export const ENGINE_TARGET_TRICKS = new Set<string>([
    TrickCardName.PEACH_GARDEN,
    TrickCardName.HARVEST,
    TrickCardName.BARBARIANS,
    TrickCardName.ARROWS,
    TrickCardName.DRAW_TWO,
    TrickCardName.CANDLE,
    TrickCardName.SHUSHANG,
    TrickCardName.LIGHTNING,
    TrickCardName.YIYI_DAILAO,
])

/** 目标由引擎内部展开、但「只能指定自己」时仍会被整张拒绝的群体锦囊 */
const SELF_ONLY_FORBIDDEN_TRICKS = new Set<string>([
    TrickCardName.BARBARIANS,
    TrickCardName.ARROWS,
    TrickCardName.PEACH_GARDEN,
    TrickCardName.HARVEST,
    TrickCardName.IRON_CHAIN,
    TrickCardName.YIYI_DAILAO,
])

/** 需要指定「其他角色」为目标的锦囊 */
const OTHER_TARGET_TRICKS = new Set<string>([
    TrickCardName.DISMANTLE,
    TrickCardName.STEAL,
    TrickCardName.DUEL,
    TrickCardName.FIRE_ATTACK,
    TrickCardName.OVERINDULGENCE,
    TrickCardName.SUPPLY_SHORTAGE,
    TrickCardName.NEAR_FAR,
    TrickCardName.FAR_REACH,
    TrickCardName.BINGLIN,
    TrickCardName.CHUYI,
    TrickCardName.SHUIYAN,
    TrickCardName.CHENHUO,
    TrickCardName.TUIXIN,
    TrickCardName.MANTIAN_GUOHAI,
    TrickCardName.DIAOHU_LISHAN,
])

/**
 * 本回合还能用几张【杀】。
 *
 * 必须与 game-actions 的 handleBasicCard 计算次数上限的方式对齐，否则「提示可用」
 * 与「引擎接受」会分叉（自对弈里曾出现 108 次高分【杀】被执行端拒绝，整回合空过）。
 */
/** 本回合的【杀】次数上限：实现与引擎共用 base.ts 的 slashQuota，这里只做转发 */
export { slashQuota } from './game-actions/base'

/** 通用的「本回合不能使用这张牌」拦截：与 handleUseCardImpl 的前置判断保持一致 */
function useBlockReason(state: GameState, active: GeneralInstance, card: Card): string | undefined {
    // 止息 / 屯储（与 handleUseCardImpl 共用同一份判据）
    const expansionBlocked = expansionCardUseBlocked(active, card)
    if (expansionBlocked) return expansionBlocked
    // 燃己（谋姜维）：杀死角色前不能回复体力，【桃】打出去也是无效
    if (card.name === BasicCardName.PEACH && active.noRecoverUntilKill) {
        return '【燃己】：杀死角色前不能回复体力'
    }
    if (card.zuojunTagged) return '【佐军】：这些牌暂时不能使用'
    // 岸然（族王沈）：以「岸然」摸到的牌本回合不能使用
    if (card.anranBlockTurn !== undefined && card.anranBlockTurn === state.turnSerial) {
        return '【岸然】：这张牌本回合不能使用'
    }
    if (gezhiBlocksCard(state, active, card)) return '【革制】：本回合只能使用指定类别的牌'
    if (active.funanSealedTurn === state.turnSerial && active.funanSealedCards?.includes(card.id)) {
        return '【复难】：本回合不能使用这张牌'
    }
    if (jileiLocksCard(active, card)) return '【鸡肋】：本回合不能使用此类手牌'
    if (zhangbaoLocksCard(active, card)) return '【授符】：不能使用与“箓”同类型的牌'
    if (pangjiBiguoBlocksCard(active, card, state)) return '【愎果】：本回合不能使用此类牌'
    if (xiaojueRestrictsCard(state, active, card)) return '【骁决】：本回合只能使用或打出重铸获得的牌'
    // 诱进（闪陆逊）：本回合不能使用或打出点数小于拼点牌的手牌。
    // 结算层（card-use.ts / dodge-response.ts）已按同一条判据拒绝，候选层不跟上的话，
    // 「待劳」会认为手里还有能用的牌而拒绝发动——拼点赢成 J、手里全是小牌时正撞这一条。
    const yujinBlocked = handCardGateReason('yujin', state, active, card)
    if (yujinBlocked) return yujinBlocked
    if (active.qianxiColor && card.suit !== CardSuit.NONE) {
        const isRed = card.suit === CardSuit.HEART || card.suit === CardSuit.DIAMOND
        if ((active.qianxiColor === 'red') === isRed) return `【潜袭】：本回合不能使用${isRed ? '红' : '黑'}色手牌`
    }
    if (caozhenSpSidiBlocksCard(active, card)) {
        const color = active.caozhenSpSidiBanColor === 'red' ? '红' : '黑'
        return `【司敌】：本阶段不能使用${color}色牌`
    }
    if (yuanhuanQushuBlocksBasic(active, card, state)) {
        return '【取书】：本阶段内不能使用基本牌'
    }
    if (active.handForbiddenTurn !== undefined && active.handForbiddenTurn === state.turnSerial) {
        return '【雄乱】：本回合不能使用或打出手牌'
    }
    // 劝谏（黄权）/ 绝忾余波：本回合不能使用手牌
    if (active.cannotUseHandTurn === state.activeGeneralIndex) {
        return '【劝谏】结算：本回合不能使用手牌'
    }
    // 狭策（SP陈宫）：本阶段只能使用一张手牌（与 handleUseCardImpl 共用同一份判据）
    const xiaceBlocked = handCardGateReason('xiace', state, active, card)
    if (xiaceBlocked) return xiaceBlocked
    const qiaomengBlocked = qiaomengBlocksCard(state, active, card)
    if (qiaomengBlocked) return qiaomengBlocked
    if (active.mumuNoSlashPhase && asSlashCard(active, card)) return '【穆穆】：本阶段不能使用【杀】'
    // 惴恐（界伏皇后）/ 龙临（闪赵云）：本回合（阶段）只能指定自己，群体锦囊引擎也会整张拒绝
    const onlySelf = (active.useOnlySelfTurn !== undefined && active.useOnlySelfTurn === state.turnSerial)
        || !!active.onlySelfTargetPhase
    if (onlySelf && SELF_ONLY_FORBIDDEN_TRICKS.has(card.name)) {
        return '【惴恐】：本回合使用牌只能指定自己为目标'
    }
    if (active.fudaoNoCardsTurn !== undefined && active.fudaoNoCardsTurn === state.turnSerial) {
        return '【决裂】：本回合不能再使用牌'
    }
    if (active.hanfuJieyingNoUseTurn !== undefined && active.hanfuJieyingNoUseTurn === state.turnSerial) {
        return '【节应】：本回合造成伤害后不能再使用牌'
    }
    if (active.cannotUseTrickTurn !== undefined && active.cannotUseTrickTurn === state.turnSerial
        && card.category === CardCategory.TRICK) {
        return '【巧说】：本回合不能使用锦囊牌'
    }
    // 无谋（燔心授予）：没有“暴怒”标记时非延时锦囊牌无效 → 判据见 fanxin-predicates
    if (wumouBlocked(active, card)) {
        return '【无谋】：没有“暴怒”标记，此牌无效'
    }
    // 顾曲（谋周瑜）：手牌中有“阙”的角色只能使用“阙”
    const guquBlocked = handCardGateReason('guqu', state, active, card)
    if (guquBlocked) return guquBlocked
    return undefined
}

/** 龙胆（赵云 / SP赵云 / 界赵云）：【闪】在出牌阶段可当普通【杀】使用 */
function longdanDodgeAsSlash(active: GeneralInstance, card: Card): boolean {
    return card.name === BasicCardName.DODGE && hasSkill(active, 'zhaoyun_longdan')
}

/** 龙胆：任意【杀】（含火杀/雷杀等属性杀）可当【闪】使用或打出 */
function asSlashCard(active: GeneralInstance, card: Card): boolean {
    return isSlashLikeCard(card) || longdanDodgeAsSlash(active, card)
}

/** 智迟（陈宫）此刻是否处于免疫：引擎按「受伤时的行动武将下标」判定 */
export function zhichiImmuneNow(state: GameState, index: number): boolean {
    const target = state.generals[index]
    return !!target && target.zhichiImmuneTurn !== undefined
        && target.zhichiImmuneTurn === state.activeGeneralIndex
}

/** 该角色能否被这张牌指定（帷幕 / 空城 / 拒战这类「指定目标」层面的限制） */
function targetAllowed(state: GameState, active: GeneralInstance, card: Card, index: number): boolean {
    const target = state.generals[index]
    if (!target?.alive) return false
    // 灭虢（闪周瑜）：额外回合内不能对指定角色使用牌
    if (active.zhouyuShanMieguoForbidden?.includes(index)) return false
    if (card.category === CardCategory.TRICK && isBlackCard(card) && hasWeimu(target)) return false
    // 空城（诸葛亮）等「指定目标」层面的技能守卫：各技能包登记在 legal-target-hooks 的 `target` stage
    if (!runLegalTargetGuards('target', state, active, card, index)) return false
    if (active.forbiddenTargetTurn === state.activeGeneralIndex
        && active.forbiddenTargetIndices?.includes(index)) return false
    // 謇谔②（陆凯）：抵消牌后本回合不能再成为所有角色使用牌的目标。
    // 结算层（handleSlashUse / handleTrickCard / 视为决斗）一致拒绝，候选层必须同步
    if (target !== active && target.jianEImmuneThisTurn === true) return false
    // 问计 / 调虎离山：不计入座次、不能使用牌且不能成为任何牌的目标
    if (target !== active && (target.wenjiShadow || target.diaohuShadow)) return false
    // 智迟（陈宫）：本回合【杀】与普通锦囊牌对其无效
    if (zhichiImmuneNow(state, index)
        && (asSlashCard(active, card)
            || (card.category === CardCategory.TRICK && card.trickType !== TrickType.DELAYED))) {
        return false
    }
    // 判定区已废除（雄乱）：不能再指定任何延时锦囊（含闪电给自己）
    if (target.abolishedJudgeZone && card.trickType === TrickType.DELAYED) {
        return false
    }
    const selfOnly = (active.useOnlySelfTurn !== undefined && active.useOnlySelfTurn === state.turnSerial)
        || !!active.onlySelfTargetPhase
    if (selfOnly && index !== state.activeGeneralIndex) return false
    return true
}

/** 流转（刘巴）已迁到 `liuba-skills.ts`（`trickTarget` stage）。 */

/** 该角色能否被这张牌指定（帷幕 / 空城 / 謇谔 / 问计隐身 / 调虎离山 / 智迟 / 自限目标…）。
 *  引擎校验、候选层与斩杀线共用这一份；AI 侧不要另写第二套目标限制。 */
export function canCardTarget(
    state: GameState,
    active: GeneralInstance,
    card: Card,
    index: number,
): boolean {
    return targetAllowed(state, active, card, index)
}

/** 供候选层复用：「这张牌能否指定该角色」的全部静态限制。
 *  流转（刘巴）这类「只作用于锦囊目标」的限制登记在 `trickTarget` stage，
 *  与 `targetAllowed` 分开，避免顺带改掉借刀杀人的双目标语义。 */
export function trickTargetAllowed(
    state: GameState,
    active: GeneralInstance,
    card: Card,
    index: number,
): boolean {
    return canCardTarget(state, active, card, index)
        && runLegalTargetGuards('trickTarget', state, active, card, index)
}

/** 借刀杀人的双目标校验：持刀者 + 被杀者。
 *  结算层要求第一名有武器、第二名在其攻击范围内，且两者都要能成为这张牌的目标；
 *  帷幕把黑牌当借刀杀人用时传原牌即可（结算层也是 spread 原牌后改牌名）。 */
export function borrowSwordPairOk(
    state: GameState,
    active: GeneralInstance,
    card: Card,
    holderIndex: number,
    victimIndex: number,
): boolean {
    const borrow: Card = card.name === TrickCardName.BORROW_SWORD
        ? card
        : { ...card, name: TrickCardName.BORROW_SWORD, category: CardCategory.TRICK, trickType: TrickType.INSTANT }
    const holder = state.generals[holderIndex]
    const victim = state.generals[victimIndex]
    const selfIndex = state.generals.indexOf(active)
    if (!holder?.alive || !victim?.alive || holderIndex === victimIndex) return false
    if (holderIndex === selfIndex || victimIndex === selfIndex) return false
    // 无谋（神吕布）：这张牌会当成【杀】结算，「持刀者必须在自己的攻击范围」之类的
    // 借刀杀人语义都不再生效，只要求两名目标都是【杀】的合法目标（受【杀】的距离限制）。
    // 否则 AI 会报价一个引擎必然拒绝的「借刀杀人→杀」（seed 3005）。
    const wmSlash = slashConversionFor(active, borrow)
    if (wmSlash) {
        const noRange = active.huxiaoNoRangeTurn !== undefined
            && active.huxiaoNoRangeTurn === state.turnSerial
        return [holderIndex, victimIndex].every((i) => {
            const t = state.generals[i]
            return !!t && targetAllowed(state, active, wmSlash, i)
                && (noRange || wukuangMiddleNoLimit(state, active, wmSlash)
                    || getAttackRange(active, t, state.generals).inRange)
        })
    }
    if (!holder.equip.weapon) return false
    if (!trickTargetAllowed(state, active, borrow, holderIndex)) return false
    if (!trickTargetAllowed(state, active, borrow, victimIndex)) return false
    return getAttackRange(holder, victim, state.generals).inRange
}

/** 顺手牵羊 / 兵粮寸断 / 推心置腹的距离限制（奇才① 等处由技能包登记豁免） */
function nearOnly(state: GameState, active: GeneralInstance, targetIndex: number, card?: Card): boolean {
    // 牌面自带“无距离限制”（镇舷等技能使用的牌）
    if (card?.noRange) return true
    // 诈降（界黄盖）：本回合使用的前 X 张牌无距离限制
    if (huanggaiZhaxiangFreeCard(state, active)) return true
    // 联诛（吴匡）：本回合最中间的牌使用无距离限制
    if (card && wukuangMiddleNoLimit(state, active, card)) return true
    // 奇才①（黄月英 / 界黄月英）、虎啸② 等：登记在 legal-target-hooks 的 `rangeFree` 表
    if (runRangeFreeHooks(state, active, targetIndex)) return true
    // 虎啸（关银屏）：本回合使用牌无距离限制
    if (active.huxiaoNoRangeTurn !== undefined && active.huxiaoNoRangeTurn === state.turnSerial) return true
    const target = state.generals[targetIndex]
    if (!target) return false
    // 陷阵（界高顺）：拼点赢后对其使用牌无距离限制
    if (xianzhenNoLimit(state, active, [target])) return true
    return getAttackRange(active, target, state.generals).distance <= 1
}

export function cardUseInfo(state: GameState, playerId: string, cardId: string): CardUseInfo {
    const active = getActiveGeneral(state)
    if (!active || active.playerId !== playerId) {
        return { usable: false, targets: [], reason: '现在不是你的出牌阶段' }
    }
    if (state.turnPhase !== TurnPhase.ACTION) {
        return { usable: false, targets: [], reason: '当前不是出牌阶段' }
    }
    const card = active.hand.find((c) => c.id === cardId)
    if (!card) return { usable: false, targets: [], reason: '手牌里没有这张牌' }
    return cardUseInfoOutsideAction(state, active, card)
}

/**
 * 与阶段无关的「这张牌此刻能不能用」查询。
 *
 * 高视这类在结束阶段取得使用权的技能要同一套次数与目标规则，
 * 否则亮出来的【杀】会因为这里按出牌阶段判定而永远打不出去。
 */
export function cardUseInfoOutsideAction(state: GameState, active: GeneralInstance, card: Card): CardUseInfo {
    const info = cardUseInfoCore(state, active, card)
    // 流转（刘巴）：其他角色于其回合摸牌阶段外获得的牌，本回合不能指定刘巴为目标
    const kept = info.targets.filter((i) => runLegalTargetGuards('trickTarget', state, active, card, i))
    if (kept.length === info.targets.length) return info
    if (kept.length === 0) {
        return { usable: false, targets: [], reason: '【流转】：这些牌本回合无法对刘巴使用' }
    }
    return { ...info, targets: kept }
}

/** 目标查询选项：按某名角色视角取「这张牌能指定谁」时，跳过使用者自身的用牌禁令与【杀】次数限制 */
interface CardTargetQueryOpts {
    skipUseBlock?: boolean
    skipSlashQuota?: boolean
}

/**
 * 以 `active` 为使用者视角，返回这张牌当前能指定的合法目标座位。
 *
 * 用于【迷朦】这类「改由另一名角色选择合法目标」的技能：按神貂蝉的攻击范围 / 距离、
 * 空城 / 帷幕 / 智迟等目标限制以及顺手牵羊 / 兵粮寸断的距离限制筛选；与使用者此刻
 * 能否出牌、是否已用完【杀】次数无关。
 */
export function cardLegalTargets(state: GameState, active: GeneralInstance, card: Card): number[] {
    return cardUseInfoCore(state, active, card, { skipUseBlock: true, skipSlashQuota: true }).targets
}

function cardUseInfoCore(
    state: GameState,
    active: GeneralInstance,
    card: Card,
    opts: CardTargetQueryOpts = {},
): CardUseInfo {
    // 鸾锁（神庞统）：本回合该角色的手牌视为【铁索连环】（同花色牌进入弃牌堆后恢复原牌）
    if (active.hand.some(c => c.id === card.id) && luansuoCardAsIronChain(state, card)) {
        const iron: Card = {
            ...card,
            name: TrickCardName.IRON_CHAIN,
            category: CardCategory.TRICK,
            trickType: TrickType.INSTANT,
            virtual: true,
        }
        const targets = state.generals
            .map((_, i) => i)
            .filter((i) => targetAllowed(state, active, iron, i))
        return targets.length > 0
            ? { usable: true, targets }
            : { usable: false, targets: [], reason: '没有可选角色' }
    }
    const blocked = opts.skipUseBlock ? undefined : useBlockReason(state, active, card)
    if (blocked) return { usable: false, targets: [], reason: blocked }

    // 无谋（神吕布）：普通锦囊牌只能当普通【杀】使用。目标按【杀】的距离与次数算。
    const slash = slashConversionFor(active, card)
    if (slash) {
        const noRange = active.huxiaoNoRangeTurn !== undefined
            && active.huxiaoNoRangeTurn === state.turnSerial
        const wmNoRange = wukuangMiddleNoLimit(state, active, slash)
        const targets = state.generals
            .map((_, i) => i)
            .filter((i) => i !== state.generals.indexOf(active)
                && targetAllowed(state, active, slash, i)
                && (noRange || wmNoRange || getAttackRange(active, state.generals[i], state.generals).inRange))
        if (targets.length === 0) {
            return { usable: false, targets: [], reason: '【无谋】：攻击范围内没有可选目标' }
        }
        const quotaLeft = opts.skipSlashQuota || state.attackUsedThisTurn < slashQuota(state, active)
        const usableTargets = quotaLeft
            ? targets
            : targets.filter((i) => slashIgnoresQuota(state, active, slash, [state.generals[i]]))
        if (usableTargets.length === 0) {
            return { usable: false, targets: [], reason: '【无谋】：本回合使用【杀】的次数已用完' }
        }
        return { usable: true, targets: usableTargets }
    }

    // 龙怒（神刘备）：阳形态红色手牌均视为火【杀】且无距离限制，仍计【杀】次数；
    // 阴形态锦囊牌均视为雷【杀】且不计次数，只能指定攻击范围内的其他角色。
    // 必须排在装备/桃/群体锦囊等原牌分支之前，否则红色装备会被当作无目标装备直接使用。
    const longnuSlash = longnuConvertedSlash(active, card)
    if (longnuSlash) {
        const noRange = longnuSlash.noRange === true
            || active.huxiaoNoRangeTurn !== undefined && active.huxiaoNoRangeTurn === state.turnSerial
            || wukuangMiddleNoLimit(state, active, longnuSlash)
        const targets = state.generals
            .map((_, i) => i)
            .filter((i) => i !== state.generals.indexOf(active)
                && targetAllowed(state, active, longnuSlash, i)
                && (noRange || getAttackRange(active, state.generals[i], state.generals).inRange))
        if (targets.length === 0) {
            return { usable: false, targets: [], reason: '【龙怒】：攻击范围内没有可选目标' }
        }
        const quotaLeft = opts.skipSlashQuota || state.attackUsedThisTurn < slashQuota(state, active)
        const usableTargets = quotaLeft
            ? targets
            : targets.filter((i) => slashIgnoresQuota(state, active, longnuSlash, [state.generals[i]]))
        if (usableTargets.length === 0) {
            return { usable: false, targets: [], reason: '【龙怒】：本回合使用【杀】的次数已用完' }
        }
        return { usable: true, targets: usableTargets }
    }

    // 剑道①（王越）：伤害类锦囊牌均视为【决斗】，只能按【决斗】指定一名其他角色
    if (hasSkill(active, 'wangyue_jiandao') && card.category === CardCategory.TRICK
        && card.trickType !== TrickType.DELAYED && isDamageCard(card)) {
        const duelCard: Card = { ...card, name: TrickCardName.DUEL, trickType: TrickType.INSTANT }
        const targets = state.generals
            .map((_, i) => i)
            .filter(i => i !== state.generals.indexOf(active)
                && targetAllowed(state, active, duelCard, i))
        return targets.length > 0
            ? { usable: true, targets }
            : { usable: false, targets: [], reason: '【剑道】：没有可指定的【决斗】目标' }
    }

    if (card.category === CardCategory.EQUIPMENT) {
        const slot = card.equipSlot
        if (slot && (active.abolishedSlots ?? []).includes(slot)) {
            return { usable: false, targets: [], reason: '该装备栏已被废除，不能装备' }
        }
        return { usable: true, targets: [] }
    }

    if (asSlashCard(active, card)) {
        const noRange = active.huxiaoNoRangeTurn !== undefined
            && active.huxiaoNoRangeTurn === state.turnSerial
        // 威抚（牵招）：本回合下一张与判定牌同类别的【杀】无距离限制。
        // 结算层（card-play.ts）已按同一口径放行；候选层不跟上的话，
        // AI / 人手点出的范围外目标会在 cardUseInfo 这里被判「不可用」。
        const weifuNoRange = active.weifuTurn === state.turnSerial
            && active.weifuCategory === card.category
        // 天义（界太史慈）：拼点赢后本回合使用【杀】无距离限制
        const tianyiNoRange = active.slashNoRangeTurn === true
        // 鸱张（黄祖）：使用伤害类卡牌无距离限制（【杀】候选层与结算层同口径）
        const chizhangNoRange = hasSkill(active, 'huangzu_shi_chizhang')
        const hanfuNoRange = active.hanfuJieyingActiveTurn !== undefined
            && active.hanfuJieyingActiveTurn === state.turnSerial
        const zhaxiangFreeNoRange = huanggaiZhaxiangFreeCard(state, active)
        const wukuangMiddleNoRange = wukuangMiddleNoLimit(state, active, card)
        const targets = state.generals
            .map((_, i) => i)
            .filter((i) => i !== state.generals.indexOf(active)
                && targetAllowed(state, active, card, i)
                && (noRange || weifuNoRange || tianyiNoRange || chizhangNoRange || hanfuNoRange || wukuangMiddleNoRange || zhaxiangFreeNoRange || card.noRange === true
                    || getAttackRange(active, state.generals[i], state.generals).inRange
                    // 陷阵（界高顺）：拼点赢后对其使用【杀】无距离限制
                    || xianzhenNoLimit(state, active, [state.generals[i]])))
        if (targets.length === 0) return { usable: false, targets: [], reason: '攻击范围内没有可选目标' }
        // 「不计入次数限制」的【杀】不占次数：成略 / 弓骑 / 行图 / 掠城 / 雄乱 /
        // 立牧 / 文灿 / 陇骁 / 承帆 / 枪舞与牌面自带 noAttackLimit 的虚拟【杀】。
        // 其中大半是**看目标**的豁免（雄乱 / 立牧 / 文灿 / 武圣② / 逐北 / 掠城 / 陷阵），
        // 必须按单个目标评估：拿全部候选目标去问，只要有一个享受豁免就整张牌报「可用」，
        // 选中另一个目标时结算层按该目标算却说超限。
        const quotaLeft = opts.skipSlashQuota || state.attackUsedThisTurn < slashQuota(state, active)
        const usableTargets = quotaLeft
            ? targets
            : targets.filter((i) => slashIgnoresQuota(state, active, card, [state.generals[i]]))
        if (usableTargets.length === 0) {
            return { usable: false, targets: [], reason: '本回合使用【杀】的次数已用完' }
        }
        return { usable: true, targets: usableTargets }
    }

    if (card.name === BasicCardName.PEACH) {
        return active.hp < active.maxHp
            ? { usable: true, targets: [] }
            : { usable: false, targets: [], reason: '体力已满，不能使用【桃】' }
    }
    if (card.name === BasicCardName.WINE) {
        return wineUsableThisTurn(state, active, card)
            ? { usable: true, targets: [] }
            : { usable: false, targets: [], reason: '本阶段已经使用过【酒】' }
    }
    if (card.name === BasicCardName.DODGE) {
        return { usable: false, targets: [], reason: '【闪】只能在响应时使用', responseOnly: true }
    }
    // 毒：出牌阶段，对你使用（无目标，使用后获得一枚“毒”）
    if (card.name === BasicCardName.POISON) return { usable: true, targets: [] }
    if (card.name === TrickCardName.NEGATE) {
        return { usable: false, targets: [], reason: '【无懈可击】只能在响应时使用', responseOnly: true }
    }
    // 闪电：使用目标固定为自己，玩家不需要点选目标（引擎按空 targets 自动补自己）；
    // 仍要提前校验自己能否接收，避免按钮亮着却点「出牌」被拒。
    if (card.name === TrickCardName.LIGHTNING) {
        const selfIdx = state.generals.indexOf(active)
        if (active.abolishedJudgeZone) {
            return { usable: false, targets: [], reason: `【${active.abolishedJudgeZoneSource ?? '雄乱'}】：判定区已废除，不能使用【闪电】` }
        }
        if (active.judgeZone.some(c => c.name === TrickCardName.LIGHTNING)) {
            return { usable: false, targets: [], reason: '判定区已有【闪电】' }
        }
        if (!targetAllowed(state, active, card, selfIdx)) {
            return { usable: false, targets: [], reason: '当前不能对自己使用【闪电】' }
        }
        return { usable: true, targets: [] }
    }
    if (ENGINE_TARGET_TRICKS.has(card.name)) return { usable: true, targets: [] }

    // 借刀杀人是双目标锦囊：候选里只报「持刀者」（第一目标），被杀者由 AI/玩家自己再挑。
    // 没有这一支时它会落到文末的「未列入的锦囊」兜底（targets 为空），
    // 候选层就完全看不到目标合法性。
    if (card.name === TrickCardName.BORROW_SWORD) {
        const holders = state.generals
            .map((_, i) => i)
            .filter((i) => state.generals.some((_, j) => j !== i
                && borrowSwordPairOk(state, active, card, i, j)))
        return holders.length > 0
            ? { usable: true, targets: holders }
            : { usable: false, targets: [], reason: '没有可被借刀杀人的持武器角色' }
    }

    if (card.name === TrickCardName.IRON_CHAIN) {
        const targets = state.generals
            .map((_, i) => i)
            .filter((i) => targetAllowed(state, active, card, i))
        return targets.length > 0
            ? { usable: true, targets }
            : { usable: false, targets: [], reason: '没有可选角色' }
    }

    if (OTHER_TARGET_TRICKS.has(card.name)) {
        const near = card.name === TrickCardName.STEAL || card.name === TrickCardName.SUPPLY_SHORTAGE
            || card.name === TrickCardName.TUIXIN
        // 缮垣（张特）：手牌中装备牌最多时，使用基本或普通锦囊牌可指定攻击范围内所有角色为目标
        const shanyuanEquipMost = zhangteHasMostCategory(active, CardCategory.EQUIPMENT)
        const hanfuNoRange = active.hanfuJieyingActiveTurn !== undefined
            && active.hanfuJieyingActiveTurn === state.turnSerial
        // 爬塔模式单体锦囊的额外目标条件：与 handleTrickCard 的校验同一口径
        const hasEquip = (g: GeneralInstance) => Object.values(g.equip).some(Boolean)
        const hasArea = (g: GeneralInstance) => g.hand.length > 0
            || Object.values(g.equip).some(Boolean) || g.judgeZone.length > 0
        const selfIdx = state.generals.indexOf(active)
        // 火攻可以打自己（自己也算「有手牌的角色」），其余单体锦囊仍不给自己选。
        const selfAllowed = card.name === TrickCardName.FIRE_ATTACK
        const fitsTarget = (i: number, checkNear: boolean) => {
            if ((i === selfIdx && !selfAllowed)) return false
            const g = state.generals[i]
            if (!g || !targetAllowed(state, active, card, i)) return false
            if (checkNear && near && !hanfuNoRange && !nearOnly(state, active, i, card)) return false
            if (card.name === TrickCardName.FAR_REACH && g.faction === active.faction) return false
            if (card.name === TrickCardName.SHUIYAN) return hasEquip(g)
            if (card.name === TrickCardName.CHENHUO) return g.hand.length > 0
            // 火攻：目标须有手牌（与 handleTrickCard 的校验同一口径）。
            // 打自己时这张牌会先离手，按「付完牌之后」的手牌数算，剩最后一张时不给选。
            if (card.name === TrickCardName.FIRE_ATTACK) {
                const paid = i === selfIdx && active.hand.some((c) => c.id === card.id)
                return g.hand.length - (paid ? 1 : 0) > 0
            }
            if (card.name === TrickCardName.TUIXIN) return hasArea(g)
            // 瞒天过海：目标须「区域内有牌」（手牌 / 装备 / 判定区都算，与结算同一口径）
            if (card.name === TrickCardName.MANTIAN_GUOHAI) return hasArea(g)
            return true
        }
        const targetSet = new Set<number>()
        for (let i = 0; i < state.generals.length; i++) {
            if (fitsTarget(i, true)) targetSet.add(i)
            if (shanyuanEquipMost && fitsTarget(i, false)) {
                const g = state.generals[i]
                if (g && getAttackRange(active, g, state.generals).inRange) targetSet.add(i)
            }
        }
        const targets = [...targetSet].sort((a, b) => a - b)
        if (targets.length > 0) return { usable: true, targets }
        const reason = card.name === TrickCardName.SHUIYAN ? '没有装备区有牌的角色'
            : card.name === TrickCardName.CHENHUO ? '没有手牌的角色'
                : card.name === TrickCardName.FIRE_ATTACK ? '没有有手牌的角色'
                    : card.name === TrickCardName.TUIXIN ? '距离 1 以内没有区域里有牌的角色'
                        : card.name === TrickCardName.MANTIAN_GUOHAI ? '没有区域里有牌的其他角色'
                        : near ? '距离 1 以内没有可选目标' : '没有可选目标'
        return { usable: false, targets: [], reason }
    }

    // 未列入的锦囊交给引擎判断，默认按可用处理，避免误禁用
    return { usable: true, targets: [] }
}

/**
 * 技能把一张牌「视为使用」时的报价查询（AI 报价与引擎结算共用同一份判据）。
 *
 * 从弃牌堆取出、或用技能造出的虚拟牌，也要按「从手里打出」的口径算次数、距离与
 * 目标是否合法（【杀】的额度、【火攻】目标须有手牌、帷幕/空城/智迟不能指定…）。
 * 单目标技能给不全目标的牌（借刀杀人要两名目标、延时锦囊另有判定区限制）直接判不可用，
 * 免得报出必定被引擎拒绝的候选。
 */
export function quoteVirtualUse(
    state: GameState,
    user: GeneralInstance,
    card: Card,
): CardUseInfo {
    if (card.name === TrickCardName.BORROW_SWORD || card.trickType === TrickType.DELAYED) {
        return { usable: false, targets: [], reason: '单目标技能给不全这张牌的目标' }
    }
    return cardUseInfoOutsideAction(state, user, card)
}

export interface SkillUseInfo {
    /** 这个技能此刻能否发动 */
    usable: boolean
    /** 不能发动的原因，可直接展示给玩家 */
    reason?: string
}/**
 * 出牌阶段的「这个主动技能现在能不能发动」查询。
 *
 * 与 cardUseInfo 对称：AI 的 useSkill 与界面按钮都该先过这一层。
 * 引擎一次拒绝就会让整条候选作废，高价候选被拒还会把整个出牌阶段拉空。
 *
 * 只回答「持有 / 次数 / 失效标记」三类，不判各技能自己的目标与牌耗——
 * 那些由技能分支与引擎结算负责。
 */
export function skillUseInfo(
    state: GameState,
    active: GeneralInstance,
    skillId: string,
): SkillUseInfo {
    const base = skillBaseId(skillId)
    if (skillUseBlocked(state, active, base)) {
        return { usable: false, reason: `本回合该技能发动次数已达上限（${SKILL_USE_LIMIT} 次）` }
    }
    // 引擎写限定技时有的用完整 id、有的用基础 id，两边都认
    if (active.usedLimitedSkills.some((id) => id === skillId || skillBaseId(id) === base)) {
        return { usable: false, reason: '限定技已发动过' }
    }
    // 形态合成出来的伪 id（xxx_mod1 之类）在武将定义里查不到，无从判定持有性，
    // 交给技能分支自己把关，不在这里误杀
    const def = getGeneralById(active.generalId)
    const knowable = def?.skills.some((s) => skillMatches(active.generalId, s.id, skillId)) ?? false
    const acquired = active.acquiredSkills?.some((id) => skillMatches(active.generalId, id, skillId)) ?? false
    if (!knowable && !acquired) return { usable: true }
    const blocked = skillBlockedReason(active, skillId, {
        turnSerial: state.turnSerial,
        // 技能里的「每轮」统一用 roundSerial（roundNumber 是行动单元大回合编号）
        roundNumber: state.roundSerial ?? 0,
        state,
        phaseKey: currentPhaseKey(state),
    })
    return blocked ? { usable: false, reason: blocked } : { usable: true }
}

/** 出牌阶段所有「现在就能用」的手牌 id */
export function usableCardIds(state: GameState, playerId: string): string[] {
    const active = getActiveGeneral(state)
    if (!active || active.playerId !== playerId) return []
    return active.hand
        .filter((card) => cardUseInfo(state, playerId, card.id).usable)
        .map((card) => card.id)
}

