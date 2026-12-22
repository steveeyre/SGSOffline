/**
 * 出牌特效贴图：全部复用 `public/image/system/emotion` 里原有的逐帧 PNG（QS 素材），
 * 不再用 canvas 现画一套「大概像」的效果。
 *
 * 每个目录是一组帧（`0.png` … `N.png`），尺寸各不相同。尺寸按素材原尺寸的 1.3–1.6 倍取，
 * 放大太多会糊，所以这里逐项标定，而不是统一拉到某个值。
 */
import { EquipmentCardName } from 'sgsoffline-shared'

export type ClipDef = {
    /** `public/image/system/emotion` 下的目录名；以 `/` 开头时视为绝对资源路径 */
    dir: string
    /** 帧数（默认 `0.png` 起连续编号；给了 prefix 就是 `prefix0.png`…） */
    frames?: number
    /** 文件名前缀（`plate` → plate0.png…），对应 combo 那类带名字的帧 */
    prefix?: string
    /** 不按数字编号的素材（`blade_flash0.png`、`plate_ink.png` 这类），直接列文件名 */
    files?: string[]
    /** 播放时最长边的 CSS 像素 */
    size: number
    /** 叠加方式：刀光/雷火用 lighter 更亮，卡面图标用 source-over 保持原色 */
    blend?: 'lighter' | 'source-over'
    /** 播放时长（毫秒），缺省按帧数×38 */
    ms?: number
}

const SYSTEM = '/image/system/emotion'

/** 牌 id → 特效。键是牌的枚举 id（`attack` / `fire_slash`…），与 `cardNameOf` 一一对应 */
export const CARD_CLIPS: Record<string, ClipDef> = {
    // ── 基本牌：牌名书法戳 ──
    attack: { dir: 'slash', frames: 14, size: 280 },
    assassinate: { dir: 'slash', frames: 14, size: 280 },
    fire_slash: { dir: 'fire_slash', frames: 24, size: 340 },
    thunder_slash: { dir: 'thunder_slash', frames: 24, size: 340 },
    // 没有独立的冰杀帧，借用普通杀，属性靠命中贴图区分
    ice_slash: { dir: 'slash', frames: 14, size: 280 },
    dodge: { dir: 'jink', frames: 23, size: 340 },
    peach: { dir: 'peach', frames: 17, size: 300 },
    wine: { dir: 'analeptic', frames: 17, size: 300 },

    // ── 锦囊 ──
    draw_two: { dir: 'ex_nihilo', frames: 10, size: 280 },
    dismantle: { dir: 'dismantlement', frames: 8, size: 320 },
    steal: { dir: 'snatch', frames: 8, size: 280 },
    duel: { dir: 'duel', frames: 8, size: 300 },
    barbarians: { dir: 'savage_assault', frames: 8, size: 300 },
    arrows: { dir: 'archery_attack', frames: 10, size: 300 },
    peach_garden: { dir: 'god_salvation', frames: 12, size: 300 },
    harvest: { dir: 'military_aid', frames: 9, size: 240 },
    negate: { dir: 'nullification', frames: 8, size: 280 },
    borrow_sword: { dir: 'collateral', frames: 8, size: 280 },
    overindulgence: { dir: 'indulgence', frames: 8, size: 280 },
    supply_shortage: { dir: 'supply_shortage', frames: 8, size: 280 },
    fire_attack: { dir: 'fire_attack', frames: 10, size: 320 },
    iron_chain: { dir: 'iron_chain', frames: 8, size: 280 },
    lightning: { dir: 'lightning', frames: 7, size: 280 },
    shuiyan: { dir: 'drowning', frames: 8, size: 280 },

    // 装备牌素材里只有 `equipborder`（装备区高亮框，白色卡槽，161×37），放到牌桌正中会像一块白板，
    // 因此不在这里配帧：落桌动画贴在用牌者自己的装备条上播放（见 EQUIP_LAND 与 use-play-fx 的装备分支）
}

