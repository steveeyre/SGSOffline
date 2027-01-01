import { enterDiscardPile } from './card-loss-hooks'
/**
 * 技能实现：孟获 / 族钟琰 / 张芝。
 *
 * 口径说明（与 generals.ts 的技能文本一一对应，差异处单独标注）：
 *
 * 蛮王（孟获）：出牌阶段主动技。选定 X 张手牌置于武将牌上称为“蛮”，
 *   然后按剩余项队列（初始 [1,2,3,4]）依次执行前 min(X, 剩余项) 项：
 *   1 获得【叛侵】/ 2 摸一张 / 3 回复 1 点体力 / 4 摸两张并失去【叛侵】。
 *   项队列保存在 `manwangItems`，可被【叛侵】从尾部移除。
 *   文本没有次数限制，实现也不限制：项队列始终是 [1..k] 的前缀，
 *   第 2 项（摸一张）至少要置 2 张、净手牌 −1，因此不存在原地循环。
 *
 * 叛侵（孟获）：出牌阶段限一次。把全部“蛮”置入弃牌堆，作为一张虚拟
 *   【南蛮入侵】使用（复用 card-play 的 handleTrickCard，与【斩钉】同一条路）。
 *   这牌每造成 1 点伤害就在 `panqinDamage` 上累加；因为伤害只增不减，
 *   “伤害合计 ≥ 蛮数”在结算中途成立即等价于结算结束时成立，于是立刻执行并
 *   移除“蛮王”的最后一项（`panqinDone` 保证每次使用只结算一次）。
 *
 * 观骨（族钟琰）：转换技，出牌阶段限一次。阳看牌堆顶至多四张、阴看一名角色
 *   至多四张手牌，随后可使用其中一张。实现与【嚣翻】同路：把这张牌从观看区取出、
 *   临时收进手牌，再走正常的用牌流程 `dispatchCardUse`（杀/锦囊/借刀杀人/延时按需询问目标），
 *   用不出去就按原下标放回原处。可选项先用 `cardUsableNow`（与嚣翻同一判定）过滤，
 *   一张都用不出去时只记录观看张数、不弹询问。
 *
 * 啸咏（族钟琰）：锁定技。用 card-used 钩子记录“本轮首次使用牌名字数为 X 的牌”，
 *   X 取上次观骨观看的牌数；命中时把 `guanguUsedTurn` 清掉，观骨视为未发动过。
 *
 * 保族（族钟琰）：沿用引擎通用实现（base.ts 的 BAOZU_SKILL_IDS + resolveBaozu），
 *   这里只登记 id、把询问接到同一处理器上。
 *
 * 笔心（张芝）：一名角色的准备/结束阶段声明一种牌的类别、摸牌，然后把该类别
 *   所有手牌当一张基本牌使用。洗墨的修改进度写在 `zhangzhi_bixin_stage`：
 *   0 任意角色的准备或结束 → 1 只有自己的准备或结束 → 2 只有自己的结束阶段 →
 *   3 删去「结束阶段，」并交换两个数字：摸牌数变 1、每种类别限声明 3 次，
 *     时机为「任意需要使用基本牌的时候」：出牌阶段主动发动（`registerSkillHandler`），
 *     或在响应窗口需要基本牌时以 `action: 'bixin'` 发动（`applyBixinResponse`，接在
 *     与「攒和/赈赡/诿解」同一组「需要使用基本牌」的响应链路上）。
 *   每种类别整局限声明次数记在 `bixinDeclaredCounts`：stage<3 时 1 次，stage>=3 时 3 次。
 *   转化目标牌名受文本「你本轮使用过的基本牌除外」限制：本轮（roundSerial）内张芝
 *   使用过的基本牌牌名记在 `bixinUsedBasics`，从可选项里剔除（无可用牌名时视为本次
 *   转化未成，照常记洗墨）。
 *   【简化】“当任意一张基本牌使用”落地为在【杀】/【火杀】/【雷杀】/【桃】/【酒】里选一种：
 *   【闪】在自己的阶段无法主动使用，不作为可选项。
 *
 * 洗墨（张芝）：每次笔心结算后 stage+1；到 3 时失去【洗墨】、获得【飞白】。
 *
 * 飞白（张芝）：转换技锁定技。阳：使用非黑色牌造成伤害时 +1（伤害钩子改数值）；
 *   阴：使用非红色牌令角色回复体力时 +1（回复钩子里补 1 点，带重入保护）。
 *   颜色取“本回合最后一次由自己使用的牌”，与牌面实际花色一致；无牌伤害 /
 *   非牌回复不触发。
 */
import {
    BasicCardName,
    Card,
    CardCategory,
    CardSuit,
    GameState,
    GeneralInstance,
    ResponseType,
    TrickCardName,
    TrickType,
    TurnPhase,
} from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName } from '../card-utils'
import { cardNameLength } from '../card-name-length'
import { noteSkillUsesReset } from '../rule-reconciler'
import { getGeneralName, getSkillDefById, skillBaseId } from '../generals'
import { pendingCtx, skillPendingCtx, type SkillPendingContext } from '../pending-context'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler } from '../skill-registry'
import {
    drinkVirtualWine,
    findCardAnywhere,
    hasSkill,
    indexOfGeneral,
    recoverHp,
    registerHealHook,
    virtualCardRegistry,
    wineUsableThisTurn,
} from './base'
import { drawForGeneral } from './damage';
import { registerDamageHook } from './damage-hook-registry';
import { registerDamageAftershock } from './damage-aftershock'
import { registerCardUsedHook } from './card-used-hooks'
import {
    BIXIN,
    BIXIN_CATEGORIES,
    bixinCategoryUsed,
    bixinDeclaredCount,
    bixinDeclareLimit,
    bixinDrawCount,
    bixinUsedBasicNames,
    markBixinBasicUsed,
} from './bixin-core'

export { BIXIN, bixinUsedBasicNames, applyBixinResponse } from './bixin-core'

export const MANWANG = 'menghuo_manwang'
export const PANQIN = 'menghuo_panqin'
export const GUANGU = 'zhongyan_zu_guangu'
export const XIAOYONG = 'zhongyan_zu_xiaoyong'
export const XIMUO = 'zhangzhi_ximuo'
export const FEIBAI = 'zhangzhi_feibai'

