/**
 * 技能实现：SP华佗 · 灭害（乱斗池新增）。
 *
 * 灭害 = 两张牌当「无距离、不计入次数限制」的刺【杀】使用 + 结算后的团队回复。
 * 前半段复用 useVirtualSlash（走完整【杀】结算：防具、闪、伤害加成），
 * 只把虚拟牌标记成 stab（刺【杀】：被【闪】抵消后须弃一张手牌，否则仍受伤）。
 *
 * 后半段「于此【杀】的使用流程中正面朝上失去过牌的已受伤角色」没有现成的时机钩子：
 * 与定品（势陈群）的失去牌统计同口径，用手牌 + 装备的牌 id 差集判定，
 * 基准在虚拟【杀】生成时（两张牌已支付、尚未结算）拍下，
 * 因此不把「用掉的那两张牌」算成流程中的失去，也不受使用前的任何变动影响。
 * 引擎里没有暗置牌的路径，所以差集里的失去一律视为正面朝上。
 */
import { Card, GameState, GeneralInstance, TurnPhase } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { cardFullName, isStabSlash } from '../card-utils'
import { getGeneralName } from '../generals'
import { registerSkillHandler, type SkillHandler } from '../skill-registry'
import { hasSkill, indexOfGeneral, recoverHp, seatOrderFrom } from './base'
import { kongchengBlocksTarget } from '../target-predicates'
import { drawForGeneral, removeCardFromHandOrEquip } from './damage'

export interface HuatuoSpDeps {
    /** 视为使用一张【杀】（由 index.ts 注入） */
    useVirtualSlash: (
        state: GameState,
        source: GeneralInstance,
        targetIndex: number,
        opts?: Record<string, unknown>,
    ) => { error: string } | void
}

let deps: HuatuoSpDeps

export function initHuatuoSp(d: HuatuoSpDeps): void {
    deps = d
}

/** 灭害的结算跟踪：本张虚拟【杀】的 id + 生成瞬间每人的手牌/装备快照 */
interface MiehaiTrack {
    cardId: string
    ownerIndex: number
    baseline: Map<number, Set<string>>
}

const miehaiTrack = new WeakMap<GameState, MiehaiTrack>()

function snapshotCards(state: GameState): Map<number, Set<string>> {
    const snap = new Map<number, Set<string>>()
    state.generals.forEach((g, i) => {
        const ids = new Set<string>(g.hand.map(c => c.id))
        for (const c of Object.values(g.equip)) if (c) ids.add(c.id)
        snap.set(i, ids)
    })
    return snap
}

const runMiehai: SkillHandler = (state, general, data) => {
    if (!hasSkill(general, 'huatuo_sp_miehai')) return { error: '你没有此技能' }
    if (state.turnPhase !== TurnPhase.ACTION || state.activeGeneralIndex !== indexOfGeneral(state, general)) {
        return { error: '只能在你的出牌阶段发动' }
    }
    const ids = [...new Set(data.cardIds ?? [])]
    if (ids.length !== 2) return { error: '需要选择两张牌' }
    const targetIdx = (data.targetIndices ?? [])[0]
    const target = targetIdx !== undefined ? state.generals[targetIdx] : undefined
    if (!target?.alive) return { error: '请选择一名其他角色' }
    if (target === general) return { error: '不能对自己使用【杀】' }
    // 先把会被引擎拒掉的两种情况拦在支付之前：空城 / 謇谔②（抵消牌后本回合不能再成为目标）
    if (kongchengBlocksTarget(target)) {
        return { error: `【${getGeneralName(target)}】发动【空城】，不能被【杀】指定` }
    }
    if (target.jianEImmuneThisTurn === true) {
        return { error: `【${getGeneralName(target)}】发动【謇谔】，本回合不能成为牌的目标` }
    }
    const paid: Card[] = []
    for (const id of ids) {
        const removed = removeCardFromHandOrEquip(state, general, id)
        if ('error' in removed) return removed
        paid.push(removed)
    }
    addLog(state, `【${getGeneralName(general)}】【灭害】将${paid.map(c => cardFullName(c)).join('、')}当刺【杀】使用`)
    const result = deps.useVirtualSlash(state, general, targetIdx!, {
        noRange: true,
        noLimit: true,
        label: '（灭害）',
        onCreated: (vc: Card) => {
            vc.stab = true
            miehaiTrack.set(state, {
                cardId: vc.id,
                ownerIndex: indexOfGeneral(state, general),
                baseline: snapshotCards(state),
            })
        },
    })
    if (result && 'error' in result) {
        // 视为使用被规则拦下（止息 / 屯储等）：退回支付的两张牌，避免白丢
        for (const card of paid) {
            const idx = state.discard.findIndex(c => c.id === card.id)
            if (idx >= 0) state.discard.splice(idx, 1)
            general.hand.push(card)
        }
        return result
    }
    return
}

registerSkillHandler('huatuo_sp_miehai', runMiehai)

/**
 * 灭害的结算后效果：本张刺【杀】结算完毕，给流程中失去过牌的已受伤角色补牌回血。
 * 由 index.ts 的 noteSlashTargetResolved（所有目标结算完）调用。
 */
export function maybeMiehaiSlashResolved(state: GameState, card: Card | undefined): void {
    if (!card || !isStabSlash(card)) return
    const track = miehaiTrack.get(state)
    if (!track || track.cardId !== card.id) return
    miehaiTrack.delete(state)
    const owner = state.generals[track.ownerIndex]
    if (!owner) return
    const hit = state.generals.filter((g, i) => {
        if (!g.alive || g.hp >= g.maxHp) return false
        const before = track.baseline.get(i)
        if (!before) return false
        const now = new Set<string>(g.hand.map(c => c.id))
        for (const c of Object.values(g.equip)) if (c) now.add(c.id)
        return [...before].some(id => !now.has(id))
    })
    if (hit.length === 0) return
    for (const general of seatOrderFrom(state, owner, hit)) {
        const drawn = drawForGeneral(state, general, 2)
        general.hand.push(...drawn)
        const healed = recoverHp(state, general, 1)
        addLog(state, `【灭害】：【${getGeneralName(general)}】于此刺【杀】的使用流程中失去过牌，摸${drawn.length}张牌${healed > 0 ? `并回复${healed}点体力` : ''}`)
    }
}
