/**
 * 对手留牌倾向：同样抽到这些牌时，他更可能留下哪一类、哪一色、哪一组。
 *
 * 这里只登记“技能会让留牌结构偏离牌池密度”的结论，不重复实现技能结算。
 * 权重只作用于未知手牌，不会改变明牌；新增武将时在 RULES / ALIAS 里补一条即可。
 *
 * 四类维度：
 * - 牌型（杀/闪/桃/无懈/其它）：技能把某类牌变成资源，这类牌就更容易被留下；
 * - 花色（红/黑）：倾国、鬼道、武圣这类「按颜色转化」的技能会让红黑价值分叉。
 *   闪与桃在牌堆里全是红牌，颜色偏好对它们不生效（否则会把「全是红牌」当成证据）。
 * - 单花色（♠/♥/♣/♦）：只有**某一种**花色算资源的技能（红颜♠当♥、龙魂♣=闪、国色只有♦）
 *   用这一维；它和红黑是两件事，红黑管「颜色类别」，单花色管「具体哪一种花色」。
 * - 集中度（同花色/同点数/同名/同色/牌名字数）：渐营、兵略、坚白这类「成组才有收益」
 *   的技能，单张牌的价值取决于**同手牌里有没有成对的牌**。这一维是成对（pairwise）
 *   的：单看一张牌算不出来，必须把手牌里其它牌一起给它（见 `cardConcentrationWeight`）。
 */
import { BasicCardName, Card, CardCategory, CardSuit, GameState, TrickCardName } from 'sgsoffline-shared'
import { cardNameLength } from './card-name-length'
import { generalHasSkillMaybe } from './skill-state'
import { isBlackCard, isDodgeCard, isPeachCard, isSlashCard } from './card-utils'
import {
    archetypeOf,
    ARCHETYPE_EXTRA_TAGS,
    type ArchetypeCategory,
    type ArchetypeTag,
} from './general-archetypes'

export type GeneralView = GameState['generals'][number]

export interface HandTendency {
    slash: number
    dodge: number
    peach: number
    negate: number
    /** 装备、普通锦囊、酒等非核心牌 */
    other: number
    /** 红色花色的额外乘子（红颜、武圣、火计） */
    red: number
    /** 黑色花色的额外乘子（倾国、鬼道、看破） */
    black: number
    /** 黑色且非锦囊的额外乘子（断粮：黑基本/装备当兵粮，黑锦囊不能转化） */
    blackNonTrick: number
    /** 同花色成组的偏好：手里已有同花色牌时，这张同花色的牌更值得留 */
    suitPair: number
    /** 同点数成组（渐营「同花色或同点数」） */
    valuePair: number
    /** 同名牌成组（兵略的 X 张同名、离论的两张同名） */
    namePair: number
    /** 同颜色（红/黑）成组：秉壹、智愚要求「颜色均相同」 */
    colorPair: number
    /** 牌名字数偏好：字数越长的牌，能转化的空间越大（承启按字数之和换牌） */
    nameLen: number
    /** 单花色粒度：这张牌的花色本身对这名武将有用（红颜只认♠、龙魂♣=闪、国色只有♦） */
    spade: number
    heart: number
    club: number
    diamond: number
}

/** 中性留牌倾向（全 1）：没有技能规则与流派基线时用它，也供「按牌池密度发牌」的调用点复用 */
export const NEUTRAL_HAND_TENDENCY: HandTendency = {
    slash: 1, dodge: 1, peach: 1, negate: 1, other: 1, red: 1, black: 1, blackNonTrick: 1,
    suitPair: 1, valuePair: 1, namePair: 1, colorPair: 1, nameLen: 1,
    spade: 1, heart: 1, club: 1, diamond: 1,
}

/**
 * 推断手牌时的局面上下文。目前只有一项：这名武将在队内是否被集火。
 * 缺省时不启用「集火相关」的规则分支（按中性处理），所以老调用点行为不变。
 */
export interface TendencyContext {
    /** 队内集火余量：>0 自己最该挨打，<0 队友更该挨打；见 `ai-taunt.focusMargin` */
    focus?: number
}

interface TendencyRule {
    skills: string[]
    weight: Partial<HandTendency>
    /**
     * 依赖「他是不是队内被集火对象」的替代权重。
     * 给了 focus 就按符号选一支，没给就退回 `weight`。
     */
    focus?: { focused: Partial<HandTendency>; sheltered: Partial<HandTendency> }
}

/** 合成后的上下限：给多条规则同时命中时封顶，避免某一类被抬到必留/必弃 */
export const TENDENCY_CLAMP = { min: 0.75, max: 1.6 }

export const TENDENCY_KEYS: readonly (keyof HandTendency)[] =
    ['slash', 'dodge', 'peach', 'negate', 'other', 'red', 'black', 'blackNonTrick',
        'suitPair', 'valuePair', 'namePair', 'colorPair', 'nameLen',
        'spade', 'heart', 'club', 'diamond']

// ─────────────────────────────────────────────────────────────
// 类型基线：流派决定「默认该拿什么」，技能规则在其上做细分修正
// ─────────────────────────────────────────────────────────────
/**
 * 按 `general-archetypes.ts` 的主分类给一条弱基线。
 *
 * 为什么要有基线：技能规则只覆盖几十名武将，其余几百名按「牌池密度」猜手牌，
 * 等于默认所有人留牌习惯一样。可流派本身已经说明了他靠什么赢：
 * 菜刀没有【杀】就没有回合，防御型留闪桃才活得久，回复型不拿桃就是浪费本职。
 *
 * 数值刻意比技能规则弱一档（1.05~1.15 对 1.15~1.35）：基线管大多数局，
 * 技能规则才负责把「郭嘉留桃不留闪」这种反直觉的个案拧过来。
 *
 * 流派表没有登记的武将（当前 50 名基础池武将）拿不到基线，仍是中性——
 * 补齐流派登记后自动生效，不需要在这里再写一遍名单。
 */
export const ROLE_TENDENCY: Record<ArchetypeCategory, Partial<HandTendency>> = {
    // 特殊：机制千差万别（许劭借用技能、张裕随机换技能），交给技能规则，不给基线
    特殊: {},
    // 辅助：活着才谈得上给牌，手里也得有可给的牌
    辅助: { peach: 1.08, other: 1.05 },
    // 牌差：手牌数量本身就是收益，散牌也能换成好牌
    牌差: { other: 1.05 },
    // 菜刀：有杀才有回合，闪可以少拿（用输出换命）
    菜刀: { slash: 1.12, dodge: 0.95 },
    // 直伤：伤害靠技能，杀不是必需品；但要活到技能发动
    直伤: { slash: 0.95, peach: 1.05 },
    // 控制：结构牌（锦囊/装备/特定花色）是控制燃料
    控制: { other: 1.08 },
    // 防御：活下来就是收益，闪桃双留
    防御: { dodge: 1.1, peach: 1.08 },
    // 回复：桃与回复是本职，边际价值最高
    回复: { peach: 1.15 },
}

/**
 * 副标签按主分类权重的多大比例计入。
 *
 * 副标签的意思是「除了主分类，他还有第二、三条特性」，不该和主分类等价；
 * 取 0.4 让「卖血」这类标签只把桃抬到 1.04 量级，主分类仍是主导。
 */
export const ROLE_TAG_SHARE = 0.4

/** 副标签归到哪个大类：细标签查登记表，`大类/子流派` 看前缀 */
function axisOfTag(tag: ArchetypeTag): ArchetypeCategory | null {
    const extra = ARCHETYPE_EXTRA_TAGS.find((def) => def.tag === tag)
    if (extra) return extra.axis
    const head = tag.split('/')[0] as ArchetypeCategory
    return head
}

function applyRoleWeight(out: HandTendency, weight: Partial<HandTendency>, share: number): void {
    for (const key of TENDENCY_KEYS) {
        const w = weight[key]
        if (w === undefined) continue
        out[key] *= 1 + (w - 1) * share
    }
}

/** 该武将的主分类基线；没登记流派时返回 null（不退化成「默认菜刀」） */
export function roleTendencyOf(generalId: string): Partial<HandTendency> | null {
    const arch = archetypeOf(generalId)
    if (!arch) return null
    const out: HandTendency = { ...NEUTRAL_HAND_TENDENCY }
    applyRoleWeight(out, ROLE_TENDENCY[arch.category], 1)
    for (const tag of arch.tags) {
        const axis = axisOfTag(tag)
        if (!axis) continue
        applyRoleWeight(out, ROLE_TENDENCY[axis], ROLE_TAG_SHARE)
    }
    return out
}

/**
 * 权重含义：1 = 与牌池同密度，>1 = 更可能留在手里，<1 = 更容易被打出/弃掉。
 * 数值是启发式，不是统计拟合；宁可保守，也不要把某一类抬到必留。
 * 导出是为了让 `ai-config` 把它们登记进 schema——改权重时越界会直接打红。
 */
