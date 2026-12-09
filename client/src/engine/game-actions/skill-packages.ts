/**
 * 技能包注册清单与依赖注入。
 *
 * 每个技能包在自己的文件里用 registerSkillHandler / registerSkillResponse /
 * registerSkillOption 往 skill-registry 登记，注册发生在模块求值时；
 * 漏加载不会报错，症状只是「这名武将永远白板」。
 *
 * 需要引擎回调的包导出 `init*Skills(deps)`，由这里统一调用：
 * deps 由 index 组装一次，回调里引用的都是 index 的函数，所以方向仍是
 * index → skill-packages → 各包，包不反向持有 index 状态。
 *
 * 新增技能包：把文件放进这个目录，在 import 表与 SKILL_PACKAGES 各加一行；
 * 需要注入就再补一条 init 调用。checks/repo/_skill-packages-check.ts 校验清单。
 */
import { initWenqinSkills } from './wenqin-skills'
import { initXingganningSkills } from './xingganning-skills'
import { initCaorenSkills } from './caoren-skills'
import { initNewBrawlSkills } from './new-brawl-skills'
import { initBrawl2Skills } from './brawl2-skills'
import { initXiahourongSkills } from './xiahourong-skills'
import { initBrawl3Skills } from './brawl3-skills'
import { initWangyuanjiSkills } from './brawl8-skills'
import { initShenpeiSkills } from './shenpei-skills'
import { initChengongSpSkills } from './chengong-sp-skills'
import { initYanfurenSkills } from './yanfuren-skills'
import { initMifangSkills } from './mifang-skills'
import { initBrawl9Skills } from './brawl9-skills'
import { initBrawl10Skills } from './brawl10-skills'
import { initCaomaoSpSkills } from './caomao-sp-skills'
import { initBrawl15Skills } from './brawl15-skills'
import { initBrawl17Skills } from './brawl17-skills'
import { initBrawl19Skills } from './brawl19-skills'
import { initBrawl20Skills } from './brawl20-skills'
import { initBrawl21Skills } from './brawl21-skills'
import { initBrawl22Skills } from './brawl22-skills'
import { initBrawl23Skills } from './brawl23-skills'
import { initBrawl24Skills } from './brawl24-skills'
import { initBrawl26Skills } from './brawl26-skills'
import { initBrawl28Skills } from './brawl28-skills'
import { initBrawl29Skills } from './brawl29-skills'
import { initBrawl30Skills } from './brawl30-skills'
import { initBrawl31Skills } from './brawl31-skills'
import { initRuanyuSkills } from './ruanyu-skills'
import { initBrawl32Skills } from './brawl32-skills'
import { initBrawl33Skills } from './brawl33-skills'
import { initBrawl34Skills } from './brawl34-skills'
import { initBrawl35Skills } from './brawl35-skills'
import { initBrawl36Skills } from './brawl36-skills'
import { initBrawl37Skills } from './brawl37-skills'
import { initBrawl38Skills } from './brawl38-skills'
import { initBrawl39Skills } from './brawl39-skills'
import { initBrawl43Skills } from './brawl43-skills'
import { initBrawl45Skills } from './brawl45-skills'
import { initBrawl46Skills } from './brawl46-skills'
import { initBrawl40Skills } from './brawl40-skills'
import { initBrawl41Skills } from './brawl41-skills'
import { initBrawl42Skills } from './brawl42-skills'
import { initBrawl44Skills } from './brawl44-skills'
import { initZhangyiSkills } from './zhangyi-skills'
import { initBrawl5Skills } from './brawl5-skills'
import { initClassicExtraSkills } from './classic-extra-skills'