/** 延时锦囊/闪电贴到目标面板上的那一层光环（原素材带 `-effect` 后缀那一组） */
export const DELAYED_EFFECT: Record<string, ClipDef> = {
    overindulgence: { dir: 'indulgence-effect', frames: 10, size: 300 },
    supply_shortage: { dir: 'supply_shortage-effect', frames: 12, size: 300 },
    lightning: { dir: 'lightning-effect', frames: 12, size: 280 },
    /** 铁索连环：目标身上那一条「锁」链 */
    iron_chain: { dir: 'chain', frames: 21, size: 320 },
}

/** 武器专属攻杀：持这把武器出【杀】命中时，落点放的是武器本身的动作（溅火星 / 龙形 / 横扫） */
export const WEAPON_CLIPS: Record<string, ClipDef> = {
    crossbow: { dir: 'weapon/crossbow', frames: 25, size: 260 },
    green_dragon: { dir: 'weapon/blade', frames: 23, size: 280 },
    stone_axe: { dir: 'weapon/axe', frames: 26, size: 260 },
    double_swords: { dir: 'weapon/double_sword', frames: 25, size: 250 },
    zhuque_fan: { dir: 'weapon/fan', frames: 24, size: 250 },
    guding_blade: { dir: 'weapon/guding_blade', frames: 25, size: 250 },
    fangtian_halberd: { dir: 'weapon/halberd', frames: 25, size: 260 },
    ice_sword: { dir: 'weapon/ice_sword', frames: 25, size: 220 },
    kylin_bow: { dir: 'weapon/kylin_bow', frames: 26, size: 300 },
    zhangba_spear: { dir: 'weapon/spear', frames: 25, size: 240 },
    qinggang_sword: { dir: 'weapon/qinggang_sword', frames: 24, size: 250 },
}

/** 按装备牌 id 取武器攻杀帧；没配帧的（如霹雳车、马）返回 undefined，回落到普通命中贴图 */
export function weaponClipOf(cardName: string | undefined): ClipDef | undefined {
    return cardName ? WEAPON_CLIPS[cardName] : undefined
}

/** 装备牌 id（`crossbow` / `nioh_shield` …）：这类牌没有正中帧，落桌动画贴在自己的装备条上 */
const EQUIP_IDS = new Set<string>(Object.values(EquipmentCardName))

export function isEquipmentId(cardName: string | undefined): boolean {
    return !!cardName && EQUIP_IDS.has(cardName)
}

/** 哪些牌算【杀】类：只有杀类命中才吃武器特效（决斗、南蛮的伤害不走武器动作） */
const SLASH_CARDS = new Set(['attack', 'assassinate', 'fire_slash', 'thunder_slash', 'ice_slash'])

export function isSlashCard(id: string | undefined): boolean {
    return !!id && SLASH_CARDS.has(id)
}

/** 受伤：QS 的红色裂口闪光，垫在命中贴图/冲击波之上 */
export const DAMAGE_CLIP: ClipDef = { dir: 'damage', frames: 6, size: 210, ms: 320 }

/**
 * 装备落桌：`equipborder`（白色卡槽高亮框，12 帧 161×37）。
 * 素材是「一条装备槽」的形状，只在用牌者的装备条上贴，放正中会像一块白板。
 */
export const EQUIP_LAND: ClipDef = { dir: 'equipborder', frames: 12, size: 230, ms: 480 }

/** 阵亡：QS 的「魂散」蝴蝶帧，落在阵亡武将身上，和印章叠在一起 */
export const DEATH_CLIP: ClipDef = { dir: 'death', frames: 41, size: 260, ms: 1500 }

/** 濒死：一束救援光柱，落在求助的那名武将身上 */
export const REVIVE_CLIP: ClipDef = { dir: 'revive', frames: 18, size: 320, ms: 900 }

/**
 * 「无效」：`skill_nullify`（15 帧，书法的「无效」两字）。
 * 挂在被挡掉那张牌的目标身上——藤甲挡普通杀/万箭、仁王盾挡黑色杀都走这里；
 * 这类牌不结算也没有伤害事件，不挂这一版的话整张牌在界面上就是没发生。
 */
export const NULLIFY_CLIP: ClipDef = { dir: 'skill_nullify', frames: 15, size: 220, ms: 520 }