export const TENDENCY_RULES: TendencyRule[] = [
    {
        // 菜刀：杀是回合内资源，没杀时连输出都没有
        // （庞德-鞬出：杀指定目标后弃其一张牌，非基本牌则不能闪 —— 同属"有杀才有回合"）
        // 界典韦-强袭不在这里：他靠弃武器牌/失体力直接造成伤害，杀并不是回合的唯一出路（见下方强袭规则）
        skills: [
            'zhangfei_paoxiao', 'zhangfei_tishen', 'lvbu_wushuang',
            'lvbu_jing_zhanshen', 'machao_tieqi', 'machao_mou_tieqi', 'xuchu_jie_luoyi',
            'fuwan_moukui', 'huangzhong_liegong', 'zhangxiu_xiongluan',
            'quyi_jiaozi', 'taishici_hanzhan', 'caoxiu_jie_qingxi', 'dingfeng_duanbing', 'dingfeng_jie_duanbing',
            'lingcao_dufeng', 'madai_qianxi', 'zhoucang_zhongyong', 'zhoucang_jie_zhongyong',
            'pangde_jianchu',
        ],
        weight: { slash: 1.35, dodge: 0.9 },
    },
    {
        // 强袭（界典韦）：受 1 点伤害或弃一张武器牌，直接对一名角色造成 1 点伤害。
        // 伤害不经过【杀】，所以留杀没有意义；真正稀缺的是**武器牌**（每阶段两次强袭都靠它）
        skills: ['dianwei_jie_qiangxi'],
        weight: { other: 1.15 },
    },
    {
        // 雷击（张角）：使用或打出【闪】才触发判定反伤 —— 闪既是防御也是伤害引擎，
        // 是全池少见的「直伤型却必须囤闪」个案
        skills: ['zhangjiao_leiji'],
        weight: { dodge: 1.25 },
    },
    {
        // 武圣：红牌可当杀、闪也可当杀 —— 红牌整体更该留，闪在他手里还是输出资源
        skills: ['guanyu_wusheng'],
        weight: { slash: 1.15, dodge: 1.2, red: 1.15 },
    },
    {
        // 龙胆：杀与闪互为备份（杀当闪、闪当杀），所以两类都该拿得住
        skills: ['zhaoyun_longdan'],
        weight: { slash: 1.15 },
    },
    {
        // 急救：回合外红牌当桃 —— 红牌全是潜在桃，红牌密度直接等于救援能力
        skills: ['huatuo_jijiu'],
        weight: { red: 1.2 },
    },
    {
        // 天香：弃一张♥手牌免伤 —— 红桃是防御资源；只有♥算数，所以用单花色而不是红黑
        skills: ['xiaoqiao_tianxiang'],
        weight: { heart: 1.15 },
    },
    {
        // 红颜（小乔/界小乔）：♠ 视为 ♥ —— ♠ 牌多一条桃/天香的路径，比其它花色更该留
        skills: ['xiaoqiao_hongyan'],
        weight: { spade: 1.12 },
    },
    {
        // 国色：方块牌当乐不思蜀 —— 只有♦是控制资源，其它红牌不是
        skills: ['daqiao_guose'],
        weight: { diamond: 1.15 },
    },
    {
        // 龙魂（神赵云）：♣=闪、♠=无懈、♥=桃、♦=火杀 —— 四花色各有去处，
        // 防守最缺的是闪（♣）与无懈（♠），所以这两色抬得更高
        skills: ['zhaoyun_shen_longhun'],
        weight: { club: 1.15, spade: 1.08 },
    },
    {
        // 流离：弃一张牌把杀转给别人 —— 需要手里有廉价牌当燃料
        skills: ['daqiao_liuli'],
        weight: { dodge: 0.95, other: 1.1 },
    },
    {
        // 奇袭：黑色牌当过河拆桥 —— 黑锦囊/黑装备都是拆
        skills: ['ganning_qixi'],
        weight: { black: 1.15, other: 1.05 },
    },
    {
        // 断粮：黑色非锦囊牌当兵粮寸断 —— 黑基本牌、黑装备是控制燃料，黑锦囊不能转化
        skills: ['xuhuang_duanliang'],
        weight: { blackNonTrick: 1.15 },
    },
    {
        // 界徐晃：断粮同口径只吃黑色非锦囊牌
        skills: ['xuhuang_jie_duanliang'],
        weight: { blackNonTrick: 1.15 },
    },
    {
        // 闪可转化/可触发防御技：赵云龙胆、小乔红颜
        skills: ['zhaoyun_longdan', 'xiaoqiao_hongyan'],
        weight: { dodge: 1.3, peach: 1.1 },
    },
    {
        // 倾国：黑牌可当闪，黑杀还能同时当杀用；洛神是准备阶段判定，与留牌颜色无关
        // （用户口径：甄姬通常留黑牌只方便倾国，对洛神无影响）
        skills: ['zhenji_qingguo'],
        weight: { black: 1.3, red: 0.85, dodge: 1.1 },
    },
    {
        // 卖血/受击收益：桃要留着保证自己活着吃得到收益；【闪】不因卖血抬高——
        // 卖血将本来就愿意吃这一下（曹操奸雄、夏侯惇刚烈、孙策激昂、孙坚英魂），
        // 把闪抬成必留等于劝他们别卖血，AI 还会为了保闪错过受击收益。
        // （用户口径：孙策、孙坚这类卖血武将的留闪倾向不应升高）
        skills: [
            'caocao_jianxiong', 'caocao_jie_jianxiong',
            'xiahoudun_ganglie', 'xiahoudun_jing_ganglie', 'sunce_jiang', 'sunce_jie_jiang',
            'sunjian_yinghun',
        ],
        weight: { peach: 1.15 },
    },
    {
        // 遗计：受点伤本身就有收益，所以不像其他人那样靠【闪】躲；但必须活着继续卖，桃要留
        // （用户口径：郭嘉留桃不留闪）
        skills: ['guojia_yiji', 'guojia_jie_yiji', 'guojia_mou_yiji'],
        weight: { peach: 1.3, dodge: 0.85 },
    },
    {
        // 治疗核心：桃的边际价值高于普通武将
        // （孙尚香不在内：用户口径「对孙尚香来说，留牌是桃没有特别倾向」——
        //  桃只是结姻可选支付料之一，特定时候桃也可能是低价值牌）
        skills: ['huatuo_jijiu', 'huatuo_qingnang'],
        weight: { peach: 1.35 },
    },
    {
        // 装备流：装备既是收益也是后续技能的燃料（枭姬：失去装备区的牌摸两张，
        // 拿到装备即爆发，被乐也要留着装备等下一回合）
        skills: ['sunshangxiang_xiaoji', 'sunshangxiang_jie_xiaoji', 'lingtong_xuanfeng', 'caifuren_xianzhou'],
        weight: { other: 1.2 },
    },
    {
        // 神速②：弃一张装备牌视为无距离【杀】 —— 装备牌是可消耗的额外输出，不是摆设
        skills: ['xiahouyuan_shensu'],
        weight: { other: 1.15 },
    },
    {
        // 救主：己方濒死时失去1点体力并弃一张牌 —— 手里要有廉价牌才能救，散牌更该留
        skills: ['zhaoyun_jiuzhu'],
        weight: { other: 1.1 },
    },
    {
        // 锦囊流：锦囊密度直接决定回合上限
        // （空城诸葛亮不在这里：他留不留无懈取决于队内谁被集火，见下面的 focus 规则）
        skills: ['huangyueying_jizhi', 'xunyou_qice'],
        weight: { negate: 1.25, other: 1.15 },
    },
    {
        // 改判：鬼道/雷击都吃黑牌。鬼道替换的判定牌若为♠2~9 还能摸一张，
        // 所以黑色整体抬、♠ 再抬一档（单花色维度）
        skills: ['zhangjiao_guidao', 'zhangjiao_leiji'],
        weight: { black: 1.1, spade: 1.05, other: 1.1 },
    },
    {
        // 制衡/奇制：高质量散牌也能换，留牌面更宽
        skills: ['sunquan_zhiheng', 'wangji_qizhi'],
        weight: { other: 1.15 },
    },
    {
        // 连营（界陆逊）：失去最后手牌可摸牌，红黑牌都有用途，倾向留散牌
        skills: ['luxun_jie_lianying'],
        weight: { other: 1.1 },
    },
    {
        // 鬼才（司马懿）：和郭嘉类似，卖血有收益，桃比闪更该留；改判还要看乐不思蜀/兵粮寸断：
        // ♥ 帮队友过【乐不思蜀】、♣ 帮队友过【兵粮寸断】，也能让敌人的对应判定失败，故比♠♦更值得留
        skills: ['simayi_guicai'],
        weight: { peach: 1.3, dodge: 0.85, heart: 1.15, club: 1.15 },
    },
    {
        // 矫诏（司马懿-竞）：任意一张牌当任意基本牌/普通锦囊用 —— 万能转化让「手里有没有杀」
        // 不再重要，杀可以当场变出来，反而更该留着别的牌当燃料
        skills: ['simayi_jing_jiaozhao'],
        weight: { slash: 0.95 },
    },
    {
        // 慎行（顾雍）：弃两张摸一张需要手里有可弃的牌，散牌是换手牌的燃料
        // （秉壹另有「手牌同色」的收益，本模型没有单花色维度，记在文档的存疑里）
        skills: ['guyong_shenxing'],
        weight: { other: 1.1 },
    },
    // ── 平衡拓展版：弃牌燃料、受伤换牌、颜色锁定 ──
    {
        // 说盟（孙乾）：每个阶段结束若本阶段失去至少两张牌才能拼点，散牌更该尽早打出去换机会
        // （谦雅把牌交给队友，同样不以「留在手里」为目的）
        skills: ['sunqian_shuomeng', 'sunqian_qianya'],
        weight: { other: 0.95 },
    },
    {
        // 良助（SP孙尚香）：任何角色在其出牌阶段回复体力后她都能摸牌 —— 桃带来的收益比常人多一层
        skills: ['sp_sunshangxiang_liangzhu'],
        weight: { peach: 1.1 },
    },
    {
        // 矢北（沮授）：本回合第一次受伤反而回 1 点体力，第二下才开始亏 —— 第一下不值得拿闪硬顶
        // （渐营要「同花色或同点数」连打，模型没有单花色/点数维度，记在文档的存疑里）
        skills: ['jushou_shibei'],
        weight: { dodge: 0.95 },
    },
    {
        // 飞军（王平）：弃任意张牌换对方的牌，或摸两张 —— 手里有可弃的牌才有得换
        skills: ['wangping_feijun'],
        weight: { other: 1.1 },
    },
    {
        // 引兵（祖茂）：出牌阶段结束把**非基本牌**置于武将牌上，挨【杀】/【决斗】伤害后移去一张摸一张 ——
        // 装备与锦囊在他手里既是缓冲垫又是摸牌引擎
        skills: ['zumao_yinbing'],
        weight: { other: 1.1 },
    },
    {
        // 推锋（李通）：受伤后可以把一张牌存成「锋」，下回合摸回并换取更多【杀】次数 ——
        // 既要留可存的牌，也要留杀来兑现多刀
        skills: ['litong_tuifeng'],
        weight: { other: 1.1, slash: 1.1 },
    },
    {
        // 傲才（诸葛恪）：回合外需要基本牌时直接看牌堆顶两张取用 —— 闪不必囤；
        // 黩武要他弃 X 张牌（X 为目标体力）才造成 1 点伤害，散牌是唯一的输出燃料
        skills: ['zhugeke_aocai', 'zhugeke_duwu'],
        weight: { dodge: 0.95, other: 1.15 },
    },
    {
        skills: ['zhugeke_jie_aocai', 'zhugeke_jie_duwu'],
        weight: { dodge: 0.95, other: 1.15 },
    },
    {
        // 骁果（乐进）：其他角色结束阶段弃一张手牌换对方掉血或弃装备 —— 廉价散牌就是弹药
        skills: ['yuejin_xiaoguo'],
        weight: { other: 1.1 },
    },
    {
        // 屯田（界邓艾）：回合内弃置【杀】也能判定屯田 —— 杀可以主动弃掉换「田」，不必囤
        skills: ['dengai_tuntian'],
        weight: { slash: 0.95 },
    },
    {
        // 贞烈（王异）：挨【杀】/普通锦囊就失 1 点体力顶掉并拆对方一张牌，不必靠闪；
        // 秘计（结束阶段按已损失体力摸牌）又鼓励她留在低血量 —— 桃的边际价值同样下降
        skills: ['wangyi_zhenlie', 'wangyi_miji'],
        weight: { dodge: 0.9, peach: 0.95 },
    },
    {
        // 拒战（严颜）：阳面被指定【杀】时双方各摸一张且对方本回合不能再对他用牌 —— 挨一刀不亏；
        // 阴面用【杀】指定目标后可拿对方一张牌 —— 杀是他的控场手段
        skills: ['yanyan_juzhan'],
        weight: { dodge: 0.95, slash: 1.05 },
    },
    {
        // 醇醪（程普）：结束阶段把任意张【杀】存成「醇」，队友濒死时可当【酒】用 ——
        // 杀在他手里是团队救援资源，价值远高于普通武将
        skills: ['chengpu_chunlao', 'chengpu_lihuo'],
        weight: { slash: 1.3 },
    },
    // ── 乱斗·牌差类：只登记「牌差手段改变留牌结构」的个案 ──
    {
        // 侻失（彭羕）：锁定技，不能使用【无懈可击】 —— 无懈在他手里是彻底的废牌
        skills: ['pengyang_tuishi'],
        weight: { negate: 0.8 },
    },
    {
        // 饰非（界郭图逢纪）：需要【闪】时可令当前回合角色摸一张、拆手牌最多者一张，视为出闪 ——
        // 闪可以代打，手里不必常备
        skills: ['guotu_jie_shifei'],
        weight: { dodge: 0.9 },
    },
    {
        // 克己（界吕蒙）：本回合没用过/打出过【杀】就跳过弃牌阶段 —— 出杀会直接丢掉整个弃牌豁免，
        // 所以他比一般牌差武将更不愿意把【杀】打出去（留到最后不吃弃牌）
        skills: ['lvmeng_jie_keji'],
        weight: { slash: 0.9 },
    },
    {
        // 斩钉（族吴班）：任意张牌都能当【杀】，且未造成伤害时不计次数 —— 杀可以现造
        skills: ['wuban_zu_zhanding'],
        weight: { slash: 0.95 },
    },
    {
        // 父荫（诸葛瞻）：每回合第一次成为【杀】/【决斗】目标时，手牌不多于使用者则该牌无效 ——
        // 第一下本来就不用闪
        skills: ['zhugezhan_fuyin'],
        weight: { dodge: 0.95 },
    },
    {
        // 射却（星甘宁）：其他角色准备阶段就能对其出【杀】 —— 杀多出一个使用窗口，价值抬一档
        skills: ['xingganning_sheque'],
        weight: { slash: 1.1 },
    },
    {
        // 雄进（星董卓）：自己回合的弃牌阶段会弃置**所有非基本牌** —— 推他的手牌时，
        // 非基本牌本就留不住，该压低；反过来基本牌（杀/闪/桃）在他手里更常见
        skills: ['dongzhuo_xing_xiongjin'],
        weight: { other: 0.9 },
    },
    {
        // 赈赡（界全琮）：需要基本牌时与手牌更少的角色交换手牌，视为使用 —— 闪可以用别人的牌顶
        skills: ['quancong_zhenshan'],
        weight: { dodge: 0.95 },
    },
    {
        // 修备（族陆康）：拼点须用装备区的牌，没赢还能补一张同色基本牌与装备 —— 装备区是他的拼点资本
        skills: ['lukang_zu_xiubei'],
        weight: { other: 1.1 },
    },
    {
        // 蒺藜（沙摩柯）：一回合内用/打出第 X 张牌就摸 X 张，X = 攻击范围 ——
        // 武器牌直接把摸牌上限抬高，装备比在别人手里更值钱
        skills: ['shamoke_jili'],
        weight: { other: 1.1 },
    },
    {
        // 百出（族荀攸）：花色×类别的组合第一次出现才有收益，否则视为拥有【奇策】 ——
        // 手牌越"杂"越吃香，结构牌的价值高于单一牌型
        skills: ['xunyou_zu_baichu'],
        weight: { other: 1.1, negate: 1.05 },
    },
    {
        // 契心（刘衿刘佩）：每次使用基本牌都能再摸两张 —— 基本牌本身就是过牌引擎
        skills: ['liujinliupei_qixin'],
        weight: { slash: 1.1 },
    },
    {
        // 娴婉（杨艳）：需要【杀】/【闪】时靠翻转横置状态直接视为使用 —— 两类都能现造
        skills: ['yangyan_xianwan'],
        weight: { slash: 0.95, dodge: 0.95 },
    },
    {
        // 直谏（界张昭张纮）：把装备牌置入队友装备区就能摸一张 —— 装备是过牌引擎，不是摆设
        skills: ['zhangzhao_zhijian'],
        weight: { other: 1.15 },
    },
    {
        // 苦肉 / ☆诈降：失去体力换牌，桃的价值上升
        skills: ['huanggai_kurou', 'huanggai_jiangji_zhaxiang'],
        weight: { peach: 1.15 },
    },
    {
        // 仁德：把牌给出去换回复 —— 手里有牌才有仁德的启动资本，散牌也是资源
        skills: ['liubei_rende'],
        weight: { other: 1.1 },
    },
    {
        // 界刘备：仁德给到本阶段第二张后可视为使用一张基本牌（火杀/雷杀/杀/桃/酒），
        // 激将又能让边锋替他打出【杀】—— 两条都说明「杀」不必囤，散牌本身就是万能燃料。
        // 用带 _jie 的变体 id 限定形态，基础版刘备不受影响。
        skills: ['liubei_jie_rende', 'liubei_jie_jijiang'],
        weight: { slash: 0.95 },
    },
    {
        // 明策（陈宫）：把一张装备牌或【杀】交给队友换一次出杀 —— 杀与装备都是给牌燃料；
        // 智迟挨一次回合外伤害后本回合【杀】与普通锦囊对你无效，所以第一下不太值得拿闪硬顶
        skills: ['chengong_mingce', 'chengong_zhichi'],
        weight: { slash: 1.12, other: 1.1, dodge: 0.95 },
    },
    {
        // 反间：要喂一张手牌给对方猜花色 —— 廉价散牌是首选成本，也乐意留一张"猜不到"的
        skills: ['zhouyu_fanjian'],
        weight: { other: 1.1 },
    },
    {
        // 挑衅：逼对方出杀打自己，常年在被打的位置上，闪的边际价值上升；
        // 志继要求"没有手牌"才觉醒，觉醒冲动会让散牌更早被打空
        skills: ['jiangwei_tiaoxin', 'jiangwei_zhiji'],
        weight: { dodge: 1.05, other: 0.95 },
    },
    {
        // 离间：发动要弃一张牌，弃掉的通常是最没用的那张 —— 留在手里的牌更"高级"
        skills: ['diaochan_lijian'],
        weight: { other: 0.95 },
    },
    // 明哲：只在自己回合外「使用/打出/弃置红色牌」时摸一张——回合内把红牌打出去不触发，
    // 所以红牌在留牌阶段不因明哲贬值，也不需要单独压权重。
    {
        // 乱武：逼全场互相出杀，之后由他收残血 —— 手里的杀仍是跟进的输出手段
        skills: ['jiaxu_luanwu'],
        weight: { slash: 1.1 },
    },
    {
        // 空城：只有「没有手牌」才护身，留牌（尤其无懈）会亲手拆掉防线。
        // 但要不要留不只看他怕不怕死：队友嘲讽更高时没人打他，空城本来也用不上 ——
        // 此时无懈能替队友解乐/挡决斗，桃是团队资源，杀和其他牌是下回合的行动力，留着更值钱；
        // 只有他本人就是被集火对象时，才按「清空手牌自保」处理（桃仍留最后一张，
        // 因为空城只挡【杀】和【决斗】，南蛮/万箭/火攻照样掉血）。
        // 这正是「留牌」与「追空城」的取舍点，所以权重必须按 focus 分叉，不能写死。
        skills: ['zhugeliang_kongcheng'],
        weight: { peach: 1.05 },
        focus: {
            focused: { negate: 0.8, other: 0.95, peach: 1.05 },
            sheltered: { negate: 1.3, slash: 1.1, peach: 1.2, other: 1.05 },
        },
    },
    // ── 集中度维度（存疑 10 落地）：成组才有收益的技能 ──
    {
        // 秉壹（顾雍 / 界顾雍）：结束阶段（界版是弃牌后）展示所有手牌，
        // 颜色均相同才令至多手牌数名角色各摸一张 —— 手牌同色本身就是收益
        skills: ['guyong_bingyi', 'guyong_jie_bingyi'],
        weight: { colorPair: 1.15 },
    },
    {
        // 智愚（荀攸 / 界荀攸）：受伤摸一张再展示手牌，颜色均相同才让来源弃牌
        // （界版是同色改拿弃牌 + 奇策次数）—— 同样押「同色成组」
        skills: ['xunyou_zhiyu', 'xunyou_jie_zhiyu'],
        weight: { colorPair: 1.12 },
    },
    {
        // 清正（界曹操）：弃手牌中一种花色的所有牌，再弃对方同花色牌比张数，
        // 我方弃得更多才造成伤害 —— 某一花色堆得越厚，这一下越伤得到人
        skills: ['caocao_jie_qingzheng'],
        weight: { suitPair: 1.15 },
    },
    {
        // 渐营（沮授 / 界沮授）：出牌阶段下一张与上一张同花色或同点数才能摸牌
        // —— 手牌在这两个维度成组，连续出牌才不断档
        skills: ['jushou_jianying', 'jushou_jie_jianying'],
        weight: { suitPair: 1.08, valuePair: 1.08 },
    },
    {
        // 兵略（王平）：一次弃置恰好 X 张同名牌造成 1 点伤害 —— 同名成组就是他的弹药，
        // 单张散着的同名基本牌留着才有意义
        skills: ['wangping_binglue'],
        weight: { namePair: 1.2 },
    },
    {
        // 离论（族王广）：重铸两张同名牌、再用其中一张，每种牌名每回合一次
        // —— 同名牌成对才有发动机会
        skills: ['wangguang_zu_lilun'],
        weight: { namePair: 1.12 },
    },
    {
        // 坚白（族陆郁生）：使用一种类别的牌后，保留手中「一个已有花色」的全部牌、
        // 重铸其余 —— 同花色成组会被保住，散花色会被洗掉
        skills: ['luyusheng_zu_jianbai'],
        weight: { suitPair: 1.15 },
    },
    {
        // 匡弼（界孙登）：把队友的牌置于武将牌上，用牌时若「匡弼」里没有同花色，
        // 只能随机移去一张摸一张；有同花色才是「移去该花色 + 双方各摸一张」——
        // 他反而希望自己出牌的花色覆盖得开，手牌太集中会撞不上
        skills: ['sundeng_jie_kuangbi'],
        weight: { suitPair: 0.9 },
    },
    {
        // 承启（族钟繇）：素材牌的「牌名字数之和」决定能转成多大的牌
        // —— 长名字的牌（锦囊、长名装备）更灵活，短名基本牌只是凑数
        skills: ['zhongyao_zu_chengqi'],
        weight: { nameLen: 1.2 },
    },
    {
        // 克己（谋吕蒙）：①弃一张手牌换 1 点护甲、失 1 点体力换 2 点护甲；
        // ②手牌上限 +护甲值。护甲先抵伤害（被完全抵扣时不算受到伤害），
        // 等于「任何一张牌都能换成一段只在受伤时消耗的体力」：
        // 留牌意愿高（散牌也有转化价值），反而不必像别人那样囤【闪】防身。
        // 与界吕蒙的克己（跳过弃牌阶段）机制完全不同，所以用带 _mou 的 id 分别登记。
        skills: ['lvmeng_mou_hengye', 'lvmeng_mou_yingbo'],
        weight: { other: 1.1, dodge: 0.95 },
    },
    // ── 乱斗·菜刀与伤害类 94 名：把「任意牌当杀」「弃牌当燃料」
    //     「伤害换资源」「花色/同名成组」四类拆开登记 ──
    {
        // 行图（裴秀）：点数成倍数链时这张牌不计次数；爵制弃至少两张换定点数牌 ——
        // 手里要有可弃的牌才换得动，杀链也值得留
        skills: ['peixiu_xingtu', 'peixiu_juezhi'],
        weight: { other: 1.1, slash: 1.05 },
    },
    {
        // 玄注（陆凯）：任意一张牌可变成任意基本牌；置于武将牌上的若是装备牌，
        // 还能把「玄注」牌全摸回来 —— 装备牌更像存折，杀可以现变
        skills: ['lukai_xuanzhu'],
        weight: { slash: 0.95, other: 1.08 },
    },
    {
        // 拒降（闪朱儁）：摸牌阶段外获得的牌弃掉，每弃一张令当前回合角色【杀】次数 +1 ——
        // 自己与全场都更吃【杀】的次数，杀的价值抬一档
        skills: ['zhujun_shan_jujiang'],
        weight: { slash: 1.1 },
    },
    {
        // 威抚（牵招）：弃一张判定后，下一张同类别牌无距离且可多指一个目标；
        // 款塞又靠「牌的目标数」换牌 —— 手牌类别越全越吃香
        skills: ['qianzhao_weifu', 'qianzhao_kuansai'],
        weight: { other: 1.08 },
    },
    {
        // 忿肆（曹髦）：准备阶段固定对一人造成 1 点伤害，对方随即视为对他使用【杀】——
        // 每回合都要白挨一刀，闪的边际价值高于常人
        skills: ['caomao_fensi'],
        weight: { dodge: 1.1 },
    },
    {
        // 逆固（势孙綝）：弃任意张**花色不同**的牌才能叠伤害 —— 与「同花色成组」相反，
        // 手牌花色摊得越开越有用
        skills: ['sunchen_shi_nigu'],
        weight: { suitPair: 0.9 },
    },
    {
        // 灭计（界李儒）：要把一张**黑色锦囊牌**置于牌堆顶 —— 这类牌在他手里是硬成本
        skills: ['liru_mieji'],
        weight: { black: 1.1, negate: 1.05 },
    },
    {
        // 点盏（族荀采）：每轮第一次使用每种花色都有收益，随后重铸该花色全部手牌 ——
        // 花色要摊开，堆同一种花色会被自己重铸掉
        skills: ['xuncai_zu_dianzhan', 'xuncai_zu_lieshi'],
        weight: { suitPair: 0.9 },
    },
    {
        // 威临（谋关羽）：任意一张牌当【杀】或【酒】；夺首又让基本牌不计次数 ——
        // 杀不必囤，留着别的牌当燃料
        skills: ['guanyu_mou_guanwu', 'guanyu_mou_weishi', 'guanyu_mou_juao'],
        weight: { slash: 0.95 },
    },
    {
        // 绝烈（闪孙坚）：出【杀】时弃至多 X 张牌令目标同样弃牌，弃得多还加伤 ——
        // 手里的牌就是这一刀的分量
        skills: ['sunjian_shan_juelie', 'sunjian_shan_pingtao'],
        weight: { other: 1.1 },
    },
    {
        // 无双（谋吕布）：他的【杀】要两张【闪】才抵消、决斗要两张【杀】——
        // 全池最强的一张杀，留杀意愿最高
        skills: ['lvbu_mou_wushuang', 'lvbu_mou_liyu'],
        weight: { slash: 1.15 },
    },
    {
        // 竭缘（灵雎）：造成伤害时弃一张**黑色**牌可令伤害 +1；受到伤害时同理用红色减伤 ——
        // 黑牌是伤害燃料，比一般武将更该留着
        skills: ['lingju_jieyuan'],
        weight: { black: 1.1 },
    },
    {
        // 摧破（朱儁）：一回合内使用的第 X 张牌（X = 这张牌的**牌名字数**）若为伤害牌则伤害 +X ——
        // 名字长的牌把伤害窗口往后推，短名基本牌只是凑数
        skills: ['zhujun_cuipo'],
        weight: { nameLen: 1.15 },
    },
    {
        // 凌人（曹婴）：使用【杀】或伤害类锦囊后猜目标手牌类别，猜对就加伤摸牌 ——
        // 这两类牌是她的启动器
        skills: ['caoying_lingren'],
        weight: { slash: 1.1 },
    },
    {
        // 恪守（陆抗）：弃两张**颜色相同**的手牌换 ±1 伤害 —— 同色成组才有发动机会
        skills: ['lukang_keshou'],
        weight: { colorPair: 1.12 },
    },
    {
        // 刃掣（谋祝融）：弃 X 张牌令 X 名角色各弃一张（X = 本回合弃牌堆【杀】数）——
        // 要有可弃的牌与足够的【杀】垫底
        skills: ['zhurong_mou_renche', 'zhurong_mou_yalian'],
        weight: { other: 1.1, slash: 1.05 },
    },
    {
        // 追击/誓仇（SP马超）：与体力不高于自己的角色距离视为 1；【杀】可多选已损失体力数量的目标
        skills: ['machao_sp_zhuiji', 'machao_sp_shicou'],
        weight: { slash: 1.15 },
    },
    {
        // 覆阵（SP文鸯）：失去 1 点体力视为使用无距离雷【杀】且可多指两名 ——
        // 杀能现造，反过来失血让他更怕死
        skills: ['wenyang_sp_fuzhen'],
        weight: { slash: 0.95, peach: 1.05 },
    },
    {
        // 竭逐（朱绩）：把手里弃到某个「唯一值」再视为出杀 —— 留一堆牌反而弃不动，
        // 廉价散牌是这一步的原料；还施又把【酒】重铸掉
        skills: ['zhuji_jiezhu', 'zhuji_huanshi'],
        weight: { other: 1.1 },
    },
    {
        // 犷骜（文钦）：【杀】可额外指定一名角色，其他角色对他用【杀】也可多指他一人 ——
        // 攻防两端都吃【杀】的可用性
        skills: ['wenqin_kuangao'],
        weight: { slash: 1.1 },
    },
    {
        // 轻袭/烬灭（SP许攸）：把手牌弃到与目标相同再视为出杀（无次数距离限制）——
        // 杀能现造，手牌数对齐是他自己的事
        skills: ['xuyou_sp_qingxi', 'xuyou_sp_jinmie'],
        weight: { slash: 0.95 },
    },
    {
        // 狂骨（魏延）：近距离造成伤害后回血或摸牌，伤害直接变资源；
        // 奇谋失体力换【杀】次数上限
        skills: ['weiyan_kuanggu', 'weiyan_qimou'],
        weight: { slash: 1.1, peach: 1.05 },
    },
    {
        // 枪舞（张星彩）：点数≤弃置牌的【杀】不可响应，点数≥的不计次数 ——
        // 一整个阶段都围着【杀】转
        skills: ['zhangxingcai_qiangwu', 'zhangxingcai_shenxian'],
        weight: { slash: 1.2 },
    },
    {
        // 秉纪（SP赵俨）：手牌**花色均相同**时才可展示，视为【桃】或不计次数的【杀】——
        // 同花色成组直接决定能不能发动
        skills: ['zhaoyan_sp_bingji', 'zhaoyan_sp_funing'],
        weight: { suitPair: 1.15 },
    },
    {
        // 动虚（族陈泰）：需要【闪】时把装备区的牌置出，视为使用【闪】（阴还能摸到攻击范围）——
        // 闪可以现造，不必囤
        skills: ['chentai_zu_dongxu', 'chentai_zu_fenjian'],
        weight: { dodge: 0.95, slash: 0.95 },
    },
    {
        // 雪恨（关银屏）：展示的手牌可当不计次数的【杀】，虎啸还直接补火焰伤害 ——
        // 手牌本身就是杀
        skills: ['guanyinping_xuehen', 'guanyinping_huxiao'],
        weight: { slash: 0.95 },
    },
    {
        // 陷阵（界高顺）：拼点赢后对该角色用牌无距离与次数限制；禁酒又把【酒】全变成 K 点【杀】
        skills: ['gaoshun_xianzhen', 'gaoshun_jinjiu'],
        weight: { slash: 1.1 },
    },
    {
        // 龙怒（神刘备）：阳面红色手牌全视为火【杀】，阴面锦囊牌全视为雷【杀】——
        // 杀能现造，红牌与锦囊是燃料
        skills: ['liubei_shen_longnu', 'liubei_shen_jieying'],
        weight: { slash: 0.95, red: 1.05 },
    },
    {
        // 图射（刘焉）：手里**没有基本牌**时使用非装备牌才摸牌 —— 留基本牌等于关掉自己的引擎；
        // 立牧再靠判定区的牌解除距离与次数限制
        skills: ['liuyan_tuyi', 'liuyan_limu'],
        weight: { slash: 0.9, dodge: 0.9, peach: 0.95, diamond: 1.15, other: 1.08 },
    },
    {
        // 合击（吴景）：别人结算完【决斗】或红【杀】后，他可追加一张无距离与次数限制的【杀】——
        // 杀多一个使用窗口
        skills: ['wujing_heji', 'wujing_liubing'],
        weight: { slash: 1.1 },
    },
    {
        // 峻攻（高览）：弃 X 张牌或失 X 点体力视为出杀（X 递增）—— 杀能现造，散牌是燃料
        skills: ['gaolan_jungong', 'gaolan_dengli'],
        weight: { slash: 0.95, other: 1.1 },
    },
    {
        // 陇骁（星马岱）：对已损失体力小于自己的角色使用牌不计次数 —— 追残血时可以连打
        skills: ['madai_xing_longxiao', 'madai_xing_yinfeng'],
        weight: { slash: 1.1 },
    },
    {
        // 灭害（SP华佗）：两张牌当无距离无次数限制的刺【杀】，已受伤角色还会回血摸牌 ——
        // 杀不必囤，牌多才是关键
        skills: ['huatuo_sp_miehai'],
        weight: { slash: 0.95, other: 1.1 },
    },
    {
        // 武圣（SP关羽）：一张手牌即可当【杀】，且对展示过红牌的角色前 X 张【杀】无距离与次数限制
        skills: ['guanyu_sp_wusheng', 'guanyu_sp_yijue'],
        weight: { slash: 0.95 },
    },
    {
        // 缮甲（曹纯）：摸三弃 X，弃的牌里若没有基本牌就能加【杀】次数 —— 基本牌不该先弃
        skills: ['caochun_shanjia'],
        weight: { slash: 1.1 },
    },
    {
        // 流矢（曹性）：把一张**♥**牌置于牌堆顶视为无距离与次数限制的【杀】——
        // 红桃是他的弹药，实体【杀】反而多余
        skills: ['caoxing_liushi', 'caoxing_zhanwan'],
        weight: { heart: 1.15, slash: 0.95 },
    },
    {
        // 探锋（族陆景）：视为出不计次数、无视防具的【杀】，绝围还能用装备牌重铸/令牌无效 ——
        // 杀能现造，装备牌是燃料
        skills: ['lujing_zu_tanfeng', 'lujing_zu_juewei'],
        weight: { slash: 0.95, other: 1.05 },
    },
    {
        // 卸尾/诱阙（管亥）：两张手牌置为「饵」，视为【杀】或【闪】；诱阙还要比点数、♠饵
        skills: ['guanhai_xiewan', 'guanhai_youque'],
        weight: { slash: 0.95, other: 1.1 },
    },
    {
        // 追命（转马超）：声明颜色猜中后，此【杀】不计次数、不可响应且伤害 +1 ——
        // 一张杀能打出的上限极高
        skills: ['machao_shan_zhuiming'],
        weight: { slash: 1.2 },
    },
    {
        // 透髓（成济）：任意张牌置于牌堆底，视为一张需要等量【闪】的【杀】——
        // 牌越多这一刀越重，实体杀反而是多余
        skills: ['chengji_tousui', 'chengji_chuming'],
        weight: { other: 1.1, slash: 0.95 },
    },
    {
        // 作威/自固（孙綝）：手牌数与装备区牌数比较决定「不能被响应 / 掉血 / 摸两张」，
        // 自固又直接搬装备牌 —— 装备与散牌都是筹码
        skills: ['sunchen_zuowei', 'sunchen_zigu'],
        weight: { other: 1.1 },
    },
    {
        // 散谣（界马谡）：弃任意张牌，对等量名体力最高角色各造成 1 点伤害 —— 牌就是伤害
        skills: ['masu_sanyao', 'masu_zhiman'],
        weight: { other: 1.1 },
    },
    {
        // 剑合（张华）：重铸**至少两张同名牌或装备牌**才发动 —— 同名成组与装备堆量
        skills: ['zhanghua_jianhe', 'zhanghua_chuanwu'],
        weight: { namePair: 1.12 },
    },
    {
        // 鸩毒（何太后）：每个出牌阶段开始弃一张手牌令对方喝酒并掉 1 点血 —— 手里得有余牌
        skills: ['hetaihou_zhendu'],
        weight: { other: 1.1 },
    },
    {
        // 赍志（SP荀彧）：**其他角色不能对你使用【桃】**，只能靠自己濒死回 1 点——
        // 桃在别人手里用不到他身上，留在自己手里也只是牌，价值低于常规
        skills: ['xunyu_sp_jizhi', 'xunyu_sp_huice'],
        weight: { peach: 0.9 },
    },
    {
        // 却敌/椎锋（文鸯）：对唯一目标出【杀】/【决斗】后可弃一张**基本牌**加伤，
        // 椎锋还能失体力当【决斗】
        skills: ['wenyang_quedi', 'wenyang_zhuifeng'],
        weight: { slash: 1.1 },
    },
    {
        // 巧计（界貂蝉）：获得离间或离魂，离间每次要弃一张牌；闭月又在没手牌时摸两张 ——
        // 两头都指向「手牌留少、用掉更值钱」
        skills: ['diaochan_jie_qiaoji', 'diaochan_jie_biyue'],
        weight: { other: 0.9 },
    },
    {
        // 势斩（界华雄）：令对方视为对他使用【决斗】—— 决斗要靠【杀】顶，杀不能空
        skills: ['huaxiong_shizhan', 'huaxiong_yaowu'],
        weight: { slash: 1.1 },
    },
    {
        // 乘变（SP刘备）：准备/结束阶段视为使用【决斗】，拼点赢后把手牌摸至体力上限 ——
        // 决斗要靠【杀】顶
        skills: ['liubei_sp_chengbian'],
        weight: { slash: 1.1 },
    },
    {
        // 奋剑（夏侯荣）：需要【决斗】或【桃】时视为使用，代价是本回合受到的伤害 +1 ——
        // 桃与决斗都能现造，桃不必囤
        skills: ['xiahourong_fenjian'],
        weight: { peach: 0.95 },
    },
    {
        // 谬焰（王瓘）：**黑色牌**当【火攻】，失路受伤后按体力值摸牌 —— 黑牌是燃料
        skills: ['wangguan_miaoyan', 'wangguan_shilu'],
        weight: { black: 1.1 },
    },
    {
        // 长标/巨象/烈刃（界祝融）：任意张手牌当无距离【杀】；南蛮对她无效 ——
        // 杀能现造，散牌是长标的成本
        skills: ['zhurong_changbiao', 'zhurong_juxiang', 'zhurong_lierend'],
        weight: { slash: 0.95, other: 1.05 },
    },
    {
        // 蛮王（SP孟获）：弃任意张牌依次执行等量项（拿技能 / 摸牌 / 回血 / 摸两张）——
        // 牌越多这一轮越值
        skills: ['menghuo_sp_manwang'],
        weight: { other: 1.1 },
    },
    {
        // 双雄（界颜良文丑）：弃一张牌后，本回合可把**与它颜色不同**的牌当【决斗】——
        // 手牌红黑两色都得有，同色堆在一起等于自断一半
        skills: ['yanliang_shuangxiong'],
        weight: { colorPair: 0.9 },
    },
    {
        // 知略（星张郃）：摸一张视为使用不计次数、无距离的普通【杀】——
        // 摸牌就能出杀，不必囤
        skills: ['zhanghe_xing_zhilue'],
        weight: { slash: 0.95 },
    },
    // ── 乱斗·控制/辅助/防御/回复/特殊 140 名：
    //    这些多是「给牌 / 换牌 / 看牌」，只有把某类牌变成成本、燃料或废牌的才登记 ──
    {
        // 绝途（族杨众）：弃牌阶段每种花色只留一张，其余全弃 —— 花色摊得越开，留下的越多
        skills: ['yangzhong_zu_juetu'],
        weight: { suitPair: 0.9 },
    },
    {
        // 活墨（钟繇）：把黑色**非基本牌**置于牌堆顶当基本牌 —— 锦囊与装备是弹药，
        // 基本牌本身不该被这条抬高，所以用 other 而不是 black
        skills: ['zhongyao_huomo'],
        weight: { other: 1.1 },
    },
    {
        // 燕语（界夏侯氏）：出牌阶段可重铸【杀】，本阶段失去两张【杀】还能让男性角色摸两张 ——
        // 杀在她手里是过牌与给牌的燃料
        skills: ['xiahoushi_yanyu'],
        weight: { slash: 1.1 },
    },
    {
        // 诛害（界徐庶）：把一张手牌当【杀】或【过河拆桥】打出 —— 杀能现造
        skills: ['xushu_zhuhai'],
        weight: { slash: 0.95 },
    },
    {
        // 定品（SP陈群）：每阶段要弃一张「本回合没用过也没弃过类别」的牌 ——
        // 手里得留着没用上的类别，散牌价值上升
        skills: ['chenqun_sp_dingpin'],
        weight: { other: 1.08 },
    },
    {
        // 无胁（卞玥）：回合结束交换手牌后，把手里所有伤害牌置于牌堆底 ——
        // 伤害牌在她手里是留不住的
        skills: ['bianyue_wuxie'],
        weight: { slash: 0.95 },
    },
    {
        // 沉雅（族王浑）：可令其重铸任意张「牌名字数为 X」的牌 —— 字数决定可重铸的范围
        skills: ['wanghun_zu_chenya'],
        weight: { nameLen: 1.1 },
    },
    {
        // 丰积（陈登）：回合开始时手牌数不低于上回合结束就能摸两张 ——
        // 手牌「不减少」本身有收益，留牌意愿高于一般辅助
        skills: ['chendeng_fengji'],
        weight: { other: 1.08 },
    },
    {
        // 定安（族荀彧）：一个牌名每回合第二次被使用后有收益 —— 同名成组才有第二张
        skills: ['xunyu_zu_dingan'],
        weight: { namePair: 1.1 },
    },
    {
        // 清绝（族荀莳）：重复花色的牌才是可弃燃料，四色各一张反而无法发动清绝；
        // 交给队友后成为萦香牌，队友使用双方各摸一张
        skills: ['xunshi_zu_qingjue', 'xunshi_zu_yingxiang'],
        weight: { suitPair: 1.12, other: 1.04 },
    },
    {
        // 死谏（势田丰）：失去最后一张手牌就能摸两张 —— 把手牌打空反而是收益
        skills: ['tianfeng_shi_sijian'],
        weight: { other: 0.95 },
    },
    {
        // 卫境（鲁芝）：需要【杀】或【闪】时直接视为使用 —— 两类都能现造
        skills: ['luzhi_weijing'],
        weight: { slash: 0.95, dodge: 0.95 },
    },
    {
        // 定州（神鲁肃）：要交给对方「其场上牌数」张手牌才换得到 —— 手里得有存货
        skills: ['lusu_jing_dingzhou', 'lusu_jing_zhimeng'],
        weight: { other: 1.1 },
    },
    {
        // 龙吟（关平）：弃一张牌令【杀】不计次数，红【杀】还摸一张 —— 杀多一个窗口
        skills: ['guanping_jie_longyin', 'guanping_jie_jieyong'],
        weight: { slash: 1.1 },
    },
    {
        // 同协（赵俨）：带「协」的角色互相追【杀】，杀多一层联动
        skills: ['zhaoyan_tongxie'],
        weight: { slash: 1.1 },
    },
    {
        // 殿军（SP张翼）：回合结束固定受 1 点伤害换一个额外出牌阶段 —— 桃是续命成本
        skills: ['zhangyi_sp_dianjun', 'zhangyi_sp_kangrui'],
        weight: { peach: 1.1 },
    },
    {
        // 抚蛮（马忠）：把手牌交给别人并视为【杀】，造成伤害就摸两张 —— 牌就是弹药
        skills: ['mazhong_fuman'],
        weight: { other: 1.08 },
    },
    {
        // 利熏（李肃）：出牌阶段开始判定，珠多时要弃牌再失体力 —— 手里得有可弃的牌
        skills: ['lisu_lixun', 'lisu_kuizhu'],
        weight: { other: 1.08 },
    },
    {
        // 请君/设伏（吕伯奢）：「伏兵」要与对方牌的**颜色和类别**都相同才生效 ——
        // 手牌颜色类别越单一，能盖住的组合越少
        skills: ['lvboshe_shefu'],
        weight: { colorPair: 0.9 },
    },
    {
        // 胆守（界朱然）：每执行一项都要弃「序号数」张牌，做到第四项要弃四张
        skills: ['zhuran_danshou'],
        weight: { other: 1.1 },
    },
    {
        // 魄袭（神甘宁）：弃自己与对方手里**四种不同花色**的牌才有最高收益 —— 花色要摊开
        skills: ['ganning_shen_poxi'],
        weight: { suitPair: 0.9 },
    },
    {
        // 辟田（郑浑）：手牌上限会越涨越高，结束阶段还能摸到上限 —— 手牌多是常态
        skills: ['zhenghun_pitian'],
        weight: { other: 1.08 },
    },
    {
        // 众信（志张角）：每种牌名每回合限一次、记录牌名后才有后续收益 —— 牌名摊开才转得动
        skills: ['zhangjiao_zhi_zhongxin'],
        weight: { namePair: 0.9 },
    },
    {
        // 整兵（闪张辽）：重铸【桃】/【酒】换一个额外出牌阶段，重铸【杀】涨手牌上限 ——
        // 基本牌在这套循环里是燃料，桃最值钱
        skills: ['zhangliao_shan_zhengbing'],
        weight: { peach: 1.15, slash: 1.05 },
    },
    {
        // 骁果（张虎乐綝）：弃一张**基本牌**令对方弃装备或掉血 —— 基本牌是弹药
        skills: ['zhanghuyuechen_xiaoguo', 'zhanghuyuechen_xijue'],
        weight: { slash: 1.1, dodge: 1.05 },
    },
    {
        // 登锋（谋张辽）：可直接从牌堆里拿一张【杀】—— 杀不必囤
        skills: ['zhangliao_mou_dengfeng', 'zhangliao_mou_tuxi'],
        weight: { slash: 0.95 },
    },
    {
        // 怀异（界公孙渊）：展示手牌后弃掉**一种颜色的全部**，弃得越多拿得越多 ——
        // 两色都要有（单一色会被整色弃光），且牌多才换得多
        skills: ['gongsunyuan_jie_huaiyi'],
        weight: { colorPair: 0.9, other: 1.05 },
    },
    {
        // 渐专（谋曹爽）：本阶段每用一张牌就弃/摸/重铸 X 张，X 逐次递增 —— 手里要有存货
        skills: ['caoshuang_mou_jianzhuan'],
        weight: { other: 1.08 },
    },
    {
        // 侵凌（界刘封）：弃一张牌视为【杀】，命中则摸一张、不中则变为「逆」——
        // 杀能现造
        skills: ['liufeng_xiansi', 'liufeng_qinling'],
        weight: { slash: 0.95 },
    },
    {
        // 慨公（骥李典）：交换手牌与牌堆底时至少要**三种花色**才可使用其中一张 —— 花色要摊开
        skills: ['lidian_ji_kaigong', 'lidian_ji_duanjin'],
        weight: { suitPair: 0.9 },
    },
    {
        // 设伏（SP陈宫 / SP程昱）：伏兵要与对方牌的**颜色和类别**都相同才生效 —— 与吕伯奢同理
        skills: ['chengong_sp_shefu', 'chengyu_sp_shefu'],
        weight: { colorPair: 0.9 },
    },
    {
        // 峻刑（界满宠）：弃任意张手牌令对方弃等量张并失体力 —— 弃得越多越痛
        skills: ['manchong_junxing'],
        weight: { other: 1.1 },
    },
    {
        // 魅步（孙鲁育）：弃一张牌令对方本阶段带「止息」—— 手里要有余牌
        skills: ['sunluyu_meibu', 'sunluyu_mumu'],
        weight: { other: 1.08 },
    },
    {
        // 慎断（界韩浩史涣）：**黑色非锦囊牌**当无距离【兵粮寸断】 —— 黑杀与黑装备是控制燃料
        skills: ['hanhaoshihuan_shenduan'],
        weight: { black: 1.15 },
    },
    {
        // 巧变（界张郃）：弃一张手牌换一个阶段 —— 手牌是可花掉的资源
        skills: ['zhanghe_jie_qiaobian'],
        weight: { other: 1.05 },
    },
    {
        // 待劳（闪陆逊）：没有可以使用的手牌时才能摸两张 —— 手牌空反而是收益
        skills: ['luxun_shan_dailao'],
        weight: { other: 0.9 },
    },
    {
        // 狂战（谋典韦）：手牌越少越接近摸至体力上限，且拼点需要可弃的牌
        skills: ['dianwei_mou_kuangzhan'],
        weight: { other: 1.05 },
    },
    {
        // 隽谋（谋陆逊）：回合外靠成为牌的目标触发，手牌越多越能选到合适颜色与火杀
        skills: ['luxun_mou_junmou'],
        weight: { other: 1.05 },
    },
    {
        // 猝袭（神张辽）：弃置一张牌令对方弃摸牌或掉血 —— 手里要有余牌
        skills: ['zhangliao_shen_cuxi'],
        weight: { other: 1.05 },
    },
    {
        // 镇御（谋朱然）：横置一名角色即可视为使用基本牌 —— 杀/闪/桃都能现造
        skills: ['zhuran_mou_zhenyu', 'zhuran_mou_jielu'],
        weight: { slash: 0.95, dodge: 0.95, peach: 0.95 },
    },
    {
        // 进谏（骆统）：可以把受到的伤害 -1、造成的伤害 +1 —— 更敢拿血换节奏，闪的意愿低一档
        skills: ['luotong_jinjian', 'luotong_renzheng'],
        weight: { dodge: 0.95 },
    },
    {
        // 先著（闪张郃）：弃一张**非伤害牌**视为不计次数的【杀】；穷途又能视为无懈 ——
        // 杀与无懈都能现造
        skills: ['zhanghe_shan_xianzhu', 'zhanghe_shan_qiongtu'],
        weight: { slash: 1.1, negate: 0.9 },
    },
    {
        // 勤励（王皑）：结束阶段把「勤励」牌全弃掉换伤害 —— 摸来的牌本就是消耗品
        skills: ['wangai_qinli'],
        weight: { other: 0.95 },
    },
    {
        // 天辩（秦宓）：拼点牌若为**♥**点数视为 K —— 红桃是拼点王牌
        skills: ['qinmi_tianbian', 'qinmi_zhuandui', 'qinmi_jianzheng'],
        weight: { heart: 1.1 },
    },
    {
        // 慷忾（曹昂）：距离 1 内角色被【杀】目标时，摸一张并交给其一张（装备牌可直接使用）——
        // 手里有牌才给得出
        skills: ['caoang_kangkai'],
        weight: { other: 1.08 },
    },
    {
        // 怀橘（陆绩）：带「橘」时受到伤害直接防止 —— 有护盾，闪的必要性下降
        skills: ['luji_huaiyu', 'luji_yili', 'luji_zhenglun'],
        weight: { dodge: 0.95 },
    },
    {
        // 狭援/节钺（谋于禁）：靠「护甲」抵伤，狭援还要弃两张手牌补护甲 —— 牌与护甲都能换命
        skills: ['yujin_mou_xiayuan', 'yujin_mou_jieyue'],
        weight: { other: 1.08 },
    },
    {
        // 悲歌（界蔡文姬）：需要弃一张牌发动，花色与判定牌相同还能收回 —— 手里要有余牌
        skills: ['caiwenji_jie_beige', 'caiwenji_jie_duanchang'],
        weight: { other: 1.05 },
    },
    {
        // 火计/看破（界卧龙诸葛）：红牌当【火攻】、黑牌当【无懈可击】—— 两色都是转化燃料；
        // 八阵自带防具，闪的必要性低
        skills: ['wolong_jie_huoji', 'wolong_jie_kanpo', 'wolong_jie_bazhen'],
        weight: { red: 1.1, black: 1.1, dodge: 0.9 },
    },
    {
        // 据守（谋曹仁）：弃牌换护甲，装备牌还能当【无懈可击】用 —— 手牌/装备都换资源
        skills: ['caoren_mou_jushou', 'caoren_mou_jiewei'],
        weight: { other: 1.1, negate: 0.95 },
    },
    {
        // 刚烈（谋夏侯惇）：受到伤害后要弃一张牌或对来源造成伤害 —— 手里要有可弃的牌
        skills: ['xiahoudun_mou_ganglie', 'xiahoudun_mou_qingjian'],
        weight: { other: 1.08 },
    },
    {
        // 酒色（界董卓）：任意手牌或女性角色装备区的牌当【酒】—— 杀配酒是主力输出
        skills: ['dongzhuo_jiuse'],
        weight: { slash: 1.15 },
    },
    {
        // 权计（界钟会）：每点伤害都能让「权」涨手牌上限 —— 留得越多越稳
        skills: ['zhonghui_quanji', 'zhonghui_zili'],
        weight: { other: 1.08 },
    },
    {
        // 伤逝（界张春华）：手牌数低于已损失体力值就自动补上 —— 手牌少反而有补给
        skills: ['zhangchunhua_shangshi', 'zhangchunhua_jianmie', 'zhangchunhua_jueqing'],
        weight: { other: 0.95 },
    },
    {
        // 竭战（界赵云）：其他角色出牌阶段开始就视为对他使用【杀】（计入次数）——
        // 每个回合都要接一刀
        skills: ['zhaoyun_jie_jiezhan', 'zhaoyun_jie_longjin'],
        weight: { dodge: 1.05 },
    },
    {
        // 藏心（陆郁生）：摸牌数与受到的伤害防止都看牌堆底的**♥**牌
        skills: ['luyusheng_cangxin', 'luyusheng_runwei'],
        weight: { heart: 1.1 },
    },
    {
        // 镇胆（闪赵云）：把**非基本手牌**当任意基本牌用 —— 杀闪桃能现造，锦囊与装备是燃料
        skills: ['zhaoyun_shan_zhendan', 'zhaoyun_shan_longlin'],
        weight: { slash: 0.95, other: 1.1 },
    },
    {
        // 甘露（界吴国太）：交换装备后若差得多还要弃两张手牌 —— 手里要有余牌
        skills: ['wuguotai_jie_ganlu', 'wuguotai_jie_buyi'],
        weight: { other: 1.05 },
    },
    {
        // 资援（糜竺）：交给别人「点数之和为 13」的牌才能回血 —— 点数组合决定能不能发动
        skills: ['mizhu_ziyuan', 'mizhu_jujia'],
        weight: { valuePair: 1.15, other: 1.1 },
    },
]

