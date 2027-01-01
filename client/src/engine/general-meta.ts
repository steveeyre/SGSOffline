/**
 * 武将定位与配合表：供 AI 抓将、布阵与后续决策使用。
 * 定位取“该武将在统率三军里的主要职责”，一名武将可以有多个定位。
 */
import { archetypeOf, type ArchetypeCategory } from './general-archetypes'

export type GeneralRole = 'core' | 'damage' | 'tank' | 'support' | 'control'

/** 武将定位（按主要职责排序，首位即主定位） */
export const GENERAL_ROLES: Record<string, GeneralRole[]> = {
    // 魏
    guojia: ['core', 'support'],
    zhangliao: ['control'],
    zhenji: ['damage', 'tank'],
    wenpin: ['tank', 'control'],
    wenpin_jing: ['tank', 'control'],
    xiahoudun_jing: ['tank', 'damage'],
    xiahoudun_mou: ['tank', 'damage'],
    lidian: ['support', 'damage'],
    lidian_jie: ['support', 'damage'],
    shenpei: ['support', 'tank'],
    buzhi: ['support', 'control'],
    luyusheng: ['support', 'control'],
    wuban_zu: ['damage', 'core'],
    weizi: ['support', 'control'],
    luxun_shan: ['control', 'damage'],
    luxun_mou: ['control', 'core'],
    zhangyu: ['control', 'core'],
    zhaoyun_jie: ['tank', 'damage'],
    wangchen_zu: ['core', 'support'],
    guanhai: ['damage', 'control'],
    guanyu_sp: ['damage', 'core'],
    wenyang_sp: ['damage', 'core'],
    zhuji: ['damage', 'control'],
    guojia_mou: ['support', 'core'],
    zhaoang: ['support', 'control'],
    liuba: ['support', 'control'],
    menghuo_jie: ['damage', 'tank'],
    simayi: ['control', 'core'],
    simayi_jing: ['control', 'core'],
    dengai: ['tank', 'damage'],
    xunyou: ['core', 'control'],
    xunyou_jie: ['core', 'control'],
    wangyi: ['control', 'support'],
    wangji: ['core', 'control'],
    wangji_jie: ['core', 'control'],
    caocao: ['tank', 'core'],
    caocao_jie: ['tank', 'core'],
    // 蜀
    liubei: ['support', 'core'],
    liubei_jie: ['support', 'core'],
    zhugeliang: ['control', 'support'],
    zhaoyun_jing: ['damage', 'tank'],
    huangyueying: ['damage', 'core'],
    madai: ['damage', 'control'],
    madai_xing: ['damage', 'control'],
    zhangjiao_zhi: ['control', 'damage'],
    jiaxu_sp: ['damage', 'control'],
    diaochan_sp: ['support', 'control'],
    lvboshe: ['control', 'support'],
    fuhuanghou_sp: ['control', 'damage'],
    jiangwei: ['control', 'damage'],
    jiangwei_jie: ['control', 'damage'],
    sunshangxiang_sp: ['support', 'control'],
    yanyan: ['tank', 'damage'],
    wangping: ['control'],
    huangquan: ['support', 'control'],
    sunqian_jie: ['support', 'core'],
    // 吴
    ganning_jie: ['control'],
    huanggai: ['damage'],
    zhouyu: ['damage', 'control'],
    zhouyu_jie: ['damage', 'control'],
    xiaoqiao: ['tank', 'control'],
    xiaoqiao_jie: ['tank', 'control'],
    sunjian: ['damage', 'control'],
    sunce: ['tank', 'damage'],
    zhugejin_jie: ['support'],
    zhugeke: ['damage', 'control'],
    zhugeke_jie: ['damage', 'control'],
    lingtong: ['damage', 'control'],
    luxun_jie: ['core'],
    guyong: ['support'],
    yufan: ['support', 'control'],
    yufan_jie: ['support', 'control'],
    zumao: ['tank'],
    wujing: ['damage', 'control'],
    lvmeng_mou: ['tank'],
    // 群
    diaochan: ['control', 'damage'],
    jiaxu: ['control'],
    chengong: ['support', 'control'],
    caifuren: ['support', 'control'],
    fuwan: ['damage', 'control'],
    zhangjiao: ['damage', 'control'],
    zhangjiao_jie: ['damage', 'control'],
    // 乱斗版扩展
    liuchen: ['damage', 'control'],
    huaxiong_jie: ['tank', 'damage'],
    luji: ['support', 'tank'],
    haozhao: ['control', 'tank'],
    xuyou: ['core', 'damage'],
    handang_jie: ['damage', 'control'],
    fazheng_jie: ['control', 'support'],
    masu_jie: ['damage', 'control'],
    zhongyao: ['support', 'control'],
    chengpu: ['damage', 'support'],
    cenhun: ['core', 'damage'],
    guotu_jie: ['control', 'support'],
    xiahoushi: ['support', 'damage'],
    gongsunyuan_jie: ['control', 'damage'],
    quancong: ['support', 'control'],
    // 乱斗版扩展（二）
    caoren_mou: ['tank', 'core'],
    caoren: ['tank', 'control'],
    caomao_sp: ['control', 'damage'],
    liufeng_sp: ['control', 'support'],
    yanfuren: ['support', 'tank'],
    xunyu_zu: ['support', 'core'],
    luxun_sp: ['control', 'support'],
    xusheng: ['control', 'support'],
    xingganning: ['damage', 'control'],
    guanyinping: ['damage', 'control'],
    chenqun: ['support', 'control'],
    xunyu: ['core', 'damage'],
    zhurong_jie: ['damage', 'control'],
    zhangzhaozhanghong_jie: ['support', 'control'],
    dongzhuo: ['tank', 'damage'],
    pangtong_jie: ['core', 'damage'],
    yanliangwenchou_jie: ['damage', 'core'],
    zhoufei_jie: ['support', 'control'],
    bulianshi_jie: ['support'],
    kuailiangkuaiyue: ['control', 'support'],
    gaoshun_jie: ['damage', 'control'],
    zhoufang: ['control', 'support'],
    zhugeliang_jie: ['control', 'core'],
    sunjian_jie: ['core', 'support'],
    sunce_jie: ['core', 'damage'],
    guojia_jie: ['core', 'support'],
    jiaxu_jie: ['control', 'damage'],
    chengong_jie: ['support', 'control'],
    // 乱斗版扩展（三）：界将升级
    sunshangxiang_jie: ['support', 'core'],
    chengpu_jie: ['damage', 'support'],
    caifuren_jie: ['support', 'control'],
    caoxiu_jie: ['damage', 'control'],
    wangyi_jie: ['control', 'tank'],
    taishici_jie: ['damage', 'control'],
    // 乱斗版扩展（四）：新增武将
    guohuai_jie: ['core', 'support'],
    sunxiu_jie: ['control', 'support'],
    zhuhuan: ['damage', 'tank'],
    zhuzhi_jie: ['support', 'tank'],
    zhugezhan: ['control', 'core'],
    zhangxiu: ['damage', 'control'],
    liru: ['damage', 'control'],
    lisu: ['tank', 'support'],
    xujing: ['core', 'support'],
    xujing_sp: ['support', 'core'],
    quyi: ['damage', 'control'],
    // 乱斗版扩展（五）：新增武将
    zhonghui_jie: ['core', 'control'],
    zhangchunhua_jie: ['damage', 'control'],
    zhangsong_jie: ['support', 'control'],
    fuhuanghou_jie: ['control', 'tank'],
    zhuran_jie: ['damage', 'control'],
    caochong_jie: ['tank', 'support'],
    mizhu: ['support', 'core'],
    caorui: ['support', 'tank'],
    // 乱斗版扩展（六）
    xuezong: ['control', 'support'],
    jiangqin: ['control', 'support'],
    zhoucang_jie: ['damage', 'support'],
    // 乱斗版扩展（十）
    qiaozhou: ['support', 'core'],
    liuyan: ['damage', 'core'],
    liubiao: ['support', 'tank'],
    // 族王氏
    wanghun_zu: ['support', 'core'],
    wanglun_zu: ['control', 'damage'],
    wangguang_zu: ['core', 'damage'],
    // 族荀采 / 族荀谌
    xuncai_zu: ['damage', 'core'],
    xunchen_zu: ['control', 'core'],
    wuguotai_jie: ['support', 'control'],
    zhuran_mou: ['tank', 'control'],
    wangai: ['tank', 'damage'],
    qinlang_sp: ['core', 'support'],
    wolong_jie: ['control', 'support'],
    sundeng_jie: ['support', 'core'],
    huanjie: ['support', 'control'],
    huanjie_shi: ['support', 'control'],
    chendeng: ['support', 'control'],
    zhangliao_shen: ['control', 'damage'],
    zhurong_sp: ['damage', 'control'],
    liujinliupei: ['support', 'core'],
    luotong: ['tank', 'support'],
    luotong_mou: ['support', 'control'],
    chenlin_mou: ['support', 'damage'],
    dianwei_mou: ['damage', 'tank'],
    chenzhi: ['damage', 'support'],
    zhongyu: ['core', 'control'],
    lusu_mou: ['support', 'control'],
    caoying: ['damage', 'core'],
    zhanghe_xing: ['damage', 'core'],
    zhangliao_xing: ['damage', 'control'],
    yanghuiyu: ['support', 'tank'],
    wangyuanji: ['control', 'support'],
    sunquan_zhi: ['core', 'damage'],
    huatuo_sp: ['damage', 'support'],
    zhugeliang_sp: ['support', 'control'],
    zhouyu_mou: ['damage', 'control'],
    zuoci_jie: ['support', 'damage'],
    ganning_sp: ['control', 'damage'],
    dingfeng_xing: ['control', 'damage'],
    zhugejin_xing: ['support', 'control'],
    zhaoyun_shi: ['damage', 'core'],
    ruanyu: ['support', 'control'],
    wutugu: ['damage', 'core'],
    xunshi_zu: ['support', 'core'],
    menghuo: ['damage', 'core'],
    zhongyan_zu: ['control', 'core'],
    xunshu_zu: ['support', 'core'],
    changxi: ['support', 'control'],
    chenwu: ['damage'],
    lusu_sp: ['support', 'control'],
    simayi_sp: ['control', 'damage'],
    zhangzhi: ['support', 'damage'],
    lvmeng_sp: ['core', 'support'],
    zhangni: ['damage'],
    malun: ['support'],
    huangfusong: ['damage', 'control'],
    dongbai: ['control', 'support'],
    gaoding: ['control', 'damage'],
    sunziliufang: ['support', 'core'],
    liuzan: ['damage', 'support'],
    // 杨仪：狷狭结束阶段连发单目标锦囊（输出向），定措造成/受伤后摸两张补牌
    yangyi: ['core', 'damage'],
    // 闪黄忠：摧锋/登难两发限定技（免费伤害牌 + 免费锦囊），献馘按伤害量回收
    huangzhong_shan: ['damage', 'core'],
    // 闪刘备：积善替人挡伤 + 回血（纯辅助），振鞘无武器时【杀】结算两次
    liubei_shan: ['support', 'tank'],
    // 闪司马懿：蜕骨翻面换牌量+额外回合（长期牌差），鹰视翻面时攒蓄谋，背誓加重失装备者的伤
    simayi_shan: ['control', 'support'],
    // 闪张角：相濡防致命伤（救队友/自救），悟道后拿惊雷，从辅助转成直伤
    zhangjiao_shan: ['support', 'damage'],
    // 闪陆抗：筑围移装备并对空攻击范围的角色造成 2 点失去体力，匡谏把装备当基本牌打
    lukang_shan: ['damage', 'control'],
    // 闪邓艾：辟奇两次视为顺手牵羊再补【杀】，骤临按回合初的位置加伤
    dengai_shan: ['damage', 'control'],
    // 闪王濬：乘流准备阶段循环伤害/火杀，舰楼靠装备牌滚牌差
    wangjun_shan: ['damage', 'tank'],
    // 闪诸葛诞：坐瞻撑攻击范围，摧冰阶段结束调整手牌，阑干用范围换收益
    zhugedan_shan: ['control', 'tank'],
    // 闪甄姬：济乡替他人响应基本牌，称贤把手牌当锦囊
    zhenji_shan: ['support', 'control'],
    // 闪郭照：偏宠按阶段弃牌量摸牌，尊位三项各一次
    guozhao_shan: ['support', 'tank'],
    // SP曹冲：称象受伤后补牌，仁心替他人挡伤害，是典型的辅助+装甲
    caochong_shu: ['support', 'tank'],
    // SP关平：义继把红牌当【杀】打，龙吟替别人的【杀】减次数，输出兼辅助
    guanping_sp: ['damage', 'support'],
    // 杨奉：血途每阶段回复/摸牌，威命使命改写为更强辅助形态
    yangfeng: ['support', 'control'],
    // SP程昱：设伏封牌、贲育根据手牌差补牌 / 封技能 / 反伤
    chengyu_sp: ['control', 'support'],
    // 谋张飞：咆哮无限杀，协击准备阶段多目标杀
    zhangfei_mou: ['damage', 'core'],
    // 谋赵云：龙胆转化补牌，积著准备阶段伤害 / 积著牌名加成
    zhaoyun_mou: ['damage', 'support'],
    // 杨婉：诱言丢失牌补花色，追还延迟伤害 / 弃牌
    yangwan: ['support', 'control'],
    // 谋杨婉：暝眩出牌阶段给牌换收益，陷仇受伤后借刀杀人
    yangwan_mou: ['control', 'damage'],
    // 士燮：避乱拉距离并补牌，礼下增减目标并限制目标下一次用牌
    shixie: ['control', 'support'],
    // SP郭嘉：先谋根据本回合失去牌数摸牌/看手牌弃牌，论世在手牌黑红数相等时可当不可响应无懈
    guojia_sp: ['control', 'support'],
    // 界曹节：守玺受伤牌目标反击并摸至手牌上限，惠民补牌并提升手牌上限
    caojie_jie: ['tank', 'support'],
    // 陈泰：救陷重铸半数手牌视为决斗并回复，沉勇按用牌类别摸牌
    // （SP孙鲁育主分类「控制」与陈泰主分类「直伤」的默认定位一致，不重复登记）
    // 董予安：和煦提升手牌上限，泽光重铸分牌，承恩拼点用牌或承受杀
    dongyuan: ['control', 'support'],
    // 谋马谡：呈策看顶牌令目标选牌、授予心战或视为杀，心战猜响应后看牌夺牌或触发决斗
    masu_mou: ['control', 'support'],
    // 谋黄月英：理贤将牌当锦囊使用，并才重铸并让第一张基本牌再结算一次
    huangyueying_mou: ['core', 'support'],
    // 张特：诳城受伤时以手牌与伤害来源博弈，量资补牌，缮垣按手牌最多类别切换进攻方式
    zhangte: ['tank', 'control'],
    // 谋庞统：寅谋回合结束分配阳/阴标记牌，宏策首轮全局增益并转为出牌阶段限一次
    pangtong_mou: ['control', 'support'],
    // 王越：试锋将伤害牌转为反击决斗或改目标，剑道伤害锦囊化决斗并叠杀伤、随机补伤害牌
    wangyue: ['damage', 'control'],
    // 王粲：散文同名牌换摸牌，七哀濒死收牌，登楼空手牌结束阶段观顶用牌
    wangcan: ['support', 'core'],
    // 蹋顿：乱战叠标记提升杀与黑色普通锦囊目标数，目标不足时折半移除标记
    tadun: ['damage', 'control'],
    // 杨修：啖酪多目标时摸牌并令牌无效，鸡肋受伤后封锁伤害来源一类手牌
    yangxiu: ['control', 'support'],
    // 严白虎：雉盗首次造伤夺各区域牌，寄篱成为邻近角色的红牌额外目标
    yanbaihu: ['damage', 'control'],
    // 傅肜：益烈全手牌当多目标无距离杀并减上限摸牌，断拒全手牌当闪并摸牌后可反制
    furong: ['damage', 'tank'],
    // 诸葛诞：功獒其他角色首次濒死加存活上限，举义觉醒后崩坏减上限并由威重摸牌
    zhugedan: ['tank', 'control'],
    // 谋黄盖：烈计令手牌伤害牌增伤，趋舟翻牌直到杀或翻满存活角色数
    huanggai_mou: ['damage', 'core'],
    // 刘宏：鬻爵废装备栏换牌并授予执笏，图兴废栏叠上限、全废后增伤
    liuhong: ['support', 'control'],
    // 张宝：授符贴箓封锁同类牌，咒缚受伤观看并弃置来源一种花色手牌
    zhangbao: ['control', 'support'],
    // 夏侯霸：毁驾弃装备化杀，托心收牌并在造伤时令其摸牌
    xiahouba: ['damage', 'core'],
    // 祖逖：积谷未出杀跳弃牌并累加出杀次数，铸兵洗回弃牌堆杀的牌并摸到非杀
    zuti: ['core', 'damage'],
    // 卢植：克坚共同目标弃牌获得杀，溃蟒对造伤死亡角色摸牌
    luzhi_lu: ['control', 'damage'],
    // 夏侯徽：宜室点数13换两倍牌，识度受伤判定弃牌回血，追德死亡令他人摸四张不同基本牌
    xiahouhui: ['support', 'core'],
    // SP郭淮：精策结束阶段按用牌数与花色数追加摸牌/出牌阶段
    guohuai_sp: ['core', 'damage'],
    // 韩馥：节应令他人下回合强化用牌并造伤禁牌，危迫被指定摸至上限并在手牌减少时交牌
    hanfu: ['control', 'support'],
    // 严峻：潮汐准备阶段转换摸弃，观潮令角色获得或转换潮汐
    yanjun: ['core', 'control'],
    // 陆逊：连营调整手牌至1视为使用火攻或无懈可击
    luxun: ['damage', 'core'],
    // 闪周瑜：劫火强化下次伤害，香饵延时回复并禁高点数牌，灭虢获牌并执行额外回合
    zhouyu_shan: ['damage', 'control'],
    // 星董允：弼士交牌令目标额外出牌阶段，正听观看手牌并二选一再造
    dongyun_xing: ['support', 'core'],
    // 星黄忠：势敌距离与响应压制，义释减伤获装备，骑射装备当酒并加上限与范围
    huangzhong_xing: ['damage', 'core'],
    // 谋张让：赂存视为使用锦囊并置赂，蜕生重置牌名并二选一回复
    zhangrang_mou: ['damage', 'control'],
    // 段煨：狼灭按其他角色同类型用牌摸牌并按回合伤害弃牌造伤
    duanwei: ['control', 'support'],
    // SP张春华：绝情失去体力翻倍伤害并转为失去体力，伤逝低手牌补牌
    zhangchunhua_sp: ['damage', 'core'],
    // SP曹真：司敌开局放置非基本牌封色，阶段结束回头杀或摸牌
    caozhen_sp: ['control', 'support'],
    // 刘伶：酾醉弃牌换酒并封锁目标，啸野回收本回合酒后的牌
    liuling: ['control', 'tank'],
    // 袁涣：取书弃牌堆回收非基本牌，厉名手牌上限换基本牌
    yuanhuan: ['support', 'core'],
    // 傅佥：破降交牌摸牌，绝勇吞牌并于结束阶段返还
    fuqian: ['tank', 'control'],
    // 杨芷：怀霜摸桃失血，婉嫕展示手牌供队友代用
    yangzhi: ['support', 'tank'],
    // 万年公主：枕戈加攻击范围并令其视为出杀，兴汉第一张杀造成伤害后摸牌
    wanniangongzhu: ['support', 'control'],
    // 神姜维：天任攒标记叠体力上限，九伐亮牌获得重复点数牌，平襄减上限多刀并改手牌上限
    jiangwei_shen: ['damage', 'core'],
    // 牛辅：宵袭减上限换牌或多刀，熊扰限定封印其他角色技能并回上限摸牌
    niufu: ['core', 'control'],
    sunluban_sp: ['control', 'support'],
    // 司马徽：荐才赠予火计/连环，隐士防止属性与锦囊伤害并分配牌堆顶牌
    sima_hui: ['support', 'tank'],
    // 唐周：泄机回合结束按顺序明置双方手牌、弃所有闪、处理明置杀并可能追加额外回合
    tang_zhou: ['control', 'core'],
    // 庞淯：伏剑最后一张手牌当无中生有，感义令所有角色摸牌改为1并令上下家各摸1
    pang_yu: ['support', 'core'],
    // 夏侯尚：问锋猜手牌，有杀追加猜否目标、无杀弃牌并摸猜错数
    xiahou_shang: ['damage', 'control'],
}