interface ZhongyanZuDeps {
    /** 视为使用一张锦囊（南蛮入侵等） */
    handleTrickCard: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
        ...rest: any[]
    ) => { error: string } | void
    /** 视为使用一张【杀】 */
    handleSlashUse: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
        ...rest: any[]
    ) => { error: string } | void
    /** 笔心答完后把准备阶段接回去 */
    continueFromPrepPhase: (state: GameState) => void
    /** 观骨：把一张临时手牌按正常流程打出（装备/基本/锦囊都在这里结算） */
    dispatchCardUse: (
        state: GameState,
        general: GeneralInstance,
        card: Card,
        cardIdx: number,
        targets: GeneralInstance[],
    ) => { error: string } | void
    /** 观骨：询问选目标 */
    askChooseTarget: (
        state: GameState,
        general: GeneralInstance,
        skillId: string,
        skillName: string,
        description: string,
        candidateIndices: number[],
        extra?: Record<string, unknown>,
    ) => void
    /** 观骨：【杀】的合法目标下标 */
    slashTargetIndices: (state: GameState, general: GeneralInstance) => number[]
    /** 观骨：这张牌能不能当【杀】使用 */
    isUsableAsAttack: (general: GeneralInstance, card: Card) => boolean
    /** 观骨：普通锦囊的合法目标下标 */
    trickTargetIndices: (state: GameState, general: GeneralInstance, name: TrickCardName) => number[]
    /** 观骨：【借刀杀人】的持刀者候选 */
    borrowHolders: (state: GameState, general: GeneralInstance) => number[]
    /** 观骨：无需选择目标的群体锦囊 */
    aoeTricks: TrickCardName[]
    /** 观骨：这张牌此刻能否使用（与【嚣翻】同一判定） */
    cardUsableNow: (state: GameState, general: GeneralInstance, card: Card) => boolean
}

let deps: ZhongyanZuDeps

export function initZhongyanZuSkills(injected: ZhongyanZuDeps): void {
    deps = injected
}

// ═════════════════════════════════════
// 孟获：蛮王 / 叛侵
// ═════════════════════════════════════

const MANWANG_ITEMS: number[] = [1, 2, 3, 4]

/** 执行“蛮王”的一项（只执行效果，不管理项队列） */
function runManwangItem(state: GameState, general: GeneralInstance, item: number, reason: string): void {
    const name = getGeneralName(general)
    if (item === 1) {
        const acquired = general.acquiredSkills ?? []
        if (!acquired.includes(PANQIN)) general.acquiredSkills = [...acquired, PANQIN]
        addLog(state, `【${name}】【${reason}】执行“蛮王”第1项：获得技能【叛侵】`)
        return
    }
    if (item === 2) {
        const drawn = drawForGeneral(state, general, 1)
        if (drawn.length > 0) general.hand.push(...drawn)
        addLog(state, `【${name}】【${reason}】执行“蛮王”第2项：摸${drawn.length}张牌`)
        return
    }
    if (item === 3) {
        const healed = recoverHp(state, general, 1)
        addLog(state, `【${name}】【${reason}】执行“蛮王”第3项：回复${healed}点体力`)
        return
    }
    // 4：摸两张并失去叛侵
    const drawn = drawForGeneral(state, general, 2)
    if (drawn.length > 0) general.hand.push(...drawn)
    general.acquiredSkills = (general.acquiredSkills ?? []).filter(id => id !== PANQIN)
    addLog(state, `【${name}】【${reason}】执行“蛮王”第4项：摸${drawn.length}张牌并失去【叛侵】`)
}