/**
 * 结果缓存：一次出牌决策里，同一名角色的留牌倾向会被问上百次（每条候选都要问一遍），
 * 而它内部要为每条规则逐个技能调 `generalHasSkill`（单次约 90 次 id 归一）。
 *
 * 键覆盖 `generalHasSkill` 与 `roleTendencyOf` 读到的全部字段：
 * generalId、丢失/获得/临时技能、义绝失效标记，以及 focus 的三种取值（无 / >0 / ≤0）。
 * 武将定义是静态的，所以这组键足以判定「同一份输入」；返回副本保持
 * 「调用方拿到一个可以随便改的独立对象」这一原有的语义。
 */
const TENDENCY_CACHE_LIMIT = 4096
const tendencyCache = new Map<string, HandTendency>()

function tendencyKey(g: GeneralView, focus: number | undefined): string {
    return [
        g.generalId,
        (g.lostSkills ?? []).join(','),
        (g.acquiredSkills ?? []).join(','),
        (g.tempSkills ?? []).join(','),
        g.yijueNoSkillTurn === undefined ? '-' : 'yijue',
        focus === undefined ? 'none' : focus > 0 ? 'focused' : 'sheltered',
    ].join('|')
}

export function handTendencyOf(g: GeneralView | undefined, ctx?: TendencyContext): HandTendency {
    if (!g) return { ...NEUTRAL_HAND_TENDENCY }
    const cacheKey = tendencyKey(g, ctx?.focus)
    const cached = tendencyCache.get(cacheKey)
    if (cached) return { ...cached }
    const out = { ...NEUTRAL_HAND_TENDENCY }
    // 先套流派基线，再叠技能规则：基线负责大多数人，技能规则负责反直觉的个案
    const role = roleTendencyOf(g.generalId)
    if (role) {
        for (const key of TENDENCY_KEYS) out[key] *= role[key] ?? 1
    }
    const focus = ctx?.focus
    for (const rule of TENDENCY_RULES) {
        if (!rule.skills.some((id) => generalHasSkillMaybe(g, id))) continue
        // 有 focus 分支的规则：给了上下文就按「他是不是被集火对象」选一支
        const branch = rule.focus && focus !== undefined
            ? (focus > 0 ? rule.focus.focused : rule.focus.sheltered)
            : rule.weight
        for (const key of TENDENCY_KEYS) {
            out[key] *= branch[key] ?? 1
        }
    }
    for (const key of TENDENCY_KEYS) {
        out[key] = Math.max(TENDENCY_CLAMP.min, Math.min(TENDENCY_CLAMP.max, out[key]))
    }
    if (tendencyCache.size >= TENDENCY_CACHE_LIMIT) tendencyCache.clear()
    tendencyCache.set(cacheKey, out)
    return { ...out }
}

