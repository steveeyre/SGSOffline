/**
 * 牌面插画映射：项目牌名（shared/src/types/cards.ts） → /image/card 下的图片。
 *
 * 素材本体不入库（见仓库 .gitignore），缺失时 PlayingCard 只显示牌框与文字，
 * 因此这里保持纯映射，不做存在性判断。
 *
 * 全彩版（colorful_version/）取自贴吧「三国杀diy吧」吧友手牌卡图，文件名按牌名拼音，
 * 与 QS 素材 id 不是一套；语音/特效仍按 QS id 命名，见 CARD_MEDIA_ID。
 * 全彩版没覆盖的牌（刺杀、爬塔 7 张锦囊）继续用旧的 /image/card 素材。
 *
 * ±1 马共用 plus_horse / minus_horse 两个牌名，插画按花色点数区分，见 HORSE_IMAGE。
 */
import { CardSuit, EquipmentCardName } from 'sgsoffline-shared'

const FULL = '/image/card/colorful_version'

export const CARD_IMAGE: Record<string, string> = {
    // ── 基本牌 ──
    attack: `${FULL}/sha.jpg`,
    fire_slash: `${FULL}/huosha.jpg`,
    thunder_slash: `${FULL}/leisha.jpg`,
    ice_slash: `${FULL}/bingsha.jpg`,
    assassinate: '/image/card/yj_stabs_slash.jpg',
    dodge: `${FULL}/shan.jpg`,
    peach: `${FULL}/tao.jpg`,
    wine: `${FULL}/jiu.jpg`,
    // 毒（用间篇）：全彩版没有，沿用仓库里已有的用间篇素材
    poison: '/image/card/yj_poison.jpg',
    shadow: '/image/card/_kezhuan_ying.jpg',

    // ── 锦囊牌 ──
    draw_two: `${FULL}/wuzhongshengyou.jpg`,
    dismantle: `${FULL}/guohechaiqiao.jpg`,
    steal: `${FULL}/shunshouqianyang.jpg`,
    duel: `${FULL}/juedou.jpg`,
    barbarians: `${FULL}/nanmanruqin.jpg`,
    arrows: `${FULL}/wanjianqifa.jpg`,
    peach_garden: `${FULL}/taoyuanjieyi.jpg`,
    harvest: `${FULL}/wugufengdeng.jpg`,
    negate: `${FULL}/wuxiekeji.jpg`,
    borrow_sword: `${FULL}/jiedaosharen.jpg`,
    overindulgence: `${FULL}/lebusishu.jpg`,
    supply_shortage: `${FULL}/bingliangcunduan.jpg`,
    fire_attack: `${FULL}/huogong.jpg`,
    iron_chain: `${FULL}/tiesuolianhuan.jpg`,
    lightning: `${FULL}/shandian.jpg`,
    candle: '/image/card/dongzhuxianji.jpg',
    near_far: '/image/card/zhujinqiyuan.jpg',
    far_reach: `${FULL}/yuanjiaojingong.jpg`,
    binglin: '/image/card/_ov_binglinchengxia.jpg',
    chuyi: '/image/card/chuqibuyi.jpg',
    shushang: '/image/card/yj_shushangkaihua.jpg',
    shuiyan: `${FULL}/shuiyanqijun.jpg`,
    chenhuo: '/image/card/yj_chenhuodajie.jpg',
    tuixin: '/image/card/yj_tuixinzhifu.jpg',
    // 瞒天过海（董昭）：扩展牌按 QS 素材 id 命名，与 binglin 同一条口径
    mantian_guohai: '/image/card/_ov_mantianguohai.jpg',
    // EX 锦囊（加强版开关开启时入堆）
    diaohu_lishan: `${FULL}/diaohulishan.jpg`,
    yiyi_dailao: `${FULL}/yiyidailao.jpg`,

    // ── 装备牌 ──
    crossbow: `${FULL}/zhugeliannu.jpg`,
    double_swords: `${FULL}/cixiongshuanggujian.jpg`,
    qinggang_sword: `${FULL}/qinggangjian.jpg`,
    ice_sword: `${FULL}/hanbingjian.jpg`,
    zhangba_spear: `${FULL}/zhangbashemao.jpg`,
    green_dragon: `${FULL}/qinglongyanyuedao.jpg`,
    stone_axe: `${FULL}/guanshifu.jpg`,
    fangtian_halberd: `${FULL}/fangtianhuaji.jpg`,
    kylin_bow: `${FULL}/qilingong.jpg`,
    guding_blade: `${FULL}/gudingdao.jpg`,
    zhuque_fan: `${FULL}/zhuqueyushan.jpg`,
    eight_trigrams: `${FULL}/baguazhen.jpg`,
    nioh_shield: `${FULL}/renwangdun.jpg`,
    vine: `${FULL}/tengjia.jpg`,
    silver_lion: `${FULL}/baiyinshizi.jpg`,

    // ── 宝物牌 ──
    // 全彩版没有宝物，用作者提供的手牌卡图（文件名是拼音，木牛流马是 png）
    muniu_liuma: '/image/card/muniuliuma.png',
    yuxi: '/image/card/yuxi.jpg',
    dinglan_pearl: '/image/card/dinglanyemingzhu.jpg',
    liulong_canjia: '/image/card/liulongcanjia.jpg',
    zhaogu_mirror: '/image/card/zhaogujing.jpg',
}

