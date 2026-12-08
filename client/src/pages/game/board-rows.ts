/**
 * 武将行的绘制顺序。
 *
 * 座次按逆时针排列（下标递增）。我方（1 号位）固定画在下方，
 * 于是"下一个行动的人"应该出现在右上角——敌将行必须整体反转，
 * 否则二号位会画到左上，看上去就像顺序反了。
 */
import { Faction, GameVariant, isSpireVariant } from 'sgsoffline-shared'

/** 敌将行是否需要镜像 */
export function shouldMirrorOppRow(mode: string | undefined, variant: GameVariant | undefined, myFaction?: Faction | null): boolean {
    if (!myFaction) return false
    // 我方在上排（冷色）时，上下两排要一起翻，敌将行同样反转
    if (myFaction !== Faction.WARM) return true
    // 斗地主与爬塔都是"我方单排在下方"：地主局与爬塔战斗同理
    return mode === 'doudizhu' || isSpireVariant(variant)
}

/** 按座次取敌将行的绘制顺序：需要镜像时从左到右是数组倒序 */
export function oppRowOrder<T>(raw: T[], mode: string | undefined, variant: GameVariant | undefined, myFaction?: Faction | null): T[] {
    return shouldMirrorOppRow(mode, variant, myFaction) ? [...raw].reverse() : [...raw]
}
