/**
 * 出牌阶段的「留桃 / 自己吃」判断 —— `ResponseType.PEACH_SAVE` 这个名字真正指的东西。
 *
 * 引擎不会为它发询问：桃在出牌阶段只能对自己用，"留还是吃"是 AI 在一次候选生成里的取舍，
 * 没有 pending、没有响应链。所以判定放在这里，而不是塞回 `ResponseType`。
 *
 * 口径是**净收益对比**，不是阈值堆叠：吃 = 回 1 点体力 + 少一张到期要弃的牌 + 躲开被拆/被夺；
 * 留 = 队里那张能救回来的人值多少。两边差不到 `PEACH_KEEP_TIE` 就返回 `null` 交推演。
 *
 * 「团队共享」体现在三处，缺一处这套判断就退化成「只看自己手里有没有第二张」：
 *  - 池子是**全队手牌**里的桃（`teamPeaches`），不是自己的桃——队友那张也能拿来救自己；
 *  - 谁更该被救用同一把尺子（`survivalWorth()`），主帅天然压过边锋；
 *  - 队友自己手上就有桃时，他濒死能自救，这张桃的救赎价值要按他手里的桃数折减
 *    （`allySelfPeaches`）——否则「留桃救人」会变成给一个已经能自救的人重复囤牌。
 *
 * 输入都是「事实」，不是结论：体力/手牌/上限由调用方从局面取，价值由 `survivalWorth()` 算，
 * 被夺风险由 `peachExposure()` 从敌方手牌总量推——调用点不需要自己拍脑袋定系数。
 */

export interface PeachKeepInput {
    /** 自己当前体力 / 上限 */
    hp: number
    maxHp: number
    /** 自己手牌张数与弃牌阶段上限（`getHandLimit()`，通常等于体力，会被技能改） */
    hand: number
    handLimit: number
    /** 全队（含自己）手牌里的【桃】张数 */
    teamPeaches: number
    /** 队友（含主帅）里是否有人体力 ≤ 2 */
    allyLowHp: boolean
    /** 本大回合对手预计打到自己身上的伤害 */
    incoming: number
    /** 自己与「最值得保的那名队友」的存活价值，同一把尺子（`survivalWorth()`） */
    selfWorth: number
    allyWorth: number
    /** 那名队友自己手上还有几张桃（含刚发到手的）：他能自救，这张桃就该少留一点 */
    allySelfPeaches?: number
    /** 手里这张桃到下次自己回合前被拆 / 被顺 / 被夺的暴露度 0..1（`peachExposure()`） */
    exposure: number
}

export interface PeachKeepVerdict {
    eat: boolean
    reason: string
}

/** 吃与留的净收益差不到这么多就认作两可，别用小数点后两位假装精确 */
export const PEACH_KEEP_TIE = 4
/** 1 点体力值多少分：与 `survivalWorth()` 的体力项同尺度 */
const HP_WORTH = 12
/** 每张超出上限的手牌，弃牌阶段要白扔一张，折多少分 */
const OVERAGE_WORTH = 6
/** 队里只剩这一张桃时的稀缺系数：它不只是「回 1 点体力」，还是这一轮唯一的救命手段 */
const SCARCE_PEACH = 1.3
/** 队里还有别的桃时，这一张的边际价值 */
const SPARE_PEACH = 0.3
/** 队友手上每有一张桃，他自救的底气就多一分：这张桃的救赎价值折掉这么多（0.9 封顶） */
const ALLY_SELF_PEACH = 0.45

/**
 * 队友自救能力对「留桃」价值的折减：手里 0 张时不折减，1 张折掉 45%，2 张及以上折掉 90%。
 * 只看他自己手上，不看全队池——池里那张如果本来就在他手里，轮到救自己时他先出。
 */
function selfSaveFactor(allySelfPeaches: number): number {
    return 1 - Math.min(0.9, Math.max(0, allySelfPeaches) * ALLY_SELF_PEACH)
}