/**
 * 流派 → 定位的默认映射：`GENERAL_ROLES` 没登记时按这条取，不再一律 `['core']`。
 *
 * 原来的兜底把「没登记定位」和「真的是核心」混成同一件事：`ai-strategy` 给 core 额外 +8，
 * `ai-respond-helpers` 把 core 当 `canDamage`，于是一个辅助型武将会被当成核心去抢、去出杀。
 * 一张武将只能有一个主分类，所以按主分类取一个主定位足够；确需第二定位的写进 `GENERAL_ROLES`。
 */
const ROLE_BY_ARCHETYPE: Record<ArchetypeCategory, GeneralRole[]> = {
    辅助: ['support'],
    回复: ['support'],
    防御: ['tank'],
    菜刀: ['damage'],
    直伤: ['damage'],
    控制: ['control'],
    牌差: ['core'],
    特殊: ['core'],
}

/**
 * 流派派生的定位；没有流派数据（或无此武将）时返回 undefined。
 * 只给「定位表是否写了冗余条目」这类检查用，业务代码请用 rolesOf。
 */
export function derivedRolesOf(generalId: string): GeneralRole[] | undefined {
    const arch = archetypeOf(generalId)
    return arch ? ROLE_BY_ARCHETYPE[arch.category] : undefined
}