/** 叛侵：执行并移除“蛮王”的最后一项 */
function popManwangLastItem(state: GameState, general: GeneralInstance, reason: string): void {
    const items = general.manwangItems ?? MANWANG_ITEMS
    if (items.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【${reason}】“蛮王”已无剩余项`)
        return
    }
    const last = items[items.length - 1]
    general.manwangItems = items.slice(0, -1)
    runManwangItem(state, general, last, reason)
}

registerSkillHandler(MANWANG, (state, general, data) => {
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    // 口径：文本没有次数限制，这里也不做限制。项队列始终是 [1..k] 的前缀，
    // 第 2 项的摸一张至少要置 2 张（净 −1），所以不存在“置 1 摸 1”的原地循环。
    const ids = [...new Set(data.cardIds ?? [])]
    if (ids.length === 0) return { error: '至少选择一张手牌' }
    const placed: Card[] = []
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i < 0) return { error: '只能选择手牌' }
        placed.push(general.hand.splice(i, 1)[0])
    }
    general.mangCards = [...(general.mangCards ?? []), ...placed]
    const items = general.manwangItems ?? MANWANG_ITEMS
    general.manwangItems = items
    addLog(state, `【${getGeneralName(general)}】【蛮王】将${placed.map(c => cardFullName(c)).join('、')}置于武将牌上称为“蛮”（共${general.mangCards.length}张）`)
    const runCount = Math.min(placed.length, items.length)
    for (let i = 0; i < runCount; i++) runManwangItem(state, general, items[i], '蛮王')
    return
})

registerSkillHandler(PANQIN, (state, general, data) => {
    if (!hasSkill(general, PANQIN)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    if (general.panqinUsedTurn === state.turnSerial) return { error: '出牌阶段限一次' }
    const man = general.mangCards ?? []
    if (man.length === 0) return { error: '你没有“蛮”' }
    general.panqinUsedTurn = state.turnSerial
    general.mangCards = []
    general.panqinDamage = 0
    general.panqinManCount = man.length
    enterDiscardPile(state, ...man)
    const idx = indexOfGeneral(state, general)
    const vc: Card = {
        id: `panqin_${state.log.length}_${idx}`,
        suit: man[0].suit,
        value: man[0].value,
        category: CardCategory.TRICK,
        name: TrickCardName.BARBARIANS,
        trickType: TrickType.INSTANT,
        virtual: true,
        panqinManCount: man.length,
        menghuo_panqin_ownerIndex: idx,
    }
    if (virtualCardRegistry.size > 600) virtualCardRegistry.clear()
    virtualCardRegistry.set(vc.id, vc)
    addLog(state, `【${getGeneralName(general)}】【叛侵】将${man.length}张“蛮”当【南蛮入侵】使用`)
    const err = deps.handleTrickCard(state, general, vc, -1, [])
    if (err) addLog(state, `【${getGeneralName(general)}】【叛侵】的【南蛮入侵】无法使用：${err.error}`)
    return
})

/** 叛侵：这张虚拟【南蛮入侵】造成的伤害累计到“蛮”数后执行最后一项 */
registerDamageAftershock('afterDamageSettled', 9100, ({ state, amount, damageCardId }) => {
    if (!damageCardId || amount <= 0) return
    const card = virtualCardRegistry.get(damageCardId) ?? findCardAnywhere(state, damageCardId)
    if (!card?.menghuo_panqin_ownerIndex || card.panqinDone) return
    const owner = state.generals[card.menghuo_panqin_ownerIndex]
    if (!owner?.alive || !hasSkill(owner, PANQIN)) return
    owner.panqinDamage = (owner.panqinDamage ?? 0) + amount
    const need = card.panqinManCount ?? 0
    if (need <= 0 || owner.panqinDamage < need) return
    card.panqinDone = true
    addLog(state, `【${getGeneralName(owner)}】【叛侵】“蛮”${need}张不大于伤害${owner.panqinDamage}点，执行并移除“蛮王”的最后一项`)
    popManwangLastItem(state, owner, '叛侵')
})

// ═════════════════════════════════════
// 族钟琰：观骨 / 啸咏
// ═════════════════════════════════════

/** 观骨：牌从观看区取走前的下落，用不出去时按这个复位 */
interface GuanguRestore {
    zhongyan_zu_guangu_restoreKind: string
    zhongyan_zu_guangu_restoreSource: number
    zhongyan_zu_guangu_restoreIndex: number
}

/** 观骨：把牌从观看区取出、临时收进手牌；返回它在原区域的下标 */
function guanguPullCard(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    kind: string,
    sourceIdx: number,
): number | undefined {
    if (kind === 'deck') {
        const i = state.deck.findIndex(c => c.id === card.id)
        if (i < 0) return undefined
        state.deck.splice(i, 1)
        general.hand.push(card)
        return i
    }
    const source = state.generals[sourceIdx]
    const i = source ? source.hand.findIndex(c => c.id === card.id) : -1
    if (!source || i < 0) return undefined
    source.hand.splice(i, 1)
    general.hand.push(card)
    return i
}

/** 观骨：放弃或使用失败时把牌放回原处（来源已阵亡就进弃牌堆） */
function guanguPutBack(state: GameState, general: GeneralInstance, card: Card, restore: GuanguRestore): void {
    const hi = general.hand.findIndex(c => c.id === card.id)
    if (hi < 0) return
    general.hand.splice(hi, 1)
    if (restore.zhongyan_zu_guangu_restoreKind === 'deck') {
        const at = Math.max(0, Math.min(restore.zhongyan_zu_guangu_restoreIndex, state.deck.length))
        state.deck.splice(at, 0, card)
        return
    }
    const source = state.generals[restore.zhongyan_zu_guangu_restoreSource]
    if (source?.alive) {
        const at = Math.max(0, Math.min(restore.zhongyan_zu_guangu_restoreIndex, source.hand.length))
        source.hand.splice(at, 0, card)
        return
    }
    enterDiscardPile(state, card)
}

/** 观骨：用这张临时手牌结算（失败时复位并记日志） */
function guanguDispatch(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    targetIndices: number[],
    restore: GuanguRestore,
): { error: string } | void {
    const handIdx = general.hand.findIndex(c => c.id === card.id)
    if (handIdx < 0) return { error: '这张牌已不在手牌' }
    const targets = targetIndices
        .map(i => state.generals[i])
        .filter((g): g is GeneralInstance => !!g?.alive)
    addLog(state, `【${getGeneralName(general)}】【观骨】使用${cardFullName(card)}`)
    // 观骨·阴观看自己的手牌并用其中的【杀】：不计入本回合普通出杀次数（可一回合多杀）
    const ownHandSlash = restore.zhongyan_zu_guangu_restoreKind === 'hand'
        && restore.zhongyan_zu_guangu_restoreSource === indexOfGeneral(state, general)
        && (card.name === BasicCardName.ATTACK || deps.isUsableAsAttack(general, card))
    const prevNoAttackLimit = card.noAttackLimit
    if (ownHandSlash) card.noAttackLimit = true
    const outcome = deps.dispatchCardUse(state, general, card, handIdx, targets)
    if (ownHandSlash) {
        if (prevNoAttackLimit === undefined) delete card.noAttackLimit
        else card.noAttackLimit = prevNoAttackLimit
    }
    if (outcome && 'error' in outcome) {
        guanguPutBack(state, general, card, restore)
        addLog(state, `【${getGeneralName(general)}】【观骨】不能使用${cardFullName(card)}（${outcome.error}），放回原处`)
    }
    return outcome
}

/** 观骨：把取出的牌按种类送进正常用牌流程（杀/锦囊按需询问目标） */
function beginGuanguUse(
    state: GameState,
    general: GeneralInstance,
    card: Card,
    restore: GuanguRestore,
): void {
    const abort = () => {
        guanguPutBack(state, general, card, restore)
        addLog(state, `【${getGeneralName(general)}】【观骨】${cardFullName(card)}没有合法目标，放回原处`)
    }
    if (card.category === CardCategory.EQUIPMENT) {
        guanguDispatch(state, general, card, [], restore)
        return
    }
    if (card.category === CardCategory.BASIC) {
        if (card.name === BasicCardName.ATTACK || deps.isUsableAsAttack(general, card)) {
            const candidates = deps.slashTargetIndices(state, general)
            if (candidates.length === 0) return abort()
            deps.askChooseTarget(state, general, `${GUANGU}_use`, '观骨',
                '选择【杀】的目标', candidates, { ...restore, zhongyan_zu_guangu_useCardId: card.id })
            return
        }
        // 桃 / 酒无目标；闪不能主动使用（候选阶段已剔除）
        guanguDispatch(state, general, card, [], restore)
        return
    }
    if (card.category !== CardCategory.TRICK) return abort()
    const trick = card.name as TrickCardName
    if (trick === TrickCardName.LIGHTNING) {
        guanguDispatch(state, general, card, [], restore)
        return
    }
    if (card.trickType === TrickType.DELAYED) {
        const candidates = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive && g !== general && !g.abolishedJudgeZone
                && !g.judgeZone.some(c => c.name === card.name))
            .map(({ i }) => i)
        if (candidates.length === 0) return abort()
        deps.askChooseTarget(state, general, `${GUANGU}_use`, '观骨',
            `选择【${trick}】的目标`, candidates, { ...restore, zhongyan_zu_guangu_useCardId: card.id })
        return
    }
    if (trick === TrickCardName.BORROW_SWORD) {
        const holders = deps.borrowHolders(state, general)
        if (holders.length === 0) return abort()
        deps.askChooseTarget(state, general, `${GUANGU}_holder`, '观骨',
            '选择持有武器的角色（其须对另一名角色使用【杀】）', holders,
            { ...restore, zhongyan_zu_guangu_useCardId: card.id })
        return
    }
    if (deps.aoeTricks.includes(trick) || trick === TrickCardName.DRAW_TWO) {
        guanguDispatch(state, general, card, [], restore)
        return
    }
    const candidates = deps.trickTargetIndices(state, general, trick)
    if (candidates.length === 0) return abort()
    const multi = trick === TrickCardName.IRON_CHAIN
    deps.askChooseTarget(state, general, `${GUANGU}_use`, '观骨',
        multi ? '选择至多两名角色' : `选择【${trick}】的目标`, candidates,
        { ...restore, zhongyan_zu_guangu_useCardId: card.id, ...(multi ? { multi: true, maxPicks: 2 } : {}) })
}

/** 观骨：选牌阶段（从牌堆顶 / 对方手牌里选一张使用） */
registerSkillResponse(ResponseType.SKILL_PICK_CARD, GUANGU, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, GUANGU)
    const ids = [...new Set((data.cardIds as string[] | undefined) ?? (data.cardId ? [data.cardId as string] : []))]
    const kind = ctx.zhongyan_zu_guangu_kind ?? 'deck'
    const sourceIdx = ctx.zhongyan_zu_guangu_sourceIndex ?? -1
    const viewedIds = ctx.zhongyan_zu_guangu_viewedIds ?? []
    // decline 是合法答案；给了 id 却找不到牌才报错，且报错前不弹队列（否则这次询问直接消失）
    if ((data.action as string | undefined) === 'decline' || ids.length === 0) {
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(general)}】【观骨】放弃使用观看的牌`)
        return
    }
    if (!viewedIds.includes(ids[0])) return { error: '请选择一张观看过的牌' }
    const pool = kind === 'deck'
        ? state.deck
        : (state.generals[sourceIdx]?.hand ?? [])
    const picked = pool.find(c => c.id === ids[0])
    if (!picked) return { error: '请选择一张观看过的牌' }
    state.pendingResponseQueue.shift()
    const origin = guanguPullCard(state, general, picked, kind, sourceIdx)
    if (origin === undefined) {
        addLog(state, `【${getGeneralName(general)}】【观骨】${cardFullName(picked)}已不在原处`)
        return
    }
    beginGuanguUse(state, general, picked, {
        zhongyan_zu_guangu_restoreKind: kind, zhongyan_zu_guangu_restoreSource: sourceIdx, zhongyan_zu_guangu_restoreIndex: origin,
    })
    return
}) as ResponseHandler)

