/**
 * 伤害结算参数（dealDamage 的 opts）。
 *
 * 半路被打断的伤害（恪守 / 倾袭 / 竭缘 / 修好 / 无谋）会把当时的参数原样存进
 * pending.context，结算恢复时再传回 dealDamage，所以这些字段必须与上下文里
 * 存的形状保持一致。
 */
export interface DamageOpts {
    nature?: 'normal' | 'fire' | 'thunder'
    fromSlash?: boolean
    /** 伤害由【决斗】造成 */
    fromDuel?: boolean
    ignoresArmor?: boolean
    /** 天香放弃后再次结算时跳过防具修正（伤害值已修正过） */
    skipArmor?: boolean
    /** 天香放弃后再次结算时不再询问天香，避免无限循环 */
    skipTianxiang?: boolean
    /** 铁索传导出的伤害不再二次传导，避免链式重复结算 */
    chainTransmit?: boolean
    /** 制蛮（马谡）已放弃，避免重复询问 */
    skipZhiman?: boolean
    /** 义释（星黄忠）已询问过或已减伤，避免重复询问 */
    skipHuangzhongXingYishi?: boolean
    /** 绝情（SP张春华）已询问过 */
    skipZhangchunhuaSpJueqing?: boolean
    /** 绝情（SP张春华）锁定态转化已处理 */
    skipZhangchunhuaSpJueqingLocked?: boolean
    /** 倾袭（曹休）已结算，避免重复询问 */
    skipQingxi?: boolean
    /** 怀橘（陆绩）已放弃，避免重复询问 */
    skipHuaiyu?: boolean
    /** 竭缘（灵雎）已结算，避免重复询问 */
    skipJieyuan?: boolean
    /** 修好（邓芝）已放弃，避免重复询问 */
    skipXiuhao?: boolean
    /** 同协（赵俨）已询问完或已防止，避免重复询问 */
    skipTongxie?: boolean
    /** 覆火（界庞统）已询问过，避免重复询问 */
    skipFuhuo?: boolean
    /** 帷幕（贾诩）已放弃，避免重复询问 */
    skipWeimu?: boolean
    /** 别君（李婉）已放弃，避免重复询问 */
    skipBiejun?: boolean
    /** 对辩（SP蒋干）已询问过，避免重复询问 */
    skipDuibian?: boolean
    /** 诳城（张特）已询问过，避免重复询问 */
    skipKuangcheng?: boolean
    /** 望族（SP陈登）已询问/已减伤，避免恢复结算时重复询问 */
    skipWangzu?: boolean
    /** 恪守（陆抗）已结算过的方向 */
    keshouDone?: string[]
    /** 清约（仓慈）已放弃，避免重复询问 */
    skipQingyue?: boolean
    /** 竭缘放弃后继续结算时沿用的选项 */
    lingju_jieyuan_resumeOpts?: DamageOpts
    /**
     * 已经结算过的静态伤害修正。
     *
     * dealDamage 中途被询问打断后，恢复时会从函数开头重跑；若不记录，骄恣、链祸、
     * 公清等每次都满足条件的修正会在每次恢复时再叠加一遍。
     */
    staticApplied?: string[]
    /** 荡异（司马昭）已询问过，避免恢复结算时重复询问 */
    skipDangyi?: boolean
    /** 荡异（司马昭）确认发动：本次伤害在荡异修正段 +1 */
    dangyiBonus?: boolean
    /** 寅君（曹轶）：无伤害来源的【杀】伤害 */
    noDamageSource?: boolean
    /** 黩武（界诸葛恪）：伤害来源下标；目标因本次伤害入濒死后，存活时由伤害尾触发失去体力与本回合失效 */
    duwuJieOwnerIndex?: number
}

