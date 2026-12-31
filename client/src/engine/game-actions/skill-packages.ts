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
import { initWangyunZuSkills } from './wangyun-zu-skills'
import { initHuanjieSkills } from './huanjie-skills'
import { initXiahourongSkills } from './xiahourong-skills'
import { initLiujinliupeiSkills } from './liujinliupei-skills'
import { initWangyuanjiSkills } from './wangyuanji-skills'
import { initShenpeiSkills } from './shenpei-skills'
import { initChengongSpSkills } from './chengong-sp-skills'
import { initYanfurenSkills } from './yanfuren-skills'
import { initMifangSkills } from './mifang-skills'
import { initZhangliaoMouSkills } from './zhangliao-mou-skills'
import { initSunquanZhiSkills } from './sunquan-zhi-skills'
import { initCaomaoSpSkills } from './caomao-sp-skills'
import { initBuzhiSkills } from './buzhi-skills'
import { initLuxunShanSkills } from './luxun-shan-skills'
import { initDianweiMouSkills } from './dianwei-mou-skills'
import { initLuxunMouSkills } from './luxun-mou-skills'
import { initZhaoyunJieSkills } from './zhaoyun-jie-skills'
import { initWangchenZuSkills } from './wangchen-zu-skills'
import { initGuanhaiSkills } from './guanhai-skills'
import { initGuanyuSpSkills } from './guanyu-sp-skills'
import { initWenyangSpSkills } from './wenyang-sp-skills'
import { initZhujiSkills } from './zhuji-skills'
import { initGuojiaMouSkills } from './guojia-mou-skills'
import { initZhugeliangSpSkills } from './zhugeliang-sp-skills'
import { initLvbuShenSkills } from './lvbu-shen-skills'
import { initWutuguSkills } from './wutugu-skills'
import { initZhongyanZuSkills } from './zhongyan-zu-skills'
import { initRuanyuSkills } from './ruanyu-skills'
import { initXunshuZuSkills } from './xunshu-zu-skills'
import { initChangxiSkills } from './changxi-skills'
import { initYuanshaoSkills } from './yuanshao-sp-skills'
import { initYujinSpSkills } from './yujin-sp-skills'
import { initWukuangSkills } from './wukuang-skills'
import { initZhongyaoSpSkills } from './zhongyao-sp-skills'
import { initLusuSpSkills } from './lusu-sp-skills'
import { initSunquanSpSkills } from './sunquan-sp-skills'
import { initSimayiSpSkills } from './simayi-sp-skills'
import { initZhangniSkills } from './zhangni-skills'
import { initHuatuoJieSkills } from './huatuo-jie-skills'
import { initGanningJieSkills } from './ganning-jie-skills'
import { initGeneralsShared } from './generals-shared'
import { initWangbiSkills } from './wangbi-skills'
import { initFeishiSkills } from './feishi-skills'
import { initXumuSkills } from './xumu-skills'
import { initXuhuangSpSkills } from './xuhuang-sp-skills'
import { initZhangyiSkills } from './zhangyi-skills'
import { initZhangheXingSkills } from './zhanghe-xing-skills'
import { initClassicExtraSkills } from './classic-extra-skills'
import { initDongzhuoJieSkills } from './dongzhuo-jie-skills'
import { initYangfengMouSkills } from './yangfeng-mou-skills'
import { initLiubianSkills } from './liubian-skills'
import { initXiahouyuanSpSkills } from './xiahouyuan-sp-skills'
import { initDongzhaoSkills } from './dongzhao-skills'
import { initGuanluSkills } from './guanlu-skills'
import { initDengaiSpSkills } from './dengai-sp-skills'
import { initLiuyaoSkills } from './liuyao-skills'
import { initRuanjiSkills } from './ruanji-skills'
import { initWangYangZuSkills } from './wang-yang-zu-skills'
import { initXunLuZuSkills } from './zu-xun-lu-skills'
import { initZhugeMiscSkills } from './zu-zhuge-misc-skills'
import { initLvdaiZhugeshanSkills } from './lvdai-zhugeshan-skills'
import { initZaozhiSkills } from './zaozhi-skills'
import { initLiaohuaSkills } from './liaohua-skills'
import { initLechenZhanghuSkills } from './lechen-zhanghu-skills'
import { initTaishiciSpSkills } from './taishici-sp-skills'
import { initLaiyingerSkills } from './laiyinger-skills'
import { initBrawlHandSkills } from './brawl-hand-skills'
import { initZhangfeiSpSkills } from './zhangfei-sp-skills'
import { initYujinJieSkills } from './yujin-jie-skills'
import { initCaozhenSpSidiSkills } from './caozhen-sp-skills'
import { initSunlubanJieSkills } from './sunluban-jie-skills'
import { initFiveNewGeneralsSkills } from './five-new-generals-skills'
import { initZhangyuSkills } from './zhangyu-skills'
import { initWangcanSkills } from './wangcan-skills'
import { initTangzhouSkills } from './tangzhou-skills'
import { initWannianJiangweiSkills } from './wannian-jiangwei-shen-skills'
import { initNiufuSkills } from './niufu-skills'