/**
 * 存活价值：谁更值得把这张桃留给他。
 *
 * 主帅 > 边锋（少一个主帅直接输，边锋还能被拉起来），血量 > 上限，手牌多的人更能撑。
 * 只在同一局内做相对比较用，绝对值没有意义。
 */
export function survivalWorth(input: {
    commander: boolean
    hp: number
    maxHp: number
    hand: number
}): number {
    return (input.commander ? 60 : 30)
        + input.hp * HP_WORTH
        + (input.maxHp - input.hp) * (HP_WORTH / 2)
        + input.hand * 2
}

/**
 * 手里这张桃到下次自己回合前被拆 / 被顺走的暴露度。
 *
 * 牌堆 156 张里【顺手牵羊】5 张、【过河拆桥】6 张（`deck-meta.ts` 的关键牌表没有这两项，
 * 所以这里写死并注明依据）；敌方 `enemyHands` 张手牌里至少有一张的概率按无放回近似。
 * 只用来回答「这桃攥在手里还攥得住吗」，不做精确推断。
 */
export function peachExposure(enemyHands: number): number {
    if (enemyHands <= 0) return 0
    const disruptShare = 11 / 156
    return 1 - Math.pow(1 - disruptShare, enemyHands)
}

/**
 * 规则层判定。返回 `null` 表示「两可」，由调用方决定要不要花推演预算。
 *
 * 两条硬规则压在最前面，因为它们不是收益问题：
 *  - 没受伤就不能吃桃（规则本身）；
 *  - 1 血且这一刀确实会落在自己身上，先把自己抬起来，别指望濒死时那张桃还在。
 */
export function peachKeepByRule(input: PeachKeepInput): PeachKeepVerdict | null {
    const { hp, maxHp, hand, handLimit, teamPeaches, allyLowHp, incoming, selfWorth, allyWorth, exposure } = input
    if (hp >= maxHp) return { eat: false, reason: '满血，桃没有出手的理由' }
    if (hp <= 1 && incoming >= hp) return { eat: true, reason: '1 血且本轮有伤害' }

    // 吃：回 1 点体力，顺带把一张「反正到期要弃」的牌变成体力
    const overage = Math.max(0, hand - Math.max(0, handLimit))
    // 留：队里只剩这一张时，桃的全部价值就是「把最值得保的人从濒死拉回来」；
    // 还有第二张就摊薄——那张也能救，不必攥着这一张。
    // 队友自己手上握着桃的那部分自救能力要先扣掉，否则「共享」就退化成替他囤牌。
    const keepGain = allyLowHp
        ? HP_WORTH
            * Math.min(2, Math.max(0.5, allyWorth / Math.max(1, selfWorth)))
            * (teamPeaches <= 1 ? SCARCE_PEACH : SPARE_PEACH)
            * selfSaveFactor(input.allySelfPeaches ?? 0)
        : 0
    // 躲开被拆/被顺：躲掉的是「留」那一份价值本身，不是另一个常数——
    // 没人需要这张桃时被夺走也不心疼，有人等着救命时被夺走等于白送。
    const eatGain = HP_WORTH + overage * OVERAGE_WORTH + exposure * keepGain

    if (eatGain > keepGain + PEACH_KEEP_TIE) {
        if (overage > 0 && keepGain <= HP_WORTH) return { eat: true, reason: `手牌超上限 ${overage} 张，这张桃留着也要弃` }
        if (exposure >= 0.5 && keepGain <= HP_WORTH) return { eat: true, reason: '敌方手牌里拆/顺不少，留不住' }
        return { eat: true, reason: '队里桃够分，吃了不心疼' }
    }
    if (keepGain > eatGain + PEACH_KEEP_TIE) {
        return { eat: false, reason: teamPeaches <= 1 ? '队里只剩这一张，留给更值得保的人' : '队友更值得保' }
    }
    return null
}

/** 推演边际：吃与留的推演值差不到这个数，维持规则层的判断 */
export const PEACH_PLAY_MARGIN = 8