export function rolesOf(generalId: string): GeneralRole[] {
    const explicit = GENERAL_ROLES[generalId]
    if (explicit) return explicit
    return derivedRolesOf(generalId) ?? ['core']
}

export function hasRole(generalId: string, role: GeneralRole): boolean {
    return rolesOf(generalId).includes(role)
}

/** 有定位数据吗：显式条目或流派派生，至少有一条。缺数据时 `rolesOf` 只能落到 `['core']`。 */
export function hasRoleSource(generalId: string): boolean {
    return !!GENERAL_ROLES[generalId] || derivedRolesOf(generalId) !== undefined
}

/**
 * 配合权重：抓到搭档后价值提升的量。
 * 只记录引擎里真实成立的联动（给牌、卖血、改判、弃牌触发等），不做想象。
 */
const SYNERGY: Array<[string, string, number]> = [
    // 郭嘉【遗计】给牌：惠及需要牌的武将
    ['guojia', 'huangyueying', 8], ['guojia', 'huatuo', 7], ['guojia', 'sunshangxiang', 6],
    ['guojia', 'huanggai', 6], ['guojia', 'caocao', 5], ['guojia', 'simayi', 6],
    ['guojia', 'xiaoqiao', 5], ['guojia', 'zhangfei', 5], ['guojia', 'luxun_jie', 6],
    // 刘备【仁德】给牌
    ['liubei', 'zhangfei', 7], ['liubei', 'guanyu', 6], ['liubei', 'huatuo', 6],
    ['liubei', 'huanggai', 5], ['liubei', 'huangyueying', 6], ['liubei', 'luxun_jie', 5],
    ['liubei', 'sunquan', 5],
    // 华佗【急救/青囊】保住卖血与低血武将
    ['huatuo', 'huanggai', 7], ['huatuo', 'huangyueying', 5], ['huatuo', 'sunshangxiang', 5],
    ['huatuo', 'xiahoudun', 5], ['huatuo', 'yanyan', 4],
    // 判定系：观星控顶 + 改判
    ['zhugeliang', 'zhangjiao', 6], ['zhugeliang', 'simayi', 5], ['zhugeliang', 'zhugejin_jie', 5],
    ['zhangjiao', 'simayi', 4], ['zhangjiao', 'zhenji', 4], ['simayi', 'zhenji', 5],
    // 弃牌/失去牌触发：奇制、旋风、连营、枭姬、屯田
    ['wangji', 'lingtong', 6], ['wangji', 'luxun_jie', 6], ['wangji', 'sunshangxiang', 5],
    ['dengai', 'wangyi', 5], ['dengai', 'sunshangxiang', 4],
    // 令队友出杀：忠勇、明策
    ['zhoucang', 'guanyu', 5], ['zhoucang', 'zhangfei', 5], ['zhoucang', 'machao_jie', 4], ['zhoucang', 'machao_mou', 4],
    ['chengong', 'lvbu', 6], ['chengong', 'lvbu_jing', 6], ['chengong', 'machao', 5],
    // 拆牌/控牌组合
    ['zhangliao', 'xuhuang', 4], ['ganning_jie', 'daqiao', 4], ['wangping', 'xuhuang', 4],
    ['fuwan', 'zhangliao', 4],
    // 回复/续航
    ['sunshangxiang', 'huanggai', 6], ['sunshangxiang', 'xiahoudun', 5],
    ['sunqian', 'liubei', 5], ['guyong', 'sunquan', 5], ['huangquan', 'sunquan', 4],
    // 改判 + 判定牌收益：鬼道/鬼才让洛神连续拿黑；华佗自疗触发良助
    ['zhangjiao_jie', 'zhenji_jie', 6], ['simayi_jing', 'zhenji_jie', 6],
    ['huatuo_jie', 'sunshangxiang_sp', 6],
    // 组队：刘备给牌 → 黄月英集智 / 张飞连杀（原有条目保留）
    // 组队：小乔天香把伤害转给曹操，曹操奸雄收回 AOE 牌再次使用；天香的♥牌靠郭嘉/荀彧补
    ['caocao', 'xiaoqiao', 6], ['caocao_jie', 'xiaoqiao', 6],
    ['xunyu', 'xiaoqiao', 5],
    // 组队：诸葛瑾缓释替甄姬改洛神判定
    ['zhugejin_jie', 'zhenji', 5], ['zhugejin', 'zhenji_jie', 5],
    // 组队：孙权/张飞吃补牌将
    ['guojia', 'sunquan', 5], ['xunyu', 'sunquan', 5], ['lusu_jie', 'sunquan', 5],
    ['xunyu', 'zhangfei', 5], ['lusu_jie', 'zhangfei', 5],
    // 组队：乱武逼出的杀 → 伏完/祝融/魏延的出杀收益
    ['jiaxu', 'fuwan', 5], ['jiaxu', 'zhurong_jie', 5], ['jiaxu', 'weiyan', 5],
    ['jiaxu_jie', 'fuwan_jie', 5], ['jiaxu_jie', 'zhurong_jie', 5], ['jiaxu_jie', 'weiyan', 5],
    // 组队：国色判定 → 改判武将
    ['daqiao', 'simayi', 4], ['daqiao', 'zhangjiao', 4], ['daqiao', 'zhugejin_jie', 4],
    ['daqiao_jie', 'simayi_jing', 5], ['daqiao_jie', 'zhangjiao_jie', 5], ['daqiao_jie', 'zhugejin', 5],
    // 组队：离间决斗 → 决斗收益将
    ['diaochan', 'lvbu', 5], ['diaochan', 'sunce', 4], ['diaochan', 'liuchen', 4],
    ['diaochan_jie', 'lvbu_jie', 5], ['diaochan_jie', 'yanliangwenchou_jie', 4],
    // 组队：甘宁拆队友界陆逊触发谦逊；钟繇佐定补牌，形成三人循环
    ['ganning', 'luxun_jie', 5], ['ganning', 'zhongyao', 5],
    ['ganning_jie', 'luxun_jie', 5], ['ganning_jie', 'zhongyao', 5],
    ['luxun_jie', 'zhongyao', 5],
    // 组队：偷牌/拆牌互相配合，更快打空对方手牌再进攻
    ['zhangliao', 'ganning', 4], ['zhangliao', 'zhanghe_jie', 4], ['ganning', 'zhanghe_jie', 4],
    ['zhangliao_jie', 'ganning_jie', 4], ['zhangliao_jie', 'zhanghe_jie', 4], ['ganning_jie', 'zhanghe_jie', 4],
    ['zhangliao_mou', 'ganning_jie', 4], ['zhangliao_mou', 'zhanghe_jie', 4],
    ['ganning', 'wangping', 4], ['zhangliao', 'gongsunyuan_jie', 4], ['ganning_jie', 'haozhao', 4],
    // 组队：曹操奸雄回收伤害牌/AOE → 祝融巨象再拿、荀攸奇策转化
    ['caocao', 'zhurong_jie', 4], ['caocao_jie', 'zhurong_jie', 4],
    ['caocao', 'xunyou', 5], ['caocao_jie', 'xunyou', 5],
    // 组队：华佗保卖血将（界形态单独记一条，界/基不归一）；郭嘉与华佗沿用上面的 7 分
    ['huatuo', 'xunyu', 5],
    ['huatuo_jie', 'huanggai_jie', 7], ['huatuo_jie', 'xiahoudun_jing', 5],
    ['huatuo_jie', 'xiahoudun_mou', 5],
    ['huatuo_jie', 'guojia_jie', 5], ['huatuo_jie', 'xunyu', 5],
    // 组队：移动/调度装备 → 枭姬
    ['zhanghe_jie', 'sunshangxiang_jie', 6], ['lvfan', 'sunshangxiang_jie', 6],
    ['zhanghe_jie', 'sunshangxiang', 5],
    // 组队：李典忘隙与卖血将互相补牌
    ['lidian_jie', 'guojia_jie', 5], ['lidian_jie', 'xunyu', 5],
    ['lidian_jie', 'huanggai_jie', 5], ['lidian_jie', 'xiahoudun_jing', 4],
    // 组队：界黄盖诈降连杀 + 界周瑜英姿供牌/反间逼位
    ['huanggai_jie', 'zhouyu_jie', 5],
    // 组队：裸衣令【杀】/【决斗】伤害+1 → 供杀供牌、明策/明鉴/密诏逼出杀、离间逼决斗
    ['xuchu_jie', 'liubei', 5], ['xuchu_jie', 'caorui', 6], ['xuchu_jie', 'liuxie', 5],
    ['xuchu_jie', 'lusu_jie', 4], ['xuchu_jie', 'guojia', 4], ['xuchu_jie', 'xunyu', 4],
    ['xuchu_jie', 'chengong', 6], ['xuchu_jie', 'diaochan', 6], ['xuchu_jie', 'diaochan_jie', 6],
    // 组队：直谏/直言把装备送进孙尚香装备区，替换原装备即失去装备触发枭姬
    ['zhangzhaozhanghong_jie', 'sunshangxiang_jie', 6], ['zhangzhaozhanghong_jie', 'sunshangxiang', 5],
    ['yufan', 'sunshangxiang_jie', 5], ['yufan_jie', 'sunshangxiang_jie', 5],
    ['yufan', 'sunshangxiang', 4],
    // 组队：华佗保住其余卖血将，卖血将才敢持续卖（界形态单独记）
    ['huatuo', 'caocao', 5], ['huatuo', 'simayi', 4], ['huatuo', 'wangyi', 5],
    ['huatuo', 'fazheng_jie', 4],
    ['huatuo', 'caorui', 4], ['huatuo', 'xunyou', 4], ['huatuo', 'zhangchunhua_jie', 5],
    ['huatuo', 'huaxiong_jie', 5],
    ['huatuo_jie', 'caocao_jie', 5], ['huatuo_jie', 'simayi_jing', 4],
    ['huatuo_jie', 'wangyi_jie', 5], ['huatuo_jie', 'fazheng_jie', 4],
    ['huatuo_jie', 'caorui', 4], ['huatuo_jie', 'xunyou', 4], ['huatuo_jie', 'zhangchunhua_jie', 5],
    ['huatuo_jie', 'huaxiong_jie', 5],
    // 组队：李典忘隙给卖血将补牌
    ['lidian_jie', 'caocao_jie', 4], ['lidian_jie', 'xiahoudun', 4], ['lidian_jie', 'simayi', 4],
    ['lidian_jie', 'wangyi', 4], ['lidian_jie', 'fazheng_jie', 4],
    ['lidian_jie', 'caorui', 4],
    // 组队：王基奇制弃牌 → 邓艾回合外失去牌触发屯田
    ['wangji', 'dengai', 6],
    // 组队：界鲁肃好施/缔盟吃补牌与给牌（刘备、曹叡、刘协、张松）
    ['lusu_jie', 'guojia', 5], ['lusu_jie', 'xunyu', 5], ['lusu_jie', 'liubei', 5],
    ['lusu_jie', 'caorui', 4], ['lusu_jie', 'liuxie', 4], ['lusu_jie', 'zhangsong_jie', 4],
    // 组队：界法正恩怨/眩惑吃补牌
    ['fazheng_jie', 'guojia', 5], ['fazheng_jie', 'xunyu', 5], ['fazheng_jie', 'liubei', 5],
    ['fazheng_jie', 'lusu_jie', 4],
    // 组队：明鉴/密诏/放权 → 出杀收益（伏完谋溃、祝融烈刃、魏延狂骨）
    ['caorui', 'fuwan', 5], ['caorui', 'zhurong_jie', 5], ['caorui', 'weiyan', 5],
    ['liuxie', 'fuwan', 5], ['liuxie', 'zhurong_jie', 5], ['liuxie', 'weiyan', 5],
    ['liushan_jie', 'fuwan', 4], ['liushan_jie', 'zhurong_jie', 5], ['liushan_jie', 'weiyan', 5],
    // 组队：放权给回合内强将多打一整回合
    ['liushan_jie', 'sunquan', 5], ['liushan_jie', 'huangyueying', 5], ['liushan_jie', 'zhangfei', 5],
    ['liushan_jie', 'huanggai_jie', 5], ['liushan_jie', 'diaochan', 4],
    // 组队：观微令出牌阶段高收益武将再执行一个出牌阶段
    ['panjun', 'sunquan', 5], ['panjun', 'huangyueying', 5], ['panjun', 'zhugeke', 5],
    ['panjun', 'huanggai_jie', 5], ['panjun', 'lusu_jie', 4],
    // 组队：华佗/李典 + 更多卖血将（戏志才筹策、周不疑四论、钟会权计）
    ['huatuo', 'xizhicai', 5], ['huatuo', 'zhoubuyi', 5], ['huatuo', 'zhonghui_jie', 5],
    ['huatuo_jie', 'xizhicai', 5], ['huatuo_jie', 'zhoubuyi', 5], ['huatuo_jie', 'zhonghui_jie', 5],
    ['lidian_jie', 'xizhicai', 4], ['lidian_jie', 'zhoubuyi', 4], ['lidian_jie', 'zhonghui_jie', 4],
    // 组队：周妃良姻吃“置于武将牌上”的牌（屯田/权计/谦逊）
    ['zhoufei_jie', 'dengai', 5], ['zhoufei_jie', 'zhonghui_jie', 5], ['zhoufei_jie', 'luxun_jie', 5],
    ['zhoufei_jie', 'zumao', 5], ['zhoufei_jie', 'litong', 5], ['zhoufei_jie', 'chengpu', 5],
    ['zhoufei_jie', 'lisu', 5], ['zhoufei_jie', 'guanqiujian', 5], ['zhoufei_jie', 'chenlin', 5],
    ['zhoufei_jie', 'lifeng', 5], ['zhoufei_jie', 'zhanghe_sp', 5],
    ['zhoufei_jie', 'lukai', 5], ['zhoufei_jie', 'baoxin', 5], ['zhoufei_jie', 'liufeng_jie', 5],
    ['zhoufei_jie', 'zhanghe_shan', 5], ['zhoufei_jie', 'zhoutai', 5],
    // 组队：关平龙吟吃多摸牌武将（英姿/好施/巨贾）
    ['guanping_jie', 'zhouyu_jie', 5], ['guanping_jie', 'lusu_jie', 5], ['guanping_jie', 'mizhu', 5],
    ['guanping_jie', 'sunquan', 4],
    // 组队：孙休宴诛/兴学与孙尚香装备区、摸牌互动
    ['sunxiu_jie', 'sunshangxiang', 5], ['sunxiu_jie', 'sunshangxiang_jie', 5],
    // 组队：界朱然胆守吃补牌
    ['zhuran_jie', 'guojia', 5], ['zhuran_jie', 'xunyu', 5], ['zhuran_jie', 'liubei', 5],
    ['zhuran_jie', 'lusu_jie', 4], ['zhuran_jie', 'zhangsong_jie', 4],
    // 组队：满宠峻刑给队友翻面 → 翻面收益（酒诗/设变/带砺）
    ['manchong_jie', 'caozhi_jie', 5], ['manchong_jie', 'xiahouyuan_jie', 5], ['manchong_jie', 'luoxian', 5],
    // 组队：荀攸/族荀攸/SP孟获的南蛮与转化吃曹操奸雄、祝融巨象
    ['caocao', 'xunyou_zu', 5], ['caocao', 'menghuo_sp', 5],
    ['caocao_jie', 'xunyou_zu', 5], ['caocao_jie', 'menghuo_sp', 5],
    ['zhurong_jie', 'xunyou', 5], ['zhurong_jie', 'xunyou_zu', 5], ['zhurong_jie', 'menghuo_sp', 5],
    // 组队：界/谋吕蒙克己吃补牌
    ['lvmeng_jie', 'guojia', 5], ['lvmeng_jie', 'xunyu', 5], ['lvmeng_jie', 'liubei', 5],
    ['lvmeng_jie', 'lusu_jie', 5],
    ['lvmeng_mou', 'guojia', 5], ['lvmeng_mou', 'xunyu', 5], ['lvmeng_mou', 'liubei', 5],
    ['lvmeng_mou', 'lusu_jie', 5],
    // 组队：界凌统旋风吃杜预三陈 / 法正
    ['lingtong_jie', 'duyu', 5], ['lingtong_jie', 'fazheng_jie', 5],
    // 组队：SP蔡文姬/裴秀/张绣/麹义吃补牌
    ['caiwenji_sp', 'guojia', 5], ['caiwenji_sp', 'xunyu', 5],
    ['caiwenji_sp', 'liubei', 5], ['caiwenji_sp', 'lusu_jie', 4],
    ['peixiu', 'guojia', 5], ['peixiu', 'xunyu', 5],
    ['peixiu', 'liubei', 5], ['peixiu', 'lusu_jie', 4],
    ['zhangxiu', 'guojia', 5], ['zhangxiu', 'xunyu', 5],
    ['zhangxiu', 'liubei', 5], ['zhangxiu', 'lusu_jie', 4],
    ['quyi', 'guojia', 5], ['quyi', 'xunyu', 5],
    ['quyi', 'liubei', 5], ['quyi', 'lusu_jie', 4],
]

