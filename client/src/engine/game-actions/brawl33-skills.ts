/**
 * 乱斗池第十四批 B：荀粲（灼然）、刘兰芝（相赴 / 一心）。
 *
 * 口径说明（原文见 generals.ts，差异处在此标注）：
 *
 * 灼然（荀粲）
 *   原文是六组「条件 / 牌名」对。本实现只落地当前牌池能结算的三项，其余两项如实标注不支持：
 *   - ① 若本阶段没有角色使用/获得牌：将你装备区或判定区的一张牌当【洞烛先机】使用；
 *     【无懈可击】需要一个正在结算的锦囊窗口，无法主动使用，暂不提供。
 *   - ② 若你体力值等于上限：将至少半数手牌（本实现代选价值最低的 ceil(手牌/2) 张）当【桃园结义】使用；
 *     若手牌数等于上限：同法当【出其不意】使用（需要目标）。
 *   - ③ 若场上没有武器牌 / 没有与你势力不同的角色：可视为使用【借刀杀人】/【远交近攻】。
 *     没有武器牌时【借刀杀人】没有合法目标，而【远交近攻】不在本作牌表里，这两项暂不提供。
 *   - 「结算后，若上文的所有前半句皆不满足，你交换之」：本实现未落地（交换的双方是哪两组，原文未定义）。
 *   每阶段限一次（zhuoranPhase 记录阶段键）。
 *
 * 相赴（刘兰芝）
 *   - 「与其同时将手牌向对方调整一张」按「手牌多的一方给少的一方一张、相等时互换一张」结算，
 *     代选用价值最低的那张（玩家不逐张点选）。差值 d = 你手牌数 − 对方手牌数：
 *     d>0 你给一张、d<0 对方给一张、d=0 双方各给一张。调整后 d' 对应：
 *     未变化（d=0）→【桃】；变为 0（|d|=2）→【酒】；变为相反数（|d|=1）→【闪】；正负性不变 →【杀】。
 *   - 每轮每项限一次（xiangfuRound / xiangfuUsed）。
 *   - 【杀】需要选目标；【桃】只在自己已受伤时回复 1 点；【酒】给本回合下一张【杀】+1 伤害；
 *     【闪】没有响应窗口，只写日志（与原文「视为使用」一致，不产生实际结算）。
 *
 * 一心（刘兰芝）
 *   - 锁定：你最近一次「相赴」选择的男性角色视为拥有【相赴】（写入 acquiredSkills，
 *     换人时从旧目标身上移除）。
 */
import {
    BasicCardName, Card, CardSuit, GameState, GeneralInstance,
    ResponseType, TrickCardName, TurnPhase,
} from 'sgsoffline-shared'
import { addLog, getHandLimit } from '../game-state'
import { cardFullName } from '../card-utils'
import { getGeneralById, getGeneralName } from '../generals'
import { registerSkillHandler, registerSkillResponse, type ResponseHandler, type SkillHandler } from '../skill-registry'
import { registerCardUsedHook } from './card-used-hooks'
import { registerCardGainHook } from './card-gain-hooks'
import { currentPhaseKey, hasSkill, recoverHp } from './base'
import {
    askChooseTarget, askSkill, indexOfGeneral,
} from './damage'

export const ZHUORAN = 'xuncan_zhuoran'
export const XIANGFU = 'liulanzhi_xiangfu'
export const YIXIN = 'liulanzhi_yixin'

interface Brawl33Deps {
    executeVirtualTrick: (
        state: GameState,
        user: GeneralInstance,
        trick: TrickCardName,
        suit: CardSuit,
        value: number,
        targetIndices: number[],
        isVirtual: boolean,
    ) => void
    useVirtualSlash: (
        state: GameState,
        source: GeneralInstance,
        targetIndex: number,
        opts?: Record<string, unknown>,
    ) => { error: string } | void
    trickTargetIndices: (state: GameState, general: GeneralInstance, name: TrickCardName) => number[]
    slashTargetIndices: (state: GameState, general: GeneralInstance) => number[]
}