/** combo 素材是多图层拼装的（墨盘 + 虎符金印 + 刀光 + 连斩字），路径都在 animate 下 */
const COMBO = '/image/animate/mobile_effects/combo'

/** 击杀印记：combo 素材里的虎符金印，垫在「击杀 / 连斩」书法字后面 */
export const KILL_PLATE: ClipDef = {
    dir: COMBO,
    prefix: 'plate',
    frames: 10,
    size: 320,
    ms: 460,
}

/** 金印底下的那团墨：QS 先泼墨再盖章，画面才「砸」得住 */
export const KILL_INK: ClipDef = { dir: COMBO, files: ['plate_ink.png'], size: 430 }

/** 刀光：连杀时斜过金印的一道光 */
export const KILL_FLASH: ClipDef = {
    dir: COMBO,
    files: [0, 1, 2, 3, 4, 5, 6].map((i) => `blade_flash${i}.png`),
    size: 260,
    blend: 'lighter',
    ms: 300,
}

/** 连杀书法字：一杀「连」、二杀「双」、三杀「三」、四杀「四」，超过四杀继续用「四」 */
export const KILL_WORD: Record<number, ClipDef> = {
    1: { dir: COMBO, files: ['kill.png'], size: 210 },
    2: { dir: COMBO, files: ['double.png'], size: 220 },
    3: { dir: COMBO, files: ['triple.png'], size: 210 },
    4: { dir: COMBO, files: ['quadra.png'], size: 300 },
}

/** 首杀：全局第一次击杀（第一回合之内）单独盖一枚「首杀」 */
export const FIRST_BLOOD: ClipDef = { dir: COMBO, files: ['firstblood.png'], size: 320 }

/** 火系素材（`mobile_effects/violence`）：fire0…19 是横扫的火弧、boom0…4 是起爆闪光 */
const VIOLENCE = '/image/animate/mobile_effects/violence'

/** 火杀 / 火攻：整屏横扫的火弧，用 `screenClip` 拉到盖住桌子 */
export const FIRE_BURST: ClipDef = {
    dir: VIOLENCE,
    files: Array.from({ length: 20 }, (_, i) => `fire${i}.png`),
    size: 620,
    ms: 640,
    blend: 'lighter',
}

/** 起爆闪光：垫在火弧之前，让火「轰」起来 */
export const FIRE_BOOM: ClipDef = {
    dir: VIOLENCE,
    files: [0, 1, 2, 3, 4].map((i) => `boom${i}.png`),
    size: 420,
    ms: 380,
    blend: 'lighter',
}

/** 判定：绿勾 / 红叉，压在判定牌旁边，只在该技能判定规则明确时出 */
export const JUDGE_GOOD: ClipDef = { dir: 'judgegood', frames: 17, size: 150, ms: 560 }
export const JUDGE_BAD: ClipDef = { dir: 'judgebad', frames: 19, size: 150, ms: 560 }

/** 延时锦囊判定的结果宣判：素材本身就是「赢 / 没赢」两个字 */
export const JUDGE_WIN: ClipDef = { dir: 'success', frames: 19, size: 300, ms: 820 }
export const JUDGE_LOSE: ClipDef = { dir: 'no-success', frames: 19, size: 320, ms: 820 }