/** 观骨：选一名角色观看其手牌（阴面；可以观看自己的手牌） */
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${GUANGU}_hand`, ((state, general, pending, data) => {
    // 玩家端发 targetIndices、AI 端发 targetIndex，两边都认
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0]
        ?? (data.targetIndex as number | undefined)
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive) return { error: '请选择一名存活角色' }
    if (target.hand.length === 0) return { error: '该角色没有手牌' }
    state.pendingResponseQueue.shift()
    const maxCount = Math.min(4, target.hand.length)
    const options = Array.from({ length: maxCount }, (_, i) => {
        const n = i + 1
        return { action: `guangu_view_${n}`, amount: n, label: `${n}张` }
    })
    general.zhongyan_zu_guangu_sourceIndex = targetIdx
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhongyan_zu_guangu_count', skillName: '观骨',
            mandatory: true,
            description: `选择观看【${getGeneralName(target)}】至多${maxCount}张手牌中的几张`,
            options,
            zhongyan_zu_guangu_kind: 'hand',
            zhongyan_zu_guangu_sourceIndex: targetIdx,
        },
    })
    addLog(state, `【${getGeneralName(general)}】【观骨】阴：选择观看【${getGeneralName(target)}】的手牌张数`)
    return
}) as ResponseHandler)

/** 观骨：选择观看张数后，取出对应牌并悬挂“可用哪一张” */
export function resolveGuanguViewCount(
    state: GameState,
    general: GeneralInstance,
    kind: string,
    sourceIdx: number,
    viewCount: number,
): void {
    const maxCount = kind === 'deck'
        ? Math.min(4, state.deck.length)
        : Math.min(4, state.generals[sourceIdx]?.hand.length ?? 0)
    const n = Math.max(1, Math.min(maxCount, Math.min(4, viewCount)))
    if (n <= 0) return
    if (kind === 'deck') {
        const viewed = state.deck.slice(0, n)
        general.guanguViewedCount = n
        pushGuanguPick(state, general, viewed, 'deck', -1, n)
        addLog(state, `【${getGeneralName(general)}】【观骨】阳：观看牌堆顶${n}张牌`)
        return
    }
    const target = state.generals[sourceIdx]
    if (!target?.alive || target.hand.length === 0) return
    general.guanguViewedCount = n
    general.zhongyan_zu_guangu_sourceIndex = sourceIdx
    const viewed = target.hand.slice(0, n)
    pushGuanguPick(state, general, viewed, 'hand', sourceIdx, n)
    addLog(state, `【${getGeneralName(general)}】【观骨】阴：观看【${getGeneralName(target)}】的${n}张手牌`)
}

/** 观骨：悬挂“可用哪一张”的选牌询问；一张都用不出去就只记日志 */
function pushGuanguPick(
    state: GameState,
    general: GeneralInstance,
    viewed: Card[],
    kind: string,
    sourceIdx: number,
    viewCount: number,
): void {
    const ownHand = kind === 'hand' && sourceIdx === indexOfGeneral(state, general)
    const usable = viewed.filter(c => {
        // 观看自己手牌时，【杀】不计普通出杀次数：即使本回合杀次数已用完也仍可作为观骨候选
        if (ownHand && (c.name === BasicCardName.ATTACK || deps.isUsableAsAttack(general, c))) {
            return deps.slashTargetIndices(state, general).length > 0
        }
        return deps.cardUsableNow(state, general, c)
    })
    if (usable.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【观骨】观看${viewCount}张牌，没有可以使用的一张`)
        return
    }
    const where = kind === 'deck'
        ? `牌堆顶${viewCount}张`
        : `【${getGeneralName(state.generals[sourceIdx])}】的手牌${viewCount}张`
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_PICK_CARD,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: GUANGU, skillName: '观骨',
            description: `观看${where}，可使用其中一张牌`,
            count: 1, mode: 'guangu', candidateCardIds: usable.map(c => c.id),
            zhongyan_zu_guangu_kind: kind, zhongyan_zu_guangu_sourceIndex: sourceIdx,
            zhongyan_zu_guangu_viewedIds: viewed.map(c => c.id),
        },
    })
}