/** 各包需要的引擎回调并集：每个 init 只取自己那几个键，其余键会被忽略 */
export type SkillPackageDeps =
    & Parameters<typeof initWenqinSkills>[0]
    & Parameters<typeof initXingganningSkills>[0]
    & Parameters<typeof initCaorenSkills>[0]
    & Parameters<typeof initWangyunZuSkills>[0]
    & Parameters<typeof initHuanjieSkills>[0]
    & Parameters<typeof initXiahourongSkills>[0]
    & Parameters<typeof initLiujinliupeiSkills>[0]
    & Parameters<typeof initWangyuanjiSkills>[0]
    & Parameters<typeof initShenpeiSkills>[0]
    & Parameters<typeof initChengongSpSkills>[0]
    & Parameters<typeof initYanfurenSkills>[0]
    & Parameters<typeof initMifangSkills>[0]
    & Parameters<typeof initZhangliaoMouSkills>[0]
    & Parameters<typeof initSunquanZhiSkills>[0]
    & Parameters<typeof initCaomaoSpSkills>[0]
    & Parameters<typeof initBuzhiSkills>[0]
    & Parameters<typeof initLuxunShanSkills>[0]
    & Parameters<typeof initDianweiMouSkills>[0]
    & Parameters<typeof initLuxunMouSkills>[0]
    & Parameters<typeof initZhaoyunJieSkills>[0]
    & Parameters<typeof initWangchenZuSkills>[0]
    & Parameters<typeof initGuanhaiSkills>[0]
    & Parameters<typeof initGuanyuSpSkills>[0]
    & Parameters<typeof initWenyangSpSkills>[0]
    & Parameters<typeof initZhujiSkills>[0]
    & Parameters<typeof initZhangyuSkills>[0]
    & Parameters<typeof initWangcanSkills>[0]
    & Parameters<typeof initTangzhouSkills>[0]
    & Parameters<typeof initGuojiaMouSkills>[0]
    & Parameters<typeof initZhugeliangSpSkills>[0]
    & Parameters<typeof initLvbuShenSkills>[0]
    & Parameters<typeof initWutuguSkills>[0]
    & Parameters<typeof initZhongyanZuSkills>[0]
    & Parameters<typeof initRuanyuSkills>[0]
    & Parameters<typeof initXunshuZuSkills>[0]
    & Parameters<typeof initChangxiSkills>[0]
    & Parameters<typeof initYuanshaoSkills>[0]
    & Parameters<typeof initYujinSpSkills>[0]
    & Parameters<typeof initWukuangSkills>[0]
    & Parameters<typeof initZhongyaoSpSkills>[0]
    & Parameters<typeof initLusuSpSkills>[0]
    & Parameters<typeof initSunquanSpSkills>[0]
    & Parameters<typeof initSimayiSpSkills>[0]
    & Parameters<typeof initZhangniSkills>[0]
    & Parameters<typeof initXuhuangSpSkills>[0]
    & Parameters<typeof initHuatuoJieSkills>[0]
    & Parameters<typeof initGanningJieSkills>[0]
    & Parameters<typeof initGeneralsShared>[0]
    & Parameters<typeof initZhangyiSkills>[0]
    & Parameters<typeof initZhangheXingSkills>[0]
    & Parameters<typeof initClassicExtraSkills>[0]
    & Parameters<typeof initYangfengMouSkills>[0]
    & Parameters<typeof initLiubianSkills>[0]
    & Parameters<typeof initXiahouyuanSpSkills>[0]
    & Parameters<typeof initGuanluSkills>[0]
    & Parameters<typeof initLiuyaoSkills>[0]
    & Parameters<typeof initRuanjiSkills>[0]
    & Parameters<typeof initWangYangZuSkills>[0]
    & Parameters<typeof initXunLuZuSkills>[0]
    & Parameters<typeof initZhugeMiscSkills>[0]
    & Parameters<typeof initLvdaiZhugeshanSkills>[0]
    & Parameters<typeof initZaozhiSkills>[0]
    & Parameters<typeof initLiaohuaSkills>[0]
    & Parameters<typeof initLechenZhanghuSkills>[0]
    & Parameters<typeof initTaishiciSpSkills>[0]
    & Parameters<typeof initLaiyingerSkills>[0]
    & Parameters<typeof initBrawlHandSkills>[0]
    & Parameters<typeof initZhangfeiSpSkills>[0]
    & Parameters<typeof initYujinJieSkills>[0]
    & Parameters<typeof initCaozhenSpSidiSkills>[0]
    & Parameters<typeof initSunlubanJieSkills>[0]
    & Parameters<typeof initFiveNewGeneralsSkills>[0]
    & Parameters<typeof initWannianJiangweiSkills>[0]
    & Parameters<typeof initNiufuSkills>[0]