let deps: Brawl33Deps = {
    executeVirtualTrick: () => undefined,
    useVirtualSlash: () => ({ error: '技能依赖未初始化' }),
    trickTargetIndices: () => [],
    slashTargetIndices: () => [],
}

export function initBrawl33Skills(d: Brawl33Deps): void {
    deps = d
}

const isSlashName = (name: string) => name === BasicCardName.ATTACK
    || name === BasicCardName.FIRE_SLASH
    || name === BasicCardName.THUNDER_SLASH
    || name === BasicCardName.ICE_SLASH

// ═════════════════════════════════════════════════════════════
// 荀粲 · 灼然
// ═════════════════════════════════════════════════════════════

/** 本阶段是否发生过「使用牌 / 获得牌」（WeakMap：随对局对象回收） */
const phaseActivity = new WeakMap<GameState, { used?: string; gained?: string }>()

registerCardUsedHook((state: GameState): void => {
    phaseActivity.set(state, { ...(phaseActivity.get(state) ?? {}), used: currentPhaseKey(state) })
})

registerCardGainHook((state: GameState): void => {
    phaseActivity.set(state, { ...(phaseActivity.get(state) ?? {}), gained: currentPhaseKey(state) })
})

/** 装备区 / 判定区里的一张牌（灼然①的成本） */
function fieldCardOf(general: GeneralInstance): Card | undefined {
    for (const slot of Object.values(general.equip ?? {})) if (slot) return slot as Card
    return general.judgeZone[0]
}

const runZhuoran: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, ZHUORAN)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const phaseKey = currentPhaseKey(state)
    if (general.zhuoranPhase === phaseKey) return { error: '本阶段已发动过【灼然】' }
    const track = phaseActivity.get(state) ?? {}
    const quietPhase = track.used !== phaseKey && track.gained !== phaseKey
    const half = Math.ceil(general.hand.length / 2)
    const options: Array<{ action: string; label: string }> = []
    if (quietPhase && fieldCardOf(general)) {
        options.push({ action: 'zhuoran_candle', label: '将场上一张牌当【洞烛先机】使用' })
    }
    if (general.hp >= general.maxHp && half > 0) {
        options.push({ action: 'zhuoran_peach', label: `将${half}张手牌当【桃园结义】使用` })
    }
    if (general.hand.length === getHandLimit(general) && half > 0) {
        options.push({ action: 'zhuoran_chuyi', label: `将${half}张手牌当【出其不意】使用` })
    }
    if (options.length === 0) return { error: '当前没有满足条件的【灼然】用法' }
    options.push({ action: 'decline', label: '不发动' })
    askSkill(state, general, `${ZHUORAN}_use`, '灼然', '选择一项发动【灼然】', { options })
    return
}

registerSkillHandler(ZHUORAN, runZhuoran)

registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, `${ZHUORAN}_use`, ((state, general, pending, data) => {
    const action = String(data.action ?? '')
    state.pendingResponseQueue.shift()
    if (action === 'decline' || !action.startsWith('zhuoran_')) return
    const phaseKey = currentPhaseKey(state)
    general.zhuoranPhase = phaseKey
    const suit = CardSuit.HEART
    const value = 1
    if (action === 'zhuoran_candle') {
        const field = fieldCardOf(general)
        if (!field) return
        // 先从装备区 / 判定区移除
        for (const slot of Object.keys(general.equip ?? {})) {
            const c = (general.equip as Record<string, Card | undefined>)[slot]
            if (c?.id === field.id) {
                (general.equip as Record<string, Card | undefined>)[slot] = undefined
                break
            }
        }
        const ji = general.judgeZone.findIndex(c => c.id === field.id)
        if (ji >= 0) general.judgeZone.splice(ji, 1)
        state.discard.push(field)
        addLog(state, `【${getGeneralName(general)}】【灼然】将${cardFullName(field)}当【洞烛先机】使用`)
        deps.executeVirtualTrick(state, general, TrickCardName.CANDLE, suit, value, [], true)
        return
    }
    const need = Math.ceil(general.hand.length / 2)
    const paid = [...general.hand]
        .sort((a, b) => (a.value ?? 0) - (b.value ?? 0))
        .slice(0, need)
    general.hand = general.hand.filter(c => !paid.includes(c))
    state.discard.push(...paid)
    if (action === 'zhuoran_peach') {
        addLog(state, `【${getGeneralName(general)}】【灼然】将${paid.length}张手牌当【桃园结义】使用`)
        deps.executeVirtualTrick(state, general, TrickCardName.PEACH_GARDEN, suit, value, [], true)
        return
    }
    const cands = deps.trickTargetIndices(state, general, TrickCardName.CHUYI)
    if (cands.length === 0) {
        addLog(state, `【${getGeneralName(general)}】【灼然】没有【出其不意】的合法目标`)
        return
    }
    addLog(state, `【${getGeneralName(general)}】【灼然】将${paid.length}张手牌当【出其不意】使用`)
    askChooseTarget(state, general, `${ZHUORAN}_target`, '灼然', '选择【出其不意】的目标', cands,
        { zhuoranSuit: suit, zhuoranValue: value })
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${ZHUORAN}_target`, ((state, general, pending, data) => {
    const ctx = pending.context as Record<string, any>
    const cands = (ctx.candidateIndices as number[] | undefined) ?? []
    const idx = data.targetIndex as number | undefined
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择合法目标' }
    state.pendingResponseQueue.shift()
    const suit = (ctx.zhuoranSuit as CardSuit | undefined) ?? CardSuit.HEART
    const value = (ctx.zhuoranValue as number | undefined) ?? 1
    deps.executeVirtualTrick(state, general, TrickCardName.CHUYI, suit, value, [idx], true)
}) as ResponseHandler)

// ═════════════════════════════════════════════════════════════
// 刘兰芝 · 相赴
// ═════════════════════════════════════════════════════════════

const XIANG_ITEMS: Record<number, string> = { 1: '杀', 2: '酒', 3: '闪', 4: '桃' }

/** 按差值变化判定本次相赴的项：1 杀 / 2 酒 / 3 闪 / 4 桃 */
function xiangfuItemOf(d0: number, d1: number): number | undefined {
    if (d1 === d0) return 4
    if (d1 === 0) return 2
    if (d1 === -d0) return 3
    if (Math.sign(d1) === Math.sign(d0) && d1 !== 0) return 1
    return undefined
}

const runXiangfu: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, XIANGFU)) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const round = state.roundSerial ?? 0
    if (general.xiangfuRound !== round) {
        general.xiangfuRound = round
        general.xiangfuUsed = []
    }
    if ((general.xiangfuUsed ?? []).length >= 4) return { error: '本轮四项已全部发动过' }
    const candidates = state.generals
        .map((g, i) => ({ g, i }))
        .filter(({ g }) => g.alive && g !== general && getGeneralById(g.generalId)?.gender === 'male')
        .map(({ i }) => i)
    if (candidates.length === 0) return { error: '没有其他男性角色' }
    askChooseTarget(state, general, XIANGFU, '相赴', '选择一名其他男性角色交换手牌', candidates)
    return
}

registerSkillHandler(XIANGFU, runXiangfu)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, XIANGFU, ((state, general, pending, data) => {
    const cands = ((pending.context as Record<string, any>).candidateIndices as number[] | undefined) ?? []
    const idx = data.targetIndex as number | undefined
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择一名其他男性角色' }
    const target = state.generals[idx]
    if (!target?.alive) return { error: '目标无效' }
    state.pendingResponseQueue.shift()
    const d0 = general.hand.length - target.hand.length
    const lowOf = (g: GeneralInstance) => {
        const sorted = [...g.hand].sort((a, b) => (a.value ?? 0) - (b.value ?? 0))
        return sorted[0]
    }
    const give = (from: GeneralInstance, to: GeneralInstance) => {
        const card = lowOf(from)
        if (!card) return false
        from.hand.splice(from.hand.indexOf(card), 1)
        to.hand.push(card)
        addLog(state, `【${getGeneralName(from)}】将${cardFullName(card)}交给【${getGeneralName(to)}】`)
        return true
    }
    if (d0 > 0) {
        if (!give(general, target)) return
    } else if (d0 < 0) {
        if (!give(target, general)) return
    } else {
        if (!give(general, target)) return
        if (!give(target, general)) return
    }
    const d1 = general.hand.length - target.hand.length
    const item = xiangfuItemOf(d0, d1)
    if (item === undefined) {
        addLog(state, `【${getGeneralName(general)}】【相赴】手牌差由${d0}变为${d1}，不满足任何项`)
        return
    }
    const used = general.xiangfuUsed ?? []
    if (used.includes(item)) {
        addLog(state, `【${getGeneralName(general)}】【相赴】手牌差由${d0}变为${d1}，对应【${XIANG_ITEMS[item]}】本轮已发动过`)
        return
    }
    general.xiangfuUsed = [...used, item]
    // 一心：记录/迁移“相赴”目标
    if (hasSkill(general, YIXIN)) {
        const prev = general.yixinTargetIdx
        if (prev !== undefined && prev !== idx) {
            const old = state.generals[prev]
            if (old?.alive) {
                old.acquiredSkills = (old.acquiredSkills ?? []).filter(id => id !== XIANGFU)
            }
        }
        general.yixinTargetIdx = idx
        target.acquiredSkills = [...new Set([...(target.acquiredSkills ?? []), XIANGFU])]
    }
    addLog(state, `【${getGeneralName(general)}】【相赴】手牌差${d0}→${d1}，视为使用【${XIANG_ITEMS[item]}】`)
    if (item === 1) {
        const cands = deps.slashTargetIndices(state, general)
        if (cands.length === 0) {
            addLog(state, `【${getGeneralName(general)}】【相赴】没有合法【杀】目标`)
            return
        }
        askChooseTarget(state, general, `${XIANGFU}_slash`, '相赴', '选择【杀】的目标', cands)
        return
    }
    if (item === 2) {
        general.wineDrunk = true
        addLog(state, `【${getGeneralName(general)}】【相赴】视为使用【酒】，本回合下一张【杀】伤害+1`)
        return
    }
    if (item === 4) {
        if (general.hp < general.maxHp) {
            recoverHp(state, general, 1)
            addLog(state, `【${getGeneralName(general)}】【相赴】视为使用【桃】，回复1点体力`)
        } else {
            addLog(state, `【${getGeneralName(general)}】【相赴】视为使用【桃】，体力已满`)
        }
        return
    }
    addLog(state, `【${getGeneralName(general)}】【相赴】视为使用【闪】（没有响应窗口，仅记录）`)
}) as ResponseHandler)

registerSkillResponse(ResponseType.SKILL_CHOOSE_TARGET, `${XIANGFU}_slash`, ((state, general, pending, data) => {
    const cands = ((pending.context as Record<string, any>).candidateIndices as number[] | undefined) ?? []
    const idx = data.targetIndex as number | undefined
    if (idx === undefined || !cands.includes(idx)) return { error: '请选择【杀】的目标' }
    state.pendingResponseQueue.shift()
    const result = deps.useVirtualSlash(state, general, idx, { label: '（相赴）' })
    if (result && 'error' in result) addLog(state, `【${getGeneralName(general)}】【相赴】${result.error}`)
}) as ResponseHandler)