// ─────────────────────────────────────────────────────────────
// 牌 → 权重：发牌采样与手牌推断共用同一份分类
// ─────────────────────────────────────────────────────────────

/**
 * 牌在留牌倾向里的归类。转化牌（国色/断粮）按原始牌名归类，
 * 否则方块闪会被当成乐不思蜀留在手里。
 */
export function cardTendencyKind(card: Card): keyof HandTendency {
    const name = card.originalName ?? card.name
    if (isSlashCard({ name, category: card.category })) return 'slash'
    if (name === BasicCardName.DODGE) return 'dodge'
    if (name === BasicCardName.PEACH) return 'peach'
    if (name === TrickCardName.NEGATE) return 'negate'
    return 'other'
}

/**
 * 花色权重：闪与桃在牌堆里全是红牌，颜色对它们不构成偏好证据，固定为 1。
 * 其余牌按红黑取乘子。
 */
export function cardColorWeight(card: Card, tendency: HandTendency): number {
    const kind = cardTendencyKind(card)
    if (kind === 'dodge' || kind === 'peach') return 1
    return isBlackCard(card) ? tendency.black : tendency.red
}

/** 黑色非锦囊偏好：断粮只把黑基本牌/黑装备当燃料，黑锦囊不能兵住对手 */
export function cardBlackNonTrickWeight(card: Card, tendency: HandTendency): number {
    if (tendency.blackNonTrick === 1) return 1
    const category = card.originalCategory ?? card.category
    return isBlackCard(card) && category !== CardCategory.TRICK ? tendency.blackNonTrick : 1
}