export const SKILL_PACKAGES: readonly string[] = [
    'new-brawl-skills',
    'brawl2-skills',
    'brawl3-skills',
    'brawl4-skills',
    'brawl5-skills',
    'brawl6-skills',
    'brawl8-skills',
    'brawl9-skills',
    'classic-extra-skills',
    'brawl12-skills',
    'brawl13-skills',
    'liubei-sp-skills',
    'wenqin-skills',
    'wenqin-kuangao',
    'xusheng-skills',
    'xingganning-skills',
    'xiahourong-skills',
    'caomao-sp-skills',
    'shenpei-skills',
    'brawl15-skills',
    'brawl16-skills',
    'brawl17-skills',
    'brawl18-skills',
    'brawl19-skills',
    'brawl20-skills',
    'brawl21-skills',
    'brawl22-skills',
    'brawl23-skills',
    'brawl26-skills',
    'brawl28-skills',
    'brawl29-skills',
    'brawl30-skills',
    'brawl31-skills',
    'ruanyu-skills',
    'brawl32-skills',
    'brawl33-skills',
    'brawl34-skills',
    'brawl35-skills',
    'brawl36-skills',
    'brawl37-skills',
    'brawl39-skills',
    'brawl40-skills',
    'brawl41-skills',
    'brawl42-skills',
    'brawl43-skills',
    'brawl44-skills',
    'brawl38-skills',
    'brawl45-skills',
    'brawl46-skills',
    'zhangyi-skills',
    'brawl24-skills',
    'brawl10-skills',
    'chengong-sp-skills',
    'lvboshe-skills',
    'huatuo-sp-skills',
    'caoren-skills',
    'liufeng-sp-skills',
    'yanfuren-skills',
    'mifang-skills',
    'wangji-jie-skills',
    'lvmeng-mou-skills',
    'bianyue-skills',
    'brawl11-skills',
    'brawl7-skills',
    'jianggan-sp-skills',
    'rogue-skills',
    'xiahouyuan-jie-skills',
    'pangtong-skills',
    'chunyuqiong-mou-skills',
    'simayi-shen-skills',
    'zhoutai-skills',
    'yujin-mou-skills',
    'caiwenji-jie-skills',
    'dongzhuo-jie-skills',
    'huaxiong-jie-skills',
    'litong-skills',
    'lidian-skills',
    'huangquan-skills',
    'xunyou-skills',
    'zumao-skills',
    'simayi-skills',
    'guojia-skills',
    'caoxing-skills',
    'fazheng-skills',
    'zhonghui-skills',
    'caochong-skills',
    'caorui-skills',
    'quancong-skills',
    'bulianshi-skills',
    'sunjian-shan-skills',
    'wenyang-skills',
    'jiaxu-skills',
    'xuncai-zu-skills',
    'wanghun-zu-skills',
    'chenlin-skills',
    'wanglun-zu-skills',
    'chengui-skills',
    'machao-mou-skills',
    'jianggan-skills',
    'zhaoyan-sp-skills',
    'zhangjiao-zhi-skills',
    'pengyang-skills',
    'sunluyu-skills',
    'wangguang-zu-skills',
    'xunyu-sp-skills',
    'wuguotai-skills',
    'yanghuiyu-skills',
    'weiyan-skills',
    'chengong-skills',
    'pangtong-sp-skills',
    'caoshuang-skills',
    'mazhong-skills',
    'manchong-skills',
    'zhenghun-skills',
    'zhanghua-skills',
    'zhanghe-shan-skills',
    'lvbu-jie-skills',
    'caomao-skills',
    'xiahoudun-skills',
    'qinlang-sp-skills',
    'jushou-skills',
    'huanggai-skills',
    'zhujun-shan-skills',
    'caoxiu-skills',
    'zhangchunhua-skills',
    'lisu-skills',
    'masu-skills',
    'cenhun-skills',
    'quyi-skills',
    'chengji-skills',
    'xiaoqiao-skills',
    'luotong-skills',
'zhangyi-sp-skills',
'wangguan-skills',
'dengzhi-skills',
'panjun-skills',
'lukang-skills',
'lingju-skills',
'dianwei-jie-skills',
'caoshuang-mou-skills',
'zhugejin-skills',
'quhuang-skills',
'xushao-skills',
'huangyueying-skills',
'xuyou-skills',
'zhugeliang-skills',
'liuba-skills',
]

