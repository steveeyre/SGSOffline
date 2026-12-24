/**
 * 「牌名字数」工具（族钟会 / 族钟毓 / 族钟繇 用）
 *
 * 按牌名的中文字数计算：
 *   杀 / 火杀 / 雷杀 / 闪 / 桃 / 酒        = 1
 *   决斗 / 火攻 / 闪电                     = 2
 *   过河拆桥 / 顺手牵羊 / 无中生有 / 南蛮入侵 / 万箭齐发 /
 *   桃园结义 / 五谷丰登 / 乐不思蜀 / 兵粮寸断 /
 *   铁索连环 / 无懈可击 / 借刀杀人          = 4
 *   装备牌按装备名文字数（八卦阵=3、赤兔=2、诸葛连弩=4、青龙偃月刀=5 …）
 *
 * 基本牌的火杀/雷杀按 1 计（规则里「牌名字数」只看字数，火/雷是一字前缀）。
 * 坐骑牌在本引擎里统一为 plus_horse / minus_horse（显示为 “+1马”/“-1马”），
 * 按其代表的中文坐骑名（如 的卢）计 2 字。
 */
import { Card } from 'sgsoffline-shared'
import { cardNameOf } from './card-utils'

const CARD_NAME_LENGTH: Record<string, number> = {
    // ── 基本牌（火杀/雷杀/冰杀/刺杀 按 1 计）──
    attack: 1, fire_slash: 1, thunder_slash: 1, ice_slash: 1, assassinate: 1,
    dodge: 1, peach: 1, wine: 1, poison: 1,
    // ── 两字锦囊 ──
    duel: 2, fire_attack: 2, lightning: 2,
    // ── 四字锦囊 ──
    draw_two: 4, dismantle: 4, steal: 4, barbarians: 4, arrows: 4,
    peach_garden: 4, harvest: 4, negate: 4,
    overindulgence: 4, supply_shortage: 4, iron_chain: 4,
    borrow_sword: 4, mantian_guohai: 4, diaohu_lishan: 4, yiyi_dailao: 4,
    // ── 装备（按装备名文字数）──
    crossbow: 4,            // 诸葛连弩
    green_dragon: 5,        // 青龙偃月刀
    zhangba_spear: 4,       // 丈八蛇矛
    fangtian_halberd: 4,    // 方天画戟
    kylin_bow: 3,           // 麒麟弓
    double_swords: 5,       // 雌雄双股剑
    qinggang_sword: 3,      // 青釭剑
    ice_sword: 3,           // 寒冰剑
    stone_axe: 3,           // 贯石斧
    guding_blade: 3,        // 古锭刀
    zhuque_fan: 4,          // 朱雀羽扇
    eight_trigrams: 3,      // 八卦阵
    nioh_shield: 3,         // 仁王盾
    vine: 2,                // 藤甲
    silver_lion: 4,         // 白银狮子
    plus_horse: 2,          // 加一马（的卢一类，两字）
    minus_horse: 2,         // 减一马（赤兔一类，两字）
    // ── 宝物 ──
    muniu_liuma: 4,         // 木牛流马
    yuxi: 2,                // 玉玺
    dinglan_pearl: 5,       // 定澜夜明珠
    liulong_canjia: 4,      // 六龙骖驾
    zhaogu_mirror: 3,       // 照骨镜
}

/** 按牌名 id 取牌名字数（未登记的牌名退回按中文名文字数） */
export function cardNameLengthOf(name: string | undefined | null): number {
    if (!name) return 0
    const fixed = CARD_NAME_LENGTH[name]
    if (fixed !== undefined) return fixed
    return Math.max(1, String(cardNameOf(name)).length)
}

/** 取一张牌的牌名字数 */
export function cardNameLength(card: Pick<Card, 'name'> | undefined | null): number {
    return cardNameLengthOf(card ? String(card.name) : undefined)
}