// 两层表而不是拼字符串：`synergyWeight` 在嘲讽向量的每个世界里被调用（武将不足 6 人时是
// 人数平方量级），拼 `${a}|${b}` 会让每次查询多一次字符串分配。剖面里它是 2.2% 自耗时。
const SYNERGY_MAP = new Map<string, Map<string, number>>()
for (const [a, b, w] of SYNERGY) {
    if (!SYNERGY_MAP.has(a)) SYNERGY_MAP.set(a, new Map())
    if (!SYNERGY_MAP.has(b)) SYNERGY_MAP.set(b, new Map())
    SYNERGY_MAP.get(a)!.set(b, w)
    SYNERGY_MAP.get(b)!.set(a, w)
}

/** 界刘备与刘备共用同一套技能与配合；查询配合时归一到刘备。 */
function synergyId(generalId: string): string {
    return generalId === 'liubei_jie' ? 'liubei' : generalId
}

/** 两名武将之间的配合权重（无配合返回 0） */
export function synergyWeight(a: string, b: string): number {
    return SYNERGY_MAP.get(synergyId(a))?.get(synergyId(b)) ?? 0
}

/**
 * 技能级配合：同一名角色同时拥有这两个技能时成立的闭环。
 *
 * 与上面的武将级 SYNERGY 并列。同一名角色同时拥有这两个技能时成立：
 * 奇技模式（武将 + 一个奇技）、双将（两个武将的技能集中在一个角色身上）、
 * 以及首领/敌人携带多个技能的设计。所以键用技能 id 而不是武将 id。
 * 只收录在引擎实现里真正成立的组合；
 * 权重按“每次触发多赚多少牌/伤害”估：6 是顺带收益，8–10 是常规过牌，12 以上是每回合稳定净赚。
 *
 * 界/竞形态按 skillBaseId 同口径归一（`_jie_` / `_jing_` 去掉），
 * 因此同一条记录对基础版、界版与奇技授予的技能都生效。
 */