/** 各包需要的引擎回调并集：每个 init 只取自己那几个键，其余键会被忽略 */
export type SkillPackageDeps =
    & Parameters<typeof initWenqinSkills>[0]
    & Parameters<typeof initXingganningSkills>[0]
    & Parameters<typeof initCaorenSkills>[0]
    & Parameters<typeof initNewBrawlSkills>[0]
    & Parameters<typeof initBrawl2Skills>[0]
    & Parameters<typeof initXiahourongSkills>[0]
    & Parameters<typeof initBrawl3Skills>[0]
    & Parameters<typeof initWangyuanjiSkills>[0]
    & Parameters<typeof initShenpeiSkills>[0]
    & Parameters<typeof initChengongSpSkills>[0]
    & Parameters<typeof initYanfurenSkills>[0]
    & Parameters<typeof initMifangSkills>[0]
    & Parameters<typeof initBrawl9Skills>[0]
    & Parameters<typeof initBrawl10Skills>[0]
    & Parameters<typeof initCaomaoSpSkills>[0]
    & Parameters<typeof initBrawl15Skills>[0]
    & Parameters<typeof initBrawl17Skills>[0]
    & Parameters<typeof initBrawl19Skills>[0]
    & Parameters<typeof initBrawl20Skills>[0]
    & Parameters<typeof initBrawl21Skills>[0]
    & Parameters<typeof initBrawl22Skills>[0]
    & Parameters<typeof initBrawl23Skills>[0]
    & Parameters<typeof initBrawl24Skills>[0]
    & Parameters<typeof initBrawl26Skills>[0]
    & Parameters<typeof initBrawl28Skills>[0]
    & Parameters<typeof initBrawl29Skills>[0]
    & Parameters<typeof initBrawl30Skills>[0]
    & Parameters<typeof initBrawl31Skills>[0]
    & Parameters<typeof initRuanyuSkills>[0]
    & Parameters<typeof initBrawl32Skills>[0]
    & Parameters<typeof initBrawl33Skills>[0]
    & Parameters<typeof initBrawl34Skills>[0]
    & Parameters<typeof initBrawl35Skills>[0]
    & Parameters<typeof initBrawl36Skills>[0]
    & Parameters<typeof initBrawl37Skills>[0]
    & Parameters<typeof initBrawl38Skills>[0]
    & Parameters<typeof initBrawl39Skills>[0]
    & Parameters<typeof initBrawl43Skills>[0]
    & Parameters<typeof initBrawl44Skills>[0]
    & Parameters<typeof initBrawl45Skills>[0]
    & Parameters<typeof initBrawl46Skills>[0]
    & Parameters<typeof initZhangyiSkills>[0]
    & Parameters<typeof initBrawl5Skills>[0]
    & Parameters<typeof initClassicExtraSkills>[0]

export function registerSkillPackages(deps: SkillPackageDeps): void {
    initWenqinSkills(deps)
    initXingganningSkills(deps)
    initCaorenSkills(deps)
    initNewBrawlSkills(deps)
    initBrawl2Skills(deps)
    initXiahourongSkills(deps)
    initBrawl3Skills(deps)
    initWangyuanjiSkills(deps)
    initShenpeiSkills(deps)
    initChengongSpSkills(deps)
    initYanfurenSkills(deps)
    initMifangSkills(deps)
    initBrawl9Skills(deps)
    initBrawl10Skills(deps)
    initCaomaoSpSkills(deps)
    initBrawl15Skills(deps)
    initBrawl17Skills(deps)
    initBrawl19Skills(deps)
    initBrawl20Skills(deps)
    initBrawl21Skills(deps)
    initBrawl22Skills(deps)
    initBrawl23Skills(deps)
    initBrawl24Skills(deps)
    initBrawl26Skills(deps)
    initBrawl28Skills(deps)
    initBrawl29Skills(deps)
    initBrawl30Skills(deps)
    initBrawl31Skills(deps)
    initRuanyuSkills(deps)
    initBrawl32Skills(deps)
    initBrawl33Skills(deps)
    initBrawl34Skills(deps)
    initBrawl35Skills(deps)
    initBrawl36Skills(deps)
    initBrawl37Skills(deps)
    initBrawl38Skills(deps)
    initBrawl39Skills(deps)
    initBrawl43Skills(deps)
    initBrawl45Skills(deps)
    initBrawl46Skills(deps)
    initBrawl40Skills(deps)
    initBrawl41Skills(deps)
    initBrawl42Skills(deps)
    initBrawl44Skills(deps)
    initZhangyiSkills(deps)
    initBrawl5Skills(deps)
    initClassicExtraSkills(deps)
}