/** 观骨：借刀杀人选定持刀者后，再选被砍的角色 */
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${GUANGU}_holder`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, GUANGU)
    const holderIdx = ((data.targetIndices as number[] | undefined) ?? [])[0]
        ?? (data.targetIndex as number | undefined)
    const restore: GuanguRestore = {
        zhongyan_zu_guangu_restoreKind: ctx.zhongyan_zu_guangu_restoreKind ?? 'deck',
        zhongyan_zu_guangu_restoreSource: ctx.zhongyan_zu_guangu_restoreSource ?? -1,
        zhongyan_zu_guangu_restoreIndex: ctx.zhongyan_zu_guangu_restoreIndex ?? 0,
    }
    const cardId = ctx.zhongyan_zu_guangu_useCardId
    const card = cardId ? general.hand.find(c => c.id === cardId) : undefined
    if (!card) { state.pendingResponseQueue.shift(); return }
    if (data.action === 'decline') {
        state.pendingResponseQueue.shift()
        guanguPutBack(state, general, card, restore)
        addLog(state, `【${getGeneralName(general)}】【观骨】放弃使用${cardFullName(card)}`)
        return
    }
    const holder = holderIdx !== undefined ? state.generals[holderIdx] : undefined
    if (!holder?.alive || holder === general) return { error: '请选择一名其他持刀角色' }
    const victims = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== holderIdx && i !== indexOfGeneral(state, general))
        .map(({ i }) => i)
    if (victims.length === 0) {
        state.pendingResponseQueue.shift()
        guanguPutBack(state, general, card, restore)
        addLog(state, `【${getGeneralName(general)}】【观骨】没有可指定的角色`)
        return
    }
    state.pendingResponseQueue.shift()
    deps.askChooseTarget(state, general, `${GUANGU}_use`, '观骨',
        '选择【借刀杀人】中被攻击的角色', victims,
        { ...restore, zhongyan_zu_guangu_useCardId: card.id, zhongyan_zu_guangu_holderIndex: holderIdx })
    return
}) as ResponseHandler)

/** 观骨：选定目标后使用这张临时手牌 */
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${GUANGU}_use`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, GUANGU)
    const cardId = ctx.zhongyan_zu_guangu_useCardId
    const card = cardId ? general.hand.find(c => c.id === cardId) : undefined
    if (!card) { state.pendingResponseQueue.shift(); return }
    const restore: GuanguRestore = {
        zhongyan_zu_guangu_restoreKind: ctx.zhongyan_zu_guangu_restoreKind ?? 'deck',
        zhongyan_zu_guangu_restoreSource: ctx.zhongyan_zu_guangu_restoreSource ?? -1,
        zhongyan_zu_guangu_restoreIndex: ctx.zhongyan_zu_guangu_restoreIndex ?? 0,
    }
    if (data.action === 'decline') {
        state.pendingResponseQueue.shift()
        guanguPutBack(state, general, card, restore)
        addLog(state, `【${getGeneralName(general)}】【观骨】放弃使用${cardFullName(card)}`)
        return
    }
    const allowed = ctx.candidateIndices ?? []
    const raw = [...((data.targetIndices as number[] | undefined) ?? [])]
    if (data.targetIndex !== undefined) raw.push(data.targetIndex as number)
    const picked = [...new Set(raw)].filter(i => allowed.includes(i))
    if (picked.length === 0) return { error: '请选择目标' }
    const rawCtx = pendingCtx(pending)
    const multi = rawCtx.multi === true
    const maxPicks = rawCtx.maxPicks ?? 1
    if (multi ? picked.length > maxPicks : picked.length !== 1) {
        return { error: multi ? `至多选择${maxPicks}名角色` : '请选择一名目标' }
    }
    state.pendingResponseQueue.shift()
    const holderIdx = ctx.zhongyan_zu_guangu_holderIndex as number | undefined
    guanguDispatch(state, general, card,
        holderIdx !== undefined ? [holderIdx, picked[0]] : picked, restore)
    // 内联的用牌询问（集智等）可能挂起，此时这张牌已离开手牌，无需复位
    return
}) as ResponseHandler)

registerSkillHandler(GUANGU, (state, general) => {
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    if (general.guanguUsedTurn === state.turnSerial) return { error: '出牌阶段限一次' }
    const yang = general.guanguYang ?? true
    if (!yang) {
        // 阴：观看一名角色的至多四张手牌（可以观看自己的手牌）
        const cands = state.generals
            .map((g, i) => ({ g, i }))
            .filter(({ g }) => g.alive && g.hand.length > 0)
            .map(({ i }) => i)
        if (cands.length === 0) return { error: '没有可以观看手牌的角色' }
        general.guanguUsedTurn = state.turnSerial
        general.guanguYang = true
        state.pendingResponseQueue.unshift({
            type: ResponseType.SKILL_CHOOSE_TARGET,
            targetGeneralIndex: indexOfGeneral(state, general),
            context: {
                skillId: `${GUANGU}_hand`, skillName: '观骨',
                description: '选择一名角色观看其至多四张手牌（可选择自己）',
                candidateIndices: cands,
            },
        })
        addLog(state, `【${getGeneralName(general)}】【观骨】阴：选择一名角色观看手牌`)
        return
    }
    // 阳：先选择观看牌堆顶几张（1..min(4, 牌堆数)），再从中使用一张
    if (state.deck.length === 0) return { error: '牌堆为空' }
    const maxCount = Math.min(4, state.deck.length)
    const options = Array.from({ length: maxCount }, (_, i) => {
        const n = i + 1
        return { action: `guangu_view_${n}`, amount: n, label: `${n}张` }
    })
    general.guanguUsedTurn = state.turnSerial
    general.guanguYang = false
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: 'zhongyan_zu_guangu_count', skillName: '观骨',
            mandatory: true,
            description: `选择观看牌堆顶几张牌（至多${maxCount}张）`,
            options,
            zhongyan_zu_guangu_kind: 'deck',
            zhongyan_zu_guangu_sourceIndex: -1,
        },
    })
    addLog(state, `【${getGeneralName(general)}】【观骨】阳：选择观看牌堆顶的牌数`)
    return
})