/** 转化牌按原始牌名比较（国色把方块当乐不思蜀，花色仍是方块） */
function tendencyNameOf(card: Card): unknown {
    return card.originalName ?? card.name
}

/**
 * 成组偏好（集中度）的乘子：同花色 / 同颜色 / 同点数 / 同名牌越多，这张牌越值钱。
 *
 * `siblings` 是「同一手牌里的其它牌」：推断对手时是这一手已经抽到的牌，
 * 自己的弃牌取舍时是其余手牌。单张牌算不出成组收益，必须给它同伴才能算。
 *
 * 封顶按 2 张算：成组收益是边际递减的，5 张同花色不该叠成 5 倍；
 * 取「每张折算一半、最多两张」让一条规则最多把权重推到 ×1.6（与 TENDENCY_CLAMP 同量级）。
 */
export function cardConcentrationWeight(
    card: Card,
    tendency: HandTendency,
    siblings: readonly Card[],
): number {
    if (siblings.length === 0) return 1
    const countOf = (same: (a: Card, b: Card) => boolean): number =>
        siblings.reduce((n, other) => (other.id !== card.id && same(card, other) ? n + 1 : n), 0)
    const pair = (weight: number, count: number): number => 1 + (weight - 1) * Math.min(2, count) / 2
    return pair(tendency.suitPair, countOf((a, b) => a.suit === b.suit))
        * pair(tendency.colorPair, countOf((a, b) => isBlackCard(a) === isBlackCard(b)))
        * pair(tendency.valuePair, countOf((a, b) => a.value === b.value))
        * pair(tendency.namePair, countOf((a, b) => tendencyNameOf(a) === tendencyNameOf(b)))
}