const SKILL_SYNERGY: Array<[string, string, number]> = [
    // 弃牌/失血 → 伤逝补牌：黩武、制衡、离间、慎行、流离、天香、峻攻
    ['zhugeke_duwu', 'zhangchunhua_shangshi', 12],
    ['zhugeke_duwu', 'zhangchunhua_jueqing', 8],
    ['zhugeke_jie_duwu', 'zhangchunhua_shangshi', 12],
    ['zhugeke_jie_duwu', 'zhangchunhua_jueqing', 8],
    ['sunquan_zhiheng', 'zhangchunhua_shangshi', 8],
    ['diaochan_lijian', 'zhangchunhua_shangshi', 8],
    ['guyong_shenxing', 'zhangchunhua_shangshi', 8],
    ['daqiao_liuli', 'zhangchunhua_shangshi', 6],
    ['xiaoqiao_tianxiang', 'zhangchunhua_shangshi', 6],
    ['gaolan_jungong', 'zhangchunhua_shangshi', 8],
    // 失去体力 → 诈降摸三
    ['weiyan_qimou', 'huanggai_zhaxiang', 12],
    ['wangyi_zhenlie', 'huanggai_zhaxiang', 8],
    ['huanggai_kurou', 'zhangchunhua_shangshi', 10],
    // 自伤 → 卖血收益（遗计/节命不要求伤害来源，无来源自伤也能触发）
    ['dianwei_qiangxi', 'guojia_yiji', 12],
    ['dianwei_qiangxi', 'xunyu_jieming', 12],
    ['dianwei_qiangxi', 'zhangchunhua_shangshi', 10],
    ['dianwei_qiangxi', 'caochong_chengxiang', 10],
    ['dianwei_qiangxi', 'xizhicai_chouce', 8],
    ['dianwei_qiangxi', 'zhaoyun_shan_zhendan', 8],
    ['jiaxu_weimu', 'dianwei_qiangxi', 14],
    // 失去装备 → 枭姬摸牌 / 旋风拆牌
    ['sunshangxiang_xiaoji', 'caifuren_xianzhou', 14],
    ['lingtong_xuanfeng', 'caifuren_xianzhou', 10],
    ['zhanghe_qiaobian', 'sunshangxiang_xiaoji', 8],
    ['caoren_mou_jiewei', 'sunshangxiang_xiaoji', 8],
    ['xiahouyuan_shensu', 'sunshangxiang_xiaoji', 8],
    // 弃置他人牌 → 落英回收
    ['lingtong_xuanfeng', 'caozhi_jie_luoying', 12],
    ['liru_fencheng', 'caozhi_jie_luoying', 12],
    ['zhenghun_qiangzhi', 'caozhi_jie_luoying', 8],
    // 焚城 + 完杀：同角色时重伤害无法被救
    ['liru_fencheng', 'jiaxu_wansha', 10],
    // 拼点：天辩用牌堆顶白嫖点数，再吃拼点收益
    ['qinmi_tianbian', 'taishici_tianyi', 12],
    ['qinmi_tianbian', 'gaoshun_xianzhen', 12],
    ['qinmi_tianbian', 'jianyong_qiaoshuo', 10],
    ['qinmi_tianbian', 'lukang_zu_gucheng', 8],
    // 出杀：咆哮 + 加伤/转化
    ['zhangfei_paoxiao', 'xuchu_jie_luoyi', 14],
    ['zhangfei_paoxiao', 'guanyu_wusheng', 10],
    // 判定牌回收：雷击判定后被天妒拿走
    ['zhangjiao_leiji', 'guojia_tiandu', 8],
    ['zhangjiao_leiji', 'zhaoyun_longdan', 10],
    ['zhangjiao_leiji', 'zhenji_qingguo', 10],
    // 获得牌 → 自书再摸一张
    ['maliang_zishu', 'guojia_yiji', 8],
    ['maliang_zishu', 'xunyu_jieming', 10],
    ['maliang_zishu', 'zhangchunhua_shangshi', 10],
    // 清空手牌 → 连营 / 空城
    ['liubei_rende', 'luxun_lianying', 8],
    ['liubei_rende', 'zhugeliang_kongcheng', 8],
    ['caorui_mingjian', 'luxun_lianying', 8],
    ['caorui_mingjian', 'zhugeliang_kongcheng', 8],
    ['xunyou_qice', 'zhugeliang_kongcheng', 6],
    ['xunyou_qice', 'luxun_lianying', 6],
    // 技能流跳过弃牌阶段
    ['lvmeng_keji', 'zhugeke_duwu', 10],
    ['lvmeng_keji', 'zhugeke_jie_duwu', 10],
    ['lvmeng_keji', 'wolong_huoji', 8],
    ['lvmeng_keji', 'guanyinping_xuehen', 8],
    // 属性传导（同角色）
    ['pangtong_jie_lianhuan', 'guanyinping_xuehen', 10],
    ['pangtong_jie_lianhuan', 'cenhun_lianhuo', 8],
    // 回复 → 良助摸牌
    ['huatuo_qingnang', 'sp_sunshangxiang_liangzhu', 10],
    // 手牌最多 → 骄恣加伤
    ['quyi_jiaozi', 'mizhu_jujia', 8],
    // 判定牌 → 筑围：铁骑等判定为【杀】/伤害锦囊时收回并加成
    ['machao_tieqi', 'lukang_zhuwei', 8],
    // 回合内弃【杀】→ 屯田（制衡、苦肉等主动弃牌路径）
    ['sunquan_zhiheng', 'dengai_tuntian', 8],
    ['huanggai_kurou', 'dengai_tuntian', 6],
    // 改判 → 洛神连续判定
    ['zhenji_luoshen', 'zhangjiao_guidao', 10],
    ['zhenji_luoshen', 'simayi_guicai', 8],
    // 失去体力 → 诈降（黄盖苦肉是最直接的发动机）
    ['huanggai_kurou', 'huanggai_zhaxiang', 12],
    // 挑衅逼对方出杀 → 自己出闪触发雷击
    ['jiangwei_tiaoxin', 'zhangjiao_leiji', 8],
    // 完杀 + 直伤：回合内两次/多次伤害，濒死时其他人不能救
    ['jiaxu_wansha', 'dianwei_qiangxi', 8],
    ['jiaxu_wansha', 'zhugeke_duwu', 8],
    ['jiaxu_wansha', 'zhugeke_jie_duwu', 8],
    // 多摸牌 → 制衡/咆哮的牌源（单人/双将）
    ['sunquan_zhiheng', 'zhouyu_yingzi', 6],
    ['sunquan_zhiheng', 'mizhu_jujia', 6],
    ['sunquan_zhiheng', 'lusu_haoshi', 6],
    ['zhangfei_paoxiao', 'zhouyu_yingzi', 6],
    ['zhangfei_paoxiao', 'mizhu_jujia', 8],
    ['zhangfei_paoxiao', 'lusu_haoshi', 6],
    // 空手牌：志继觉醒的同时被空城保护
    ['jiangwei_zhiji', 'zhugeliang_kongcheng', 8],
    // 判定牌回收：天妒把落神/刚烈/悲歌/筹策的判定牌拿走
    ['zhenji_luoshen', 'guojia_tiandu', 8],
    ['xiahoudun_ganglie', 'guojia_tiandu', 6],
    ['caiwenji_jie_beige', 'guojia_tiandu', 6],
    ['xizhicai_chouce', 'guojia_tiandu', 6],
    // 主动弃置自己装备区的牌 → 枭姬
    ['sunshangxiang_xiaoji', 'sunquan_zhiheng', 6],
    ['sunshangxiang_xiaoji', 'huanggai_kurou', 6],
    // 裸衣 + 多刀/双雄：每一次出杀或决斗都吃伤害+1
    ['xuchu_jie_luoyi', 'yanliang_shuangxiong', 12],
    ['xuchu_jie_luoyi', 'litong_tuifeng', 8],
    ['xuchu_jie_luoyi', 'lingcao_dufeng', 8],
    ['xuchu_jie_luoyi', 'pangde_jie_jianchu', 8],
    // 短兵多目标 → 每个额外目标都吃谋溃 / 裸衣加伤
    ['dingfeng_duanbing', 'fuwan_moukui', 8],
    ['dingfeng_duanbing', 'xuchu_jie_luoyi', 8],
    // 失去体力 → 界黄盖诈降摸三
    ['huanggai_zhaxiang', 'gaolan_jungong', 8],
    ['huanggai_zhaxiang', 'wenyang_zhuifeng', 8],
    ['huanggai_zhaxiang', 'caoren_weikui', 8],
    ['huanggai_zhaxiang', 'sunjian_wulie', 10],
    ['huanggai_zhaxiang', 'jiangwei_mou_kunfen', 6],
    // 自书：回合内非本技能获得牌 → 再摸一张（额外摸牌技能供牌）
    ['maliang_zishu', 'zhouyu_yingzi', 6],
    ['maliang_zishu', 'mizhu_jujia', 8],
    ['maliang_zishu', 'lusu_haoshi', 6],
    // 筹策判定 → 鬼道/鬼才改判
    ['xizhicai_chouce', 'zhangjiao_guidao', 8],
    ['xizhicai_chouce', 'simayi_guicai', 8],
    // 良姻：牌移出游戏 / 游戏外的牌进手牌区
    ['zhoufei_liangyin', 'dengai_tuntian', 6],
    ['zhoufei_liangyin', 'zhonghui_quanji', 6],
    ['zhoufei_liangyin', 'luxun_jie_qianxun', 6],
    // 死谏：把手牌打空 → 摸两张
    ['tianfeng_shi_sijian', 'liubei_rende', 8],
    ['tianfeng_shi_sijian', 'caorui_mingjian', 8],
    ['tianfeng_shi_sijian', 'liuxie_mizhao', 8],
    ['tianfeng_shi_sijian', 'xunyou_qice', 6],
    // 龙吟：红杀不计次数并摸牌，多摸牌技能提供杀源
    ['guanping_jie_longyin', 'zhouyu_yingzi', 6],
    ['guanping_jie_longyin', 'mizhu_jujia', 8],
    ['guanping_jie_longyin', 'lusu_haoshi', 6],
    // 枭姬：兴学额外摸牌找装备
    ['sunshangxiang_xiaoji', 'sunxiu_xingxue', 6],
    // 克己（界/谋）+ 多摸牌技能
    ['lvmeng_keji', 'zhouyu_yingzi', 6],
    ['lvmeng_keji', 'mizhu_jujia', 8],
    ['lvmeng_keji', 'lusu_haoshi', 6],
    // 旋风：制衡主动丢装备 / 恪守造成伤害后弃牌再触发
    ['lingtong_xuanfeng', 'sunquan_zhiheng', 8],
    ['lingtong_xuanfeng', 'lukang_keshou', 8],
    // 裸衣 + 决斗来源（桡锋/战绝/势斩/却敌）
    ['xuchu_jie_luoyi', 'wenyang_zhuifeng', 8],
    ['xuchu_jie_luoyi', 'wenyang_quedi', 8],
    ['xuchu_jie_luoyi', 'liuchen_zhanjue', 10],
    ['xuchu_jie_luoyi', 'huaxiong_shizhan', 8],

//界简雍与拼点将（谋蒋干等）有配合（组队） 
//谋于禁与获得护甲的武将有配合（组队）
]

/** 与 generals.skillBaseId 同口径的本地归一，避免 general-meta 反向依赖 generals */
function skillKey(id: string): string {
    return id.replace(/_(jie|jing)_/g, '_')
}

const SKILL_SYNERGY_MAP = new Map<string, number>()
for (const [a, b, w] of SKILL_SYNERGY) {
    SKILL_SYNERGY_MAP.set(`${skillKey(a)}|${skillKey(b)}`, w)
    SKILL_SYNERGY_MAP.set(`${skillKey(b)}|${skillKey(a)}`, w)
}

/** 两个技能之间的配合权重（同一角色同时拥有时成立；无配合返回 0） */
export function skillSynergyWeight(a: string, b: string): number {
    return SKILL_SYNERGY_MAP.get(`${skillKey(a)}|${skillKey(b)}`) ?? 0
}