/** 啸咏：本回合每个字数的“首次使用”只触发一次；首次使用已用掉的字数不能再刷新观骨 */
registerCardUsedHook((state, user, card) => {
    if (!user.alive || !hasSkill(user, XIAOYONG)) return
    if (state.activeGeneralIndex !== indexOfGeneral(state, user)) return
    const len = cardNameLength(card)
    if (len <= 0) return
    if (user.xiaoyongTurn !== state.turnSerial) {
        user.xiaoyongTurn = state.turnSerial
        user.xiaoyongLengths = []
    }
    const usedLengths = user.xiaoyongLengths ?? []
    // 该字数的首次使用本回合已经占用过（无论当时 X 是否等于该字数，例如判定阶段的无懈可击）
    if (usedLengths.includes(len)) return
    user.xiaoyongLengths = [...usedLengths, len]
    if (user.guanguUsedTurn !== state.turnSerial) return
    const x = user.guanguViewedCount ?? 0
    if (x <= 0 || len !== x) return
    user.guanguUsedTurn = undefined
    noteSkillUsesReset(state, user, 'zhongyan_zu_guangu')
    addLog(state, `【${getGeneralName(user)}】【啸咏】使用牌名字数为${x}的${cardFullName(card)}，“观骨”视为未发动过`)
})

// ═════════════════════════════════════
// 张芝：笔心 / 洗墨 / 飞白
// ═════════════════════════════════════

/** 笔心：准备/结束阶段能否由该技能拥有者发动（stage>=3 时机改为「需要使用基本牌时」，不再走阶段询问） */
function bixinAllowedAt(general: GeneralInstance, phase: 'prep' | 'end', isSelfTurn: boolean): boolean {
    if (!hasSkill(general, BIXIN)) return false
    const stage = general.zhangzhi_bixin_stage ?? 0
    if (stage === 0) return phase === 'prep' || phase === 'end'
    if (stage === 1) return isSelfTurn && (phase === 'prep' || phase === 'end')
    // 第 2 次修改删去「准备阶段或」⇒ 只剩自己的「结束阶段」
    if (stage === 2) return isSelfTurn && phase === 'end'
    return false
}

/** 笔心：可转化的基本牌牌名（【闪】不能主动使用，不在内） */
const BIXIN_BASIC_CHOICES: Array<{ action: string; label: string; name: string }> = [
    { action: 'slash', label: '当【杀】使用', name: BasicCardName.ATTACK },
    { action: 'fire_slash', label: '当火【杀】使用', name: BasicCardName.FIRE_SLASH },
    { action: 'thunder_slash', label: '当雷【杀】使用', name: BasicCardName.THUNDER_SLASH },
    { action: 'peach', label: '当【桃】使用', name: BasicCardName.PEACH },
    { action: 'wine', label: '当【酒】使用', name: BasicCardName.WINE },
]

const BASIC_NAME_SET_FOR_BIXIN = new Set<string>(Object.values(BasicCardName).map(String))

/** 笔心：本轮使用过的基本牌（含正常使用与笔心自身转化使用） */
registerCardUsedHook((state, user, card) => {
    if (!user.alive || !hasSkill(user, BIXIN)) return
    const name = String(card.name)
    if (!BASIC_NAME_SET_FOR_BIXIN.has(name)) return
    markBixinBasicUsed(state, user, name)
})

/** 笔心：当前可转化成的牌名（剔除本轮已使用过的基本牌；出牌阶段再剔除此刻用不出去的） */
function bixinAvailableBasicChoices(
    state: GameState, general: GeneralInstance, phase?: string,
): Array<{ action: string; label: string }> {
    const used = bixinUsedBasicNames(state, general)
    let list = BIXIN_BASIC_CHOICES.filter(o => !used.includes(o.name))
    if (phase === 'action') {
        const hasTarget = state.generals.some(g => g.alive && g !== general)
        list = list.filter(o => o.name === BasicCardName.PEACH ? general.hp < general.maxHp
            : o.name === BasicCardName.WINE ? wineUsableThisTurn(state, general)
                : hasTarget)
    }
    return list.map(({ action, label }) => ({ action, label }))
}

/** 笔心：把已选好的类别与手牌转成一张基本牌使用 */
function useBixinCards(state: GameState, general: GeneralInstance, basic: Card['name'], phase?: string): void {
    const ids = general.zhangzhi_bixin_cardIds ?? []
    const cards: Card[] = []
    for (const id of ids) {
        const i = general.hand.findIndex(c => c.id === id)
        if (i >= 0) cards.push(general.hand.splice(i, 1)[0])
    }
    if (cards.length === 0) return
    enterDiscardPile(state, ...cards)
    const name = getGeneralName(general)
    if (basic === BasicCardName.PEACH) {
        if (general.hp >= general.maxHp) {
            general.hand.push(...cards)
            state.discard = state.discard.filter(c => !cards.some(x => x.id === c.id))
            addLog(state, `【${name}】【笔心】未受伤，无法使用【桃】`)
            return
        }
        const healed = recoverHp(state, general, 1)
        markBixinBasicUsed(state, general, BasicCardName.PEACH)
        addLog(state, `【${name}】【笔心】将${cards.length}张牌当【桃】使用，回复${healed}点体力`)
        return
    }
    if (basic === BasicCardName.WINE) {
        if (!drinkVirtualWine(state, general)) {
            general.hand.push(...cards)
            state.discard = state.discard.filter(c => !cards.some(x => x.id === c.id))
            addLog(state, `【${name}】【笔心】本回合已使用过【酒】，无法再当【酒】使用`)
            return
        }
        markBixinBasicUsed(state, general, BasicCardName.WINE)
        addLog(state, `【${name}】【笔心】将${cards.length}张牌当【酒】使用`)
        return
    }
    // 杀：挑目标
    const idx = indexOfGeneral(state, general)
    const cands = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g, i }) => g.alive && i !== idx)
        .map(({ i }) => i)
    if (cands.length === 0) {
        general.hand.push(...cards)
        state.discard = state.discard.filter(c => !cards.some(x => x.id === c.id))
        addLog(state, `【${name}】【笔心】没有可指定的目标`)
        return
    }
    const vc: Card = {
        id: `bixin_${state.log.length}_${idx}`,
        suit: cards[0].suit,
        value: cards[0].value,
        category: CardCategory.BASIC,
        // 火【杀】/雷【杀】沿用所选基本牌名与伤害属性
        name: basic,
        virtual: true,
    }
    if (virtualCardRegistry.size > 600) virtualCardRegistry.clear()
    virtualCardRegistry.set(vc.id, vc)
    general.zhangzhi_bixin_category = undefined
    markBixinBasicUsed(state, general, String(basic))
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_CHOOSE_TARGET,
        targetGeneralIndex: idx,
        context: {
            skillId: `${BIXIN}_slash`, skillName: '笔心',
            description: `将${cards.length}张牌当【杀】使用，选择一名目标`,
            candidateIndices: cands, zhangzhi_bixin_cardIds: vc.id, zhangzhi_bixin_phase: phase,
        },
    })
    addLog(state, `【${name}】【笔心】将${cards.length}张牌当${basic === BasicCardName.FIRE_SLASH ? '火' : basic === BasicCardName.THUNDER_SLASH ? '雷' : ''}【杀】使用`)
}