export function registerSkillPackages(deps: SkillPackageDeps): void {
    initWenqinSkills(deps)
    initXingganningSkills(deps)
    initCaorenSkills(deps)
    initWangyunZuSkills(deps)
    initHuanjieSkills(deps)
    initXiahourongSkills(deps)
    initLiujinliupeiSkills(deps)
    initWangyuanjiSkills(deps)
    initShenpeiSkills(deps)
    initChengongSpSkills(deps)
    initYanfurenSkills(deps)
    initMifangSkills(deps)
    initZhangliaoMouSkills(deps)
    initSunquanZhiSkills(deps)
    initCaomaoSpSkills(deps)
    // 伤害钩子的注册顺序有语义（先防止再改数值），沿用从 skill-wiring 迁出前的顺序
    initZhangyuSkills(deps)
    initGuanyuSpSkills(deps)
    initZhujiSkills(deps)
    initBuzhiSkills(deps)
    initLuxunShanSkills(deps)
    initDianweiMouSkills(deps)
    initLuxunMouSkills(deps)
    initZhaoyunJieSkills(deps)
    initWangchenZuSkills(deps)
    initGuanhaiSkills(deps)
    initWenyangSpSkills(deps)
    initGuojiaMouSkills(deps)
    initZhugeliangSpSkills(deps)
    initBrawlHandSkills(deps)
    initLvbuShenSkills(deps)
    initWutuguSkills(deps)
    initZhongyanZuSkills(deps)
    initRuanyuSkills(deps)
    initXunshuZuSkills(deps)
    initChangxiSkills(deps)
    initYuanshaoSkills(deps)
    initYujinSpSkills(deps)
    initWukuangSkills(deps)
    initZhongyaoSpSkills(deps)
    initLusuSpSkills(deps)
    initSunquanSpSkills(deps)
    initSimayiSpSkills(deps)
    initZhangniSkills(deps)
    initHuatuoJieSkills(deps)
    initGanningJieSkills(deps)
    initWannianJiangweiSkills(deps)
    initNiufuSkills(deps)
    initGeneralsShared(deps)
    initWangbiSkills(deps)
    initFeishiSkills(deps)
    initXumuSkills(deps)
    initXuhuangSpSkills(deps)
    initZhangyiSkills(deps)
    initZhangheXingSkills(deps)
    initClassicExtraSkills(deps)
    initDongzhuoJieSkills(deps)
    initYangfengMouSkills(deps)
    initLiubianSkills(deps)
    initXiahouyuanSpSkills(deps)
    initDongzhaoSkills(deps)
    initGuanluSkills(deps)
    initDengaiSpSkills(deps)
    initLiuyaoSkills(deps)
    initRuanjiSkills(deps)
    initWangYangZuSkills(deps)
    initXunLuZuSkills(deps)
    initZhugeMiscSkills(deps)
    initLvdaiZhugeshanSkills(deps)
    initZaozhiSkills(deps)
    initLiaohuaSkills(deps)
    initLechenZhanghuSkills(deps)
    initTaishiciSpSkills(deps)
    initLaiyingerSkills(deps)
    initZhangfeiSpSkills(deps)
    initYujinJieSkills(deps)
    initCaozhenSpSidiSkills(deps)
    initSunlubanJieSkills(deps)
    initFiveNewGeneralsSkills(deps)
    initWangcanSkills(deps)
    initTangzhouSkills(deps)
}