/**
 * 牌名字数权重：杀/闪/桃 = 1，决斗 = 2，过河拆桥/无懈可击 = 4。
 * 承启这类「按素材字数之和换牌」的技能吃这一维；没有该偏好的武将恒为 1。
 */
export function cardNameLenWeight(card: Card, tendency: HandTendency): number {
    if (tendency.nameLen === 1) return 1
    const len = cardNameLength({ name: tendencyNameOf(card) as Card['name'] })
    return 1 + (tendency.nameLen - 1) * Math.min(3, Math.max(0, len - 1)) / 3
}

/**
 * 单花色权重：花色本身就是资源的武将（红颜的♠、龙魂的♣=闪、国色的♦）按花色取乘子。
 * 与红黑两维互补：红黑管「颜色类别」，单花色管「具体哪一种花色」，两者相乘。
 */
export function cardSuitWeight(card: Card, tendency: HandTendency): number {
    if (tendency.spade === 1 && tendency.heart === 1 && tendency.club === 1 && tendency.diamond === 1) return 1
    switch (card.suit) {
        case CardSuit.SPADE: return tendency.spade
        case CardSuit.HEART: return tendency.heart
        case CardSuit.CLUB: return tendency.club
        case CardSuit.DIAMOND: return tendency.diamond
        default: return 1
    }
}