/** 笔心：结算完成，进入洗墨 */
function finishBixin(state: GameState, general: GeneralInstance): void {
    if (!hasSkill(general, XIMUO)) return
    const stage = (general.zhangzhi_bixin_stage ?? 0) + 1
    general.zhangzhi_bixin_stage = stage
    const name = getGeneralName(general)
    if (stage === 1) {
        addLog(state, `【${name}】【洗墨】修改“笔心”：删去“一名角色的”`)
        return
    }
    if (stage === 2) {
        addLog(state, `【${name}】【洗墨】修改“笔心”：删去“准备阶段或”`)
        return
    }
    addLog(state, `【${name}】【洗墨】修改“笔心”：删去“结束阶段，”并交换两个数字，失去【洗墨】获得【飞白】`)
    general.acquiredSkills = [...(general.acquiredSkills ?? []).filter(id => id !== XIMUO), FEIBAI]
    general.feibaiYang = true
}

/** 笔心：声明类别 */
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, BIXIN, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, BIXIN)
    const action = data.action as string | undefined
    if (!action || action === 'decline') {
        state.pendingResponseQueue.shift()
        addLog(state, `【${getGeneralName(general)}】【笔心】放弃发动`)
        resumeBixinPhase(state, general, ctx)
        return
    }
    const entry = BIXIN_CATEGORIES.find(e => e.action === action)
    if (!entry) return { error: '请选择一种牌的类别' }
    if (bixinCategoryUsed(general, entry.category)) return { error: '该类别本局声明次数已达上限' }
    state.pendingResponseQueue.shift()
    const nextCounts = { ...(general.bixinDeclaredCounts ?? {}) }
    nextCounts[String(entry.category)] = (nextCounts[String(entry.category)] ?? 0) + 1
    general.bixinDeclaredCounts = nextCounts
    const drawn = drawForGeneral(state, general, bixinDrawCount(general))
    if (drawn.length > 0) general.hand.push(...drawn)
    const pool = general.hand.filter(c => c.category === entry.category)
    addLog(state, `【${getGeneralName(general)}】【笔心】声明${entry.label}，摸${drawn.length}张牌（同类手牌${pool.length}张）`)
    if (pool.length === 0) {
        finishBixin(state, general)
        resumeBixinPhase(state, general, ctx)
        return
    }
    general.zhangzhi_bixin_cardIds = pool.map(c => c.id)
    general.zhangzhi_bixin_category = entry.action
    // 可用的转化目标：普通【杀】/火【杀】/雷【杀】/【桃】/【酒】（【闪】不能主动使用），
    // 并剔除「你本轮使用过的基本牌」；出牌阶段再剔除此刻用不出去的
    const options = bixinAvailableBasicChoices(state, general, ctx.zhangzhi_bixin_phase)
    if (options.length === 0) {
        general.zhangzhi_bixin_cardIds = undefined
        addLog(state, `【${getGeneralName(general)}】【笔心】本轮使用过的基本牌已全部除外，无可转化的基本牌`)
        finishBixin(state, general)
        resumeBixinPhase(state, general, ctx)
        return
    }
    options.push({ action: 'decline', label: '放弃转化（手牌保留）' })
    state.pendingResponseQueue.unshift({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: `${BIXIN}_basic`, skillName: '笔心',
            description: `选择将这些${entry.label}当哪一种基本牌使用`,
            options,
            zhangzhi_bixin_phase: ctx.zhangzhi_bixin_phase,
        },
    })
    return
}) as ResponseHandler)

/** 笔心：选择基本牌种类 */
registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${BIXIN}_basic`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, BIXIN)
    const action = data.action as string | undefined
    const basic = action === 'slash' ? BasicCardName.ATTACK
        : action === 'fire_slash' ? BasicCardName.FIRE_SLASH
            : action === 'thunder_slash' ? BasicCardName.THUNDER_SLASH
                : action === 'peach' ? BasicCardName.PEACH
                    : action === 'wine' ? BasicCardName.WINE : undefined
    if (basic && !bixinAvailableBasicChoices(state, general, ctx.zhangzhi_bixin_phase).some(o => o.action === action)) {
        return { error: '【笔心】：你本轮使用过此基本牌（或此刻无法使用），不能再转化' }
    }
    state.pendingResponseQueue.shift()
    if (!basic) {
        const cards = general.zhangzhi_bixin_cardIds ?? []
        general.zhangzhi_bixin_cardIds = undefined
        addLog(state, `【${getGeneralName(general)}】【笔心】放弃转化（${cards.length}张手牌保留）`)
        finishBixin(state, general)
        resumeBixinPhase(state, general, ctx)
        return
    }
    useBixinCards(state, general, basic, ctx.zhangzhi_bixin_phase)
    finishBixin(state, general)
    if (state.pendingResponseQueue.length === 0) resumeBixinPhase(state, general, ctx)
    return
}) as ResponseHandler)

/** 笔心：【杀】的目标 */
registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${BIXIN}_slash`, ((state, general, pending, data) => {
    const ctx = skillPendingCtx(pending, BIXIN)
    const targetIdx = ((data.targetIndices as number[] | undefined) ?? [])[0]
        ?? (data.targetIndex as number | undefined)
    const cardId = ctx.zhangzhi_bixin_cardIds ?? ''
    const card = virtualCardRegistry.get(cardId)
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!card || !target?.alive) return { error: '请选择一名目标' }
    state.pendingResponseQueue.shift()
    const err = deps.handleSlashUse(state, general, card, -1, [target])
    if (err) addLog(state, `【${getGeneralName(general)}】【笔心】的【杀】无法使用：${err.error}`)
    resumeBixinPhase(state, general, ctx)
    return
}) as ResponseHandler)