/**
 * 牌名 → QS 素材 id：出牌语音（audio/card/<性别>/<id>.ogg）、装备音与特效帧都按这套 id 命名。
 * 全彩版插画改成拼音文件名后 basename 不再等于素材 id，所以这里单独留一份对照，
 * 避免改图把语音一起改断。
 */
export const CARD_MEDIA_ID: Record<string, string> = {
    attack: 'slash',
    fire_slash: 'fire_slash',
    thunder_slash: 'thunder_slash',
    ice_slash: 'ice_slash',
    assassinate: 'yj_stabs_slash',
    dodge: 'jink',
    peach: 'peach',
    wine: 'analeptic',
    poison: 'yj_poison',

    draw_two: 'ex_nihilo',
    dismantle: 'dismantlement',
    steal: 'snatch',
    duel: 'duel',
    barbarians: 'savage_assault',
    arrows: 'archery_attack',
    peach_garden: 'god_salvation',
    harvest: 'amazing_grace',
    negate: 'nullification',
    borrow_sword: 'collateral',
    overindulgence: 'indulgence',
    supply_shortage: 'supply_shortage',
    fire_attack: 'fire_attack',
    iron_chain: 'iron_chain',
    lightning: 'lightning',
    candle: 'dongzhuxianji',
    near_far: 'zhujinqiyuan',
    far_reach: 'yuanjiaojingong',
    binglin: '_ov_binglinchengxia',
    mantian_guohai: '_ov_mantianguohai',
    diaohu_lishan: 'diaohulishan',
    yiyi_dailao: 'yiyidailao',
    chuyi: 'chuqibuyi',
    shushang: 'yj_shushangkaihua',
    shuiyan: 'drowning',
    chenhuo: 'yj_chenhuodajie',
    tuixin: 'yj_tuixinzhifu',

    crossbow: 'crossbow',
    double_swords: 'double_sword',
    qinggang_sword: 'qinggang_sword',
    ice_sword: 'ice_sword',
    zhangba_spear: 'spear',
    green_dragon: 'blade',
    stone_axe: 'axe',
    fangtian_halberd: 'halberd',
    kylin_bow: 'kylin_bow',
    guding_blade: 'guding_blade',
    zhuque_fan: 'fan',
    eight_trigrams: 'eight_diagram',
    nioh_shield: 'renwang_shield',
    vine: 'vine',
    silver_lion: 'silver_lion',
}

/**
 * ±1 马的插画：牌名只有 plus_horse / minus_horse，所以按「牌名 + 花色 + 点数」区分。
 * 键为 `牌名|花色|点数`，与 cards.ts 里牌堆的坐骑条目一一对应。
 */
export const HORSE_IMAGE: Record<string, string> = {
    // -1 马（进攻马）
    [`${EquipmentCardName.MINUS_HORSE}|${CardSuit.HEART}|5`]: `${FULL}/chitu.jpg`,              // ♥5 赤兔
    [`${EquipmentCardName.MINUS_HORSE}|${CardSuit.SPADE}|13`]: `${FULL}/dawan.jpg`,             // ♠K 大宛
    [`${EquipmentCardName.MINUS_HORSE}|${CardSuit.DIAMOND}|13`]: `${FULL}/zixing.jpg`,          // ♦K 紫骍
    // +1 马（防御马）
    [`${EquipmentCardName.PLUS_HORSE}|${CardSuit.CLUB}|5`]: `${FULL}/dilu.jpg`,                 // ♣5 的卢
    [`${EquipmentCardName.PLUS_HORSE}|${CardSuit.SPADE}|5`]: `${FULL}/jueying.jpg`,             // ♠5 绝影
    [`${EquipmentCardName.PLUS_HORSE}|${CardSuit.DIAMOND}|13`]: `${FULL}/hualiu.jpg`,           // ♦K 骅骝
    [`${EquipmentCardName.PLUS_HORSE}|${CardSuit.HEART}|13`]: `${FULL}/zhuahuangfeidian.jpg`,   // ♥K 爪黄飞电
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

/** QS 素材 id：语音/装备音按这套 id 取文件，与插画文件名无关 */
export const SILENT_CARD_NAMES: ReadonlySet<string> = new Set([
    'shadow',
    'diaohu_lishan',
    'yiyi_dailao',
])

export function cardMediaIdOf(name: string): string | undefined {
    return CARD_MEDIA_ID[name]
}