/**
 * 单张牌的留牌权重 = 牌型偏好 × 花色偏好（红黑）× 单花色 × 成组偏好 × 牌名字数。
 * `siblings` 省略时只算前几项（沿用旧调用点的口径）。
 */
export function cardTendencyWeight(
    card: Card,
    tendency: HandTendency,
    siblings: readonly Card[] = [],
): number {
    return tendency[cardTendencyKind(card)]
        * cardColorWeight(card, tendency)
        * cardBlackNonTrickWeight(card, tendency)
        * cardSuitWeight(card, tendency)
        * cardConcentrationWeight(card, tendency, siblings)
        * cardNameLenWeight(card, tendency)
}

// ─────────────────────────────────────────────────────────────
// 弃牌阶段的超量弃置：他被迫弃掉这类牌，说明手里大概率还有
// ─────────────────────────────────────────────────────────────

export type SurplusKind = 'peach' | 'negate' | 'dodge'

/**
 * 弃牌证据能把「仍有这类牌」的权重抬多少（乘子 = 1 + Σ 权重 × boost）。
 *
 * 推理是单向的：弃桃是最强的正向信号（桃是公认最该留的牌，被迫弃掉说明原本不止一张）；
 * 弃无懈说明整手牌都在无懈之上，因此对闪/桃/杀也有一点外溢；弃闪最弱。
 * 只做抬高，不做反向推断——主动用掉的牌由牌池张数扣减负责。
 * 数值是启发式，宁可保守：单项最高 +55%，两类叠加也不到 ×2。
 */
