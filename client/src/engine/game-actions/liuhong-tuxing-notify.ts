/**
 * 刘宏【图兴】废除装备栏通知的共享小模块。
 * 独立于刘宏技能主文件，避免被其他结算模块引用时形成 base ↔ card-play 循环导入。
 */
import { EquipSlot, GameState, GeneralInstance } from 'sgsoffline-shared'
import { addLog } from '../game-state'
import { getGeneralName } from '../generals'
import { changeMaxHp, hasSkill, recoverHp } from './base'

const TUXING = 'liuhong_tuxing'

const SLOT_ORDER = [
    EquipSlot.WEAPON, EquipSlot.ARMOR, EquipSlot.PLUS_HORSE, EquipSlot.MINUS_HORSE, EquipSlot.TREASURE,
] as const

const SLOT_LABELS: Record<string, string> = {
    [EquipSlot.WEAPON]: '武器',
    [EquipSlot.ARMOR]: '防具',
    [EquipSlot.PLUS_HORSE]: '+1马',
    [EquipSlot.MINUS_HORSE]: '-1马',
    [EquipSlot.TREASURE]: '宝物',
}

export function notifyLiuhongTuxingAbolish(
    state: GameState,
    owner: GeneralInstance,
    newlyAbolished: EquipSlot[],
): void {
    if (!owner?.alive || !hasSkill(owner, TUXING)) return
    const name = getGeneralName(owner)
    for (const slot of newlyAbolished) {
        changeMaxHp(state, owner, 1)
        recoverHp(state, owner, 1)
        addLog(state, `【${name}】【图兴】废除${SLOT_LABELS[slot] ?? ''}栏：体力上限+1并回复1点体力（${owner.hp}/${owner.maxHp}）`)
    }
    if (owner.liuhongTuxingAllDone) return
    if (!SLOT_ORDER.every(s => (owner.abolishedSlots ?? []).includes(s))) return
    owner.liuhongTuxingAllDone = true
    changeMaxHp(state, owner, -4)
    addLog(state, `【${name}】【图兴】所有装备栏均已废除：减4点体力上限，本局游戏造成的伤害+1（${owner.hp}/${owner.maxHp}）`)
}