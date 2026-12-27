/**
 * 族王广 · 离论（重铸两张同名牌，然后可以使用其中一张）。
 *
 * 2026-12-09 从 `game-actions/index.ts` 迁出：登记与发起同处一文件。
 * 阶段限一次用 `currentPhaseKey` 判断，额外出牌阶段可以再发动。
 */
import { Card, GameState, GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { currentPhaseKey, equipCardsOf, hasSkill } from './base'
import { askPickCard } from './skill-primitives'
import { registerSkillHandler } from '../skill-registry'

function startLilun(state: GameState, general: GeneralInstance): { error: string } | void {
    if (!hasSkill(general, 'wangguang_zu_lilun')) return { error: '你没有此技能' }
    // 出牌阶段限一次：用阶段键判断，额外出牌阶段可以再发动
    const lilunKey = currentPhaseKey(state)
    if (general.lilunPhaseKey === lilunKey) return { error: '本阶段【离论】已发动过' }
    const pool = [...general.hand, ...equipCardsOf(general)]
    if (pool.length < 2) return { error: '至少需要两张手牌或装备区的牌' }
    if (general.lilunTurn !== state.turnSerial) {
        general.lilunTurn = state.turnSerial
        general.lilunNames = []
    }
    const used = new Set(general.lilunNames ?? [])
    const byName = new Map<string, Card[]>()
    // 离论：两张牌名相同的牌可以来自手牌区 + 装备区（如两张同名装备；不同名的马不行）
    for (const card of pool) {
        const key = String(card.name)
        if (used.has(key)) continue
        const arr = byName.get(key) ?? []
        arr.push(card)
        byName.set(key, arr)
    }
    const candidates = [...byName.values()].filter(arr => arr.length >= 2).flat()
    if (candidates.length === 0) return { error: '没有两张牌名相同、且本回合未重铸过的牌' }
    general.lilunPhaseKey = lilunKey
    addLog(state, `【${getGeneralName(general)}】发动【离论】`)
    askPickCard(state, general, 'wangguang_zu_lilun_pick', '离论', '选择两张牌名相同的牌重铸', {
        count: 2,
        mode: 'recast',
        candidateCardIds: candidates.map(c => c.id),
        extra: { allowEquip: true, exactCount: true, mandatory: true },
    })
}

registerSkillHandler('wangguang_zu_lilun', (state, general) => startLilun(state, general))
