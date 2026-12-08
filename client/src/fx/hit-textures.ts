/** QS 命中贴图：素材缺失时 img onError 自行移除，退回 canvas 特效 */
export type HitTexture = 'slash' | 'fire' | 'ice' | 'lightning' | 'nullification'

export const HIT_TEXTURE: Record<HitTexture, string> = {
    slash: '/image/system/animation/slash.png',
    fire: '/image/system/animation/fire.png',
    ice: '/image/system/animation/ice.png',
    lightning: '/image/system/animation/lightning.png',
    nullification: '/image/system/animation/nullification.png',
}