export const SURPLUS_BOOST: Record<SurplusKind, Partial<Record<keyof HandTendency, number>>> = {
    peach: { peach: 0.55 },
    negate: { negate: 0.4, peach: 0.15, dodge: 0.2, slash: 0.1 },
    dodge: { dodge: 0.35, peach: 0.1 },
}


// ─────────────────────────────────────────────────────────────
// 「闪得住」的替代牌：倾国黑牌、龙胆杀
// ─────────────────────────────────────────────────────────────
/**
 * 回合外可以把非【闪】牌当【闪】打的技能。
 *
 * 猜「这个人闪不闪得住」时，只数实体【闪】会系统性地低估甄姬/赵云：
 * 甄姬手里一串黑锦囊等于一串闪。只登记能按牌池可数类别折算的来源
 * （黑牌、杀）；按单花色（龙魂♣、红颜♥）的暂不登记——未知牌池不公开花色分布，
 * 按黑牌近似会把概率抬得过高。
 */
export interface DodgeAliasRule {
    skills: string[]
    source: 'black' | 'slash'
    /**
     * 愿意把替代牌当【闪】打掉的比例（0..1）。
     *
     * 规则上「能闪」不等于「会闪」：甄姬的黑锦囊同时是倾国与输出资源，
     * 手里牌多时常常宁可吃这一下；赵云把【杀】当【闪】也会削掉自己的进攻手段。
     * 取 0.6~0.7 让她的闪避估计从「几乎必闪」回落到「明显高于常人」。
     */
    willingness: number
    note: string
}

export const DODGE_ALIAS_RULES: DodgeAliasRule[] = [
    { skills: ['zhenji_qingguo'], source: 'black', willingness: 0.6, note: '倾国：黑色手牌当【闪】' },
    { skills: ['zhaoyun_longdan'], source: 'slash', willingness: 0.7, note: '龙胆：【杀】当【闪】' },
]

export function dodgeAliasOf(g: GeneralView | undefined): DodgeAliasRule | null {
    if (!g) return null
    return DODGE_ALIAS_RULES.find((rule) => rule.skills.some((id) => generalHasSkillMaybe(g, id))) ?? null
}