/** 牌的中文名 → 牌 id：日志路径只给中文名，靠这张表反查 */
const DISPLAY_NAMES: Record<string, string> = {
    杀: 'attack', 火杀: 'fire_slash', 雷杀: 'thunder_slash', 冰杀: 'ice_slash', 刺杀: 'assassinate',
    闪: 'dodge', 桃: 'peach', 酒: 'wine',
    无中生有: 'draw_two', 过河拆桥: 'dismantle', 顺手牵羊: 'steal', 决斗: 'duel',
    南蛮入侵: 'barbarians', 万箭齐发: 'arrows', 桃园结义: 'peach_garden', 五谷丰登: 'harvest',
    无懈可击: 'negate', 借刀杀人: 'borrow_sword', 乐不思蜀: 'overindulgence',
    兵粮寸断: 'supply_shortage', 火攻: 'fire_attack', 铁索连环: 'iron_chain', 闪电: 'lightning',
    水淹七军: 'shuiyan',
    // 爬塔扩展锦囊：素材库没有逐帧，落到「牌名横额 + 落点冲击波」；反查先补上，
    // 补帧时只改 CARD_CLIPS 一处，日志兜底路径不用再动
    洞烛先机: 'candle', 逐近弃远: 'near_far', 兵临城下: 'binglin', 出其不意: 'chuyi',
    树上开花: 'shushang', 趁火打劫: 'chenhuo', 推心置腹: 'tuixin',
    诸葛连弩: 'crossbow', 青龙偃月刀: 'green_dragon', 丈八蛇矛: 'zhangba_spear',
    方天画戟: 'fangtian_halberd', 麒麟弓: 'kylin_bow', 雌雄双股剑: 'double_swords',
    青釭剑: 'qinggang_sword', 寒冰剑: 'ice_sword', 贯石斧: 'stone_axe', 古锭刀: 'guding_blade',
    朱雀羽扇: 'zhuque_fan', 八卦阵: 'eight_trigrams', 仁王盾: 'nioh_shield', 藤甲: 'vine',
    白银狮子: 'silver_lion',
}

const BY_DISPLAY: Record<string, string> = { ...DISPLAY_NAMES }

/** 按牌 id 取特效 */
export function clipOfCard(id: string | undefined): ClipDef | undefined {
    return id ? CARD_CLIPS[id] : undefined
}

/** 中文牌名 → 牌 id（日志路径只给中文名；归一化规则与 clipOfDisplayName 同一份） */
export function cardIdOfDisplayName(name: string | undefined): string | undefined {
    if (!name) return undefined
    return BY_DISPLAY[name.replace(/[♠♥♣♦0-9AJQK【】\s]/g, '')]
}

/** 按中文牌名取特效（日志路径：可能带花色点数前缀，先剥掉再匹配） */
export function clipOfDisplayName(name: string | undefined): ClipDef | undefined {
    return clipOfCard(cardIdOfDisplayName(name))
}

/** 帧缓存：同一组帧只加载一次，多张牌连续出也能立刻播 */
const frameCache = new Map<string, HTMLImageElement[]>()

export function framesOf(def: ClipDef): HTMLImageElement[] {
    const key = `${def.dir}#${def.prefix ?? ''}#${def.files ? def.files.join('|') : (def.frames ?? 0)}`
    const cached = frameCache.get(key)
    if (cached) return cached
    const base = def.dir.startsWith('/') ? def.dir : `${SYSTEM}/${def.dir}`
    const names = def.files ?? Array.from({ length: def.frames ?? 0 }, (_, i) => `${def.prefix ?? ''}${i}.png`)
    const list: HTMLImageElement[] = []
    for (const file of names) {
        const img = new Image()
        img.src = `${base}/${file}`
        img.decoding = 'async'
        list.push(img)
    }
    frameCache.set(key, list)
    return list
}

/** 开局预热最常见的几组帧：避免第一次出牌时动画还没解码、只看到半张牌 */
export function preloadCommonClips(): void {
    for (const id of ['attack', 'dodge', 'peach', 'wine', 'fire_slash', 'thunder_slash', 'duel']) {
        const def = CARD_CLIPS[id]
        if (def) framesOf(def)
    }
    framesOf(KILL_PLATE)
    framesOf(KILL_INK)
    framesOf(KILL_FLASH)
    for (const def of Object.values(KILL_WORD)) framesOf(def)
    framesOf(FIRST_BLOOD)
    framesOf(JUDGE_GOOD)
    framesOf(JUDGE_BAD)
    framesOf(FIRE_BOOM)
    framesOf(FIRE_BURST)
    framesOf(REVIVE_CLIP)
    framesOf(EQUIP_LAND)
    framesOf(NULLIFY_CLIP)
    // 最常用的两个武器（诸葛连弩、青龙刀）先解码，其余第一次用到时再加载
    for (const id of ['crossbow', 'green_dragon']) {
        const def = WEAPON_CLIPS[id]
        if (def) framesOf(def)
    }
}
