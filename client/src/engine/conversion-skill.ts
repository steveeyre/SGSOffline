/**
 * 转换技当前形态（阴 / 阳）的统一取值。
 *
 * 各技能把形态存在自己的字段上（tianduYang、longnuYang、shenshiYin…），名字不统一，
 * 界面要显示就得有一处集中映射，否则每加一个转换技都要去 GamePage 里补一支 if。
 * 缺省值按各技能实现里的口径：`!== false` 视为阳；审时的字段是「阴」标记，`!== true` 才是阳。
 */
import { getGeneralById, getSkillDefById, skillBaseId } from './generals'

/** 只涉及形态字段的视图，实际传进来的可能是 GeneralInstance 或客户端的 GeneralClientView */
export interface ConversionStateHolder {
    tianduYang?: boolean
    longnuYang?: boolean
    dongxuYang?: boolean
    xuanzhuYang?: boolean
    chenglueYang?: boolean
    chigangYang?: boolean
    jiexuanYang?: boolean
    miaoyanYang?: boolean
    zhangliao_xing_weifeng_yang?: boolean
    luxun_sp_congfeng_yang?: boolean
    juzhanYang?: boolean
    shenshiYin?: boolean
    /// 观骨（族钟琰）/ 飞白（张芝）
    /// 承望（族诸葛瞻）/ 扶摇（族诸葛果）/ 凤燎（神庞统）
    chengwangYang?: boolean
    fuyaoYang?: boolean
    pangtongShenFengliaoYang?: boolean
    guanguYang?: boolean
    feibaiYang?: boolean
    chenzhiQuanShiYang?: boolean
    luxunMouJunmouYang?: boolean
    yangfengXuetuYang?: boolean
    /// 奋钺（皇甫嵩）/ 斗阵（李异谢旌）
    fenyueYang?: boolean
    douzhenYang?: boolean
    panghongPingzhiYang?: boolean
    guojiaSpXianmouYang?: boolean
    pangtongMouYinmouYang?: boolean
    yanjunChaoxiYang?: boolean
}

type YangReader = (g: ConversionStateHolder) => boolean

const CONVERSION_READERS: Record<string, YangReader> = {
    guojia_mou_tiandu: (g) => g.tianduYang !== false,
    liubei_shen_longnu: (g) => g.longnuYang !== false,
    chentai_zu_dongxu: (g) => g.dongxuYang !== false,
    lukai_xuanzhu: (g) => g.xuanzhuYang !== false,
    xuyou_chenglue: (g) => g.chenglueYang !== false,
    sunquan_shen_chigang: (g) => g.chigangYang !== false,
    wangyun_zu_jiexuan: (g) => g.jiexuanYang !== false,
    wangguan_miaoyan: (g) => g.miaoyanYang !== false,
    zhangliao_xing_weifeng: (g) => g.zhangliao_xing_weifeng_yang !== false,
    luxun_sp_congfeng: (g) => g.luxun_sp_congfeng_yang !== false,
    yanyan_juzhan: (g) => g.juzhanYang !== false,
    kuailiang_shenshi: (g) => g.shenshiYin !== true,
    zhongyan_zu_guangu: (g) => g.guanguYang !== false,
    zhangzhi_feibai: (g) => g.feibaiYang !== false,
    huangfusong_fenyue: (g) => g.fenyueYang !== false,
    liyixiejing_douzhen: (g) => g.douzhenYang !== false,
    zhugezhan_zu_chengwang: (g) => g.chengwangYang !== false,
    zhugeguo_zu_fuyao: (g) => g.fuyaoYang !== false,
    pangtong_shen_fengliao: (g) => g.pangtongShenFengliaoYang !== false,
    panghong_pingzhi: (g) => g.panghongPingzhiYang !== false,
    chenzhi_quanshi: (g) => g.chenzhiQuanShiYang !== false,
    luxun_mou_junmou: (g) => g.luxunMouJunmouYang !== false,
    yangfeng_xuetu: (g) => g.yangfengXuetuYang !== false,
    guojia_sp_xianmou: (g) => g.guojiaSpXianmouYang !== false,
    pangtong_mou_yinmou: (g) => g.pangtongMouYinmouYang !== false,
    yanjun_chaoxi: (g) => g.yanjunChaoxiYang !== false,
}

/** 这个技能当前是不是阳形态；非转换技或没有形态字段时返回 undefined */
export function conversionYangOf(general: ConversionStateHolder | null | undefined, skillId: string): boolean | undefined {
    if (!general) return undefined
    const reader = CONVERSION_READERS[skillBaseId(skillId)]
    return reader ? reader(general) : undefined
}

/** 技能名后面的形态后缀：转换技「（阳）/（阴）」，其它技能空串 */
export function conversionTag(general: ConversionStateHolder | null | undefined, skillId: string): string {
    const yang = conversionYangOf(general, skillId)
    if (yang === undefined) return ''
    return yang ? '（阳）' : '（阴）'
}

export interface ConversionStateHolderLike extends ConversionStateHolder {
    generalId?: string
    acquiredSkills?: string[]
    tempSkills?: string[]
    lostSkills?: string[]
}

export interface ConversionStateEntry {
    skillId: string
    name: string
    /** 当前是否阳面 */
    yang: boolean
}

/** 武将当前拥有的全部转换技及其形态（武将卡 / 主视角卡显示阴、阳徽章用） */
export function conversionStatesOf(
    general: ConversionStateHolderLike | null | undefined,
): ConversionStateEntry[] {
    if (!general) return []
    const def = general.generalId ? getGeneralById(general.generalId) : undefined
    const lost = new Set(general.lostSkills ?? [])
    const ids = new Set<string>()
    for (const skill of def?.skills ?? []) ids.add(skill.id)
    for (const id of [...(general.acquiredSkills ?? []), ...(general.tempSkills ?? [])]) ids.add(id)
    const out: ConversionStateEntry[] = []
    for (const skillId of ids) {
        if (lost.has(skillId)) continue
        const yang = conversionYangOf(general, skillId)
        if (yang === undefined) continue
        out.push({
            skillId,
            name: getSkillDefById(skillId)?.name ?? def?.skills.find((s) => s.id === skillId)?.name ?? skillId,
            yang,
        })
    }
    return out
}
