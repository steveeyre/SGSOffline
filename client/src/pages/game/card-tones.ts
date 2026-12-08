import type { LineTone } from '../../fx/FxLayer'
import type { HitTexture } from '../../fx/hit-textures'

/**
 * 按牌名判断引导线配色：杀 / 决斗朱砂，装备花青，其余锦囊紫墨。
 * 出牌特效（use-play-fx）与拖拽引导线共用这一套，拖起来看到的颜色就是牌打出去的颜色。
 */
export function lineToneOf(cardName: string): LineTone {
    const t = cardName.replace(/[【】\s]/g, '')
    if (t.includes('杀') || t.includes('决斗')) return 'slash'
    if (/[刀剑弓斧矛扇甲马]/.test(t)) return 'equip'
    return 'trick'
}

/** 伤害命中贴图：只在「杀」系牌上叠，锦囊/技能伤害继续用 canvas 冲击波。
    入参既可能是枚举值（fx 事件，attack/fire_slash），也可能是日志里的「♠7杀」。 */
export function hitTextureOf(cardName: string | undefined): HitTexture | undefined {
    if (!cardName) return undefined
    switch (cardName) {
        case 'fire_slash': return 'fire'
        case 'thunder_slash': return 'lightning'
        case 'ice_slash': return 'ice'
        case 'attack':
        case 'assassinate': return 'slash'
        default: break
    }
    if (cardName.includes('火杀')) return 'fire'
    if (cardName.includes('雷杀')) return 'lightning'
    if (cardName.includes('冰杀')) return 'ice'
    if (cardName.includes('杀')) return 'slash'
    return undefined
}

/** 拖拽引导线的实际取色（FX 层自己按 FLY_SKIN 取色，这里只服务 SVG 拖拽层） */
export const LINE_TONE_COLOR: Record<LineTone, string> = {
    slash: '#b4452f',
    trick: '#6b4a86',
    equip: '#3c5f77',
    skill: '#a8802f',
    negate: '#4a7d8c',
}