/** 笔心：询问结束后把阶段接回去（准备阶段 → 判定；结束阶段由 resumeStalledTurn 兜底推进） */
function resumeBixinPhase(state: GameState, general: GeneralInstance, ctx: SkillPendingContext<typeof BIXIN>): void {
    const phase = ctx.zhangzhi_bixin_phase
    if (state.pendingResponseQueue.length > 0) return
    if (phase === 'prep') {
        // 准备阶段的询问只由本回合的准备阶段挂起，答完继续判定阶段
        if (state.generals[state.activeGeneralIndex]) deps.continueFromPrepPhase(state)
    }
}

/** 笔心：把「声明类别」的询问推到队首（准备/结束/出牌阶段共用；选项只列未达次数上限的类别） */
function pushBixinCategoryAsk(state: GameState, general: GeneralInstance, phase: 'prep' | 'end' | 'action'): void {
    const options: Array<{ action: string; label: string }> = BIXIN_CATEGORIES
        .filter(e => !bixinCategoryUsed(general, e.category))
        .map(e => ({
            action: e.action,
            label: `声明${e.label}（${bixinDeclaredCount(general, e.category)}/${bixinDeclareLimit(general)}）`,
        }))
    options.push({ action: 'decline', label: '不发动' })
    state.pendingResponseQueue.push({
        type: ResponseType.SKILL_ACTIVATE_CONFIRM,
        targetGeneralIndex: indexOfGeneral(state, general),
        context: {
            skillId: BIXIN, skillName: '笔心',
            description: '声明一种牌的类别并摸牌，然后把该类别手牌当一张基本牌使用',
            options,
            zhangzhi_bixin_phase: phase,
        },
    })
}

/**
 * 笔心（洗墨③后，stage>=3）：出牌阶段主动发动 —— 对应「任意需要使用基本牌的时候」。
 * 把「声明类别」的询问推到队首，后续与准备/结束阶段的声明走同一处理器。
 */
registerSkillHandler(BIXIN, (state, general) => {
    if (!hasSkill(general, BIXIN)) return { error: '你没有【笔心】' }
    if ((general.zhangzhi_bixin_stage ?? 0) < 3) return { error: '【笔心】：洗墨第三次修改后才能在需要使用基本牌时发动' }
    if (state.turnPhase !== TurnPhase.ACTION || state.generals[state.activeGeneralIndex] !== general) {
        return { error: '【笔心】只能在你的出牌阶段或需要使用基本牌时发动' }
    }
    if (BIXIN_CATEGORIES.every(e => bixinCategoryUsed(general, e.category))) {
        return { error: '【笔心】：每种类别本局可声明次数已用完' }
    }
    pushBixinCategoryAsk(state, general, 'action')
})

/** 笔心：准备阶段询问（任意角色的准备阶段都能问，按洗墨进度收窄） */
export function maybeBixinPrep(state: GameState, activeGeneral: GeneralInstance): boolean {
    let pushed = false
    const activeIdx = indexOfGeneral(state, activeGeneral)
    for (const g of state.generals) {
        if (!g.alive) continue
        if (!bixinAllowedAt(g, 'prep', indexOfGeneral(state, g) === activeIdx)) continue
        pushBixinCategoryAsk(state, g, 'prep')
        pushed = true
    }
    return pushed
}

/** 笔心：结束阶段询问 */
export function maybeBixinEnd(state: GameState, activeGeneral: GeneralInstance): boolean {
    let pushed = false
    const activeIdx = indexOfGeneral(state, activeGeneral)
    for (const g of state.generals) {
        if (!g.alive) continue
        if (!bixinAllowedAt(g, 'end', indexOfGeneral(state, g) === activeIdx)) continue
        pushBixinCategoryAsk(state, g, 'end')
        pushed = true
    }
    return pushed
}

// ═════════════════════════════════════
// 飞白
// ═════════════════════════════════════

/** 牌的颜色：黑（♠/♣）/ 红（♥/♦） */
function suitColor(suit: CardSuit | undefined): 'black' | 'red' | undefined {
    if (suit === CardSuit.SPADE || suit === CardSuit.CLUB) return 'black'
    if (suit === CardSuit.HEART || suit === CardSuit.DIAMOND) return 'red'
    return undefined
}

/** 飞白·阳：使用非黑色牌造成伤害时 +1，然后转为阴 */
registerDamageHook((state, attacker, target, amount, info) => {
    if (!attacker || attacker === target || amount <= 0) return amount
    if (!hasSkill(attacker, FEIBAI)) return amount
    if ((attacker.feibaiYang ?? true) === false) return amount
    const card = info?.cardId
        ? (findCardAnywhere(state, info.cardId) ?? virtualCardRegistry.get(info.cardId))
        : undefined
    if (!card) return amount
    if (suitColor(card.suit) !== 'red') return amount
    attacker.feibaiYang = false
    addLog(state, `【${getGeneralName(attacker)}】【飞白】阳：${cardFullName(card)}造成伤害，此伤害+1`)
    return amount + 1
})

/** 飞白·阴：使用非红色牌令角色回复体力时 +1（在回复钩子里补 1 点） */
let feibaiHealing = false
registerHealHook((state, target, healed) => {
    if (feibaiHealing || healed <= 0) return
    for (const owner of state.generals) {
        if (!owner.alive || !hasSkill(owner, FEIBAI)) continue
        if ((owner.feibaiYang ?? true) !== false) continue
        const suit = owner.feibaiLastSuit as CardSuit | undefined
        if (suitColor(suit) !== 'black') continue
        owner.feibaiYang = true
        feibaiHealing = true
        const extra = recoverHp(state, target, 1)
        feibaiHealing = false
        addLog(state, `【${getGeneralName(owner)}】【飞白】阴：非红色牌令角色回复体力，此回复+${extra}`)
        return
    }
})

/** 记录“最近一次由自己使用的牌”的花色，供飞白·阴判定 */
registerCardUsedHook((state, user, card) => {
    if (!hasSkill(user, FEIBAI)) return
    user.feibaiLastSuit = card.suit
})
