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
 * 新增技能包：把文件放进这个目录，在 `skill-packs-load.ts`（唯一副作用加载点）加一行 import；
 * 需要注入就再在本文件顶部 import 它的 `init*Skills`，并在 `registerSkillPackages` 里加一条调用。
 * 名字数组 `SKILL_PACKAGES` 已删除：它没有任何消费者，只负责跟 loader 漂移（漏登不报错）。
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




