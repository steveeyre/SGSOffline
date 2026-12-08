/**
 * 牌面插画映射：项目牌名（shared/src/types/cards.ts） → /image/card 下的 QS 牌 id。
 *
 * 素材本体不入库（见仓库 .gitignore），缺失时 PlayingCard 只显示牌框与文字，
 * 因此这里保持纯映射，不做存在性判断。
 *
 * 对照关系来自 public/audio/README.md §3.2，两套 id 命名基本一致，
 * 差异集中在 attack→slash、dodge→jink、draw_two→ex_nihilo 这类历史命名。
 * ±1 马共用 plus_horse / minus_horse 两个牌名，插画按花色点数区分，见 HORSE_IMAGE。
 */
import { CardSuit, EquipmentCardName } from 'sgsoffline-shared'

export const CARD_IMAGE: Record<string, string> = {
    // ── 基本牌 ──
    attack: '/image/card/slash.jpg',
    fire_slash: '/image/card/fire_slash.jpg',
    thunder_slash: '/image/card/thunder_slash.jpg',
    ice_slash: '/image/card/ice_slash.jpg',
    assassinate: '/image/card/yj_stabs_slash.jpg',
    dodge: '/image/card/jink.jpg',
    peach: '/image/card/peach.jpg',
    wine: '/image/card/analeptic.jpg',

    // ── 锦囊牌 ──
    draw_two: '/image/card/ex_nihilo.jpg',
    dismantle: '/image/card/dismantlement.jpg',
    steal: '/image/card/snatch.jpg',
    duel: '/image/card/duel.jpg',
    barbarians: '/image/card/savage_assault.jpg',
    arrows: '/image/card/archery_attack.jpg',
    peach_garden: '/image/card/god_salvation.jpg',
    harvest: '/image/card/amazing_grace.jpg',
    negate: '/image/card/nullification.jpg',
    borrow_sword: '/image/card/collateral.jpg',
    overindulgence: '/image/card/indulgence.jpg',
    supply_shortage: '/image/card/supply_shortage.jpg',
    fire_attack: '/image/card/fire_attack.jpg',
    iron_chain: '/image/card/iron_chain.jpg',
    lightning: '/image/card/lightning.jpg',
    candle: '/image/card/dongzhuxianji.jpg',
    near_far: '/image/card/zhujinqiyuan.jpg',
    binglin: '/image/card/_ov_binglinchengxia.jpg',
    chuyi: '/image/card/chuqibuyi.jpg',
    shushang: '/image/card/yj_shushangkaihua.jpg',
    shuiyan: '/image/card/drowning.jpg',
    chenhuo: '/image/card/yj_chenhuodajie.jpg',
    tuixin: '/image/card/yj_tuixinzhifu.jpg',

    // ── 装备牌 ──
    crossbow: '/image/card/crossbow.jpg',
    double_swords: '/image/card/double_sword.jpg',
    qinggang_sword: '/image/card/qinggang_sword.jpg',
    ice_sword: '/image/card/ice_sword.jpg',
    zhangba_spear: '/image/card/spear.jpg',
    green_dragon: '/image/card/blade.jpg',
    stone_axe: '/image/card/axe.jpg',
    fangtian_halberd: '/image/card/halberd.jpg',
    kylin_bow: '/image/card/kylin_bow.jpg',
    guding_blade: '/image/card/guding_blade.jpg',
    zhuque_fan: '/image/card/fan.jpg',
    eight_trigrams: '/image/card/eight_diagram.jpg',
    nioh_shield: '/image/card/renwang_shield.jpg',
    vine: '/image/card/vine.jpg',
    silver_lion: '/image/card/silver_lion.jpg',
}

/**
 * ±1 马的插画：牌名只有 plus_horse / minus_horse，所以按「牌名 + 花色 + 点数」区分。
 * 键为 `牌名|花色|点数`，与 cards.ts 里牌堆的坐骑条目一一对应。
 */
export const HORSE_IMAGE: Record<string, string> = {
    // -1 马（进攻马）
    [`${EquipmentCardName.MINUS_HORSE}|${CardSuit.HEART}|5`]: '/image/card/chitu.jpg',              // ♥5 赤兔
    [`${EquipmentCardName.MINUS_HORSE}|${CardSuit.SPADE}|13`]: '/image/card/dayuan.jpg',            // ♠K 大宛
    [`${EquipmentCardName.MINUS_HORSE}|${CardSuit.DIAMOND}|13`]: '/image/card/zixing.jpg',          // ♦K 紫骍
    // +1 马（防御马）
    [`${EquipmentCardName.PLUS_HORSE}|${CardSuit.CLUB}|5`]: '/image/card/dilu.jpg',                 // ♣5 的卢
    [`${EquipmentCardName.PLUS_HORSE}|${CardSuit.SPADE}|5`]: '/image/card/jueying.jpg',             // ♠5 绝影
    [`${EquipmentCardName.PLUS_HORSE}|${CardSuit.DIAMOND}|13`]: '/image/card/hualiu.jpg',           // ♦K 骅骝
    [`${EquipmentCardName.PLUS_HORSE}|${CardSuit.HEART}|13`]: '/image/card/zhuahuangfeidian.jpg',   // ♥K 爪黄飞电
}

export function horseKey(name: string, suit: CardSuit, value: number): string {
    return `${name}|${suit}|${value}`
}

/** 牌面插画：±1 马要看花色点数（同一个牌名对应多张不同的坐骑牌） */
export function cardImageOf(name: string, suit?: CardSuit, value?: number): string | undefined {
    if (name === EquipmentCardName.PLUS_HORSE || name === EquipmentCardName.MINUS_HORSE) {
        if (suit === undefined || value === undefined) return undefined
        return HORSE_IMAGE[horseKey(name, suit, value)]
    }
    return CARD_IMAGE[name]
}
