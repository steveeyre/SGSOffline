/**
 * 武将流派（乱斗版）：引擎、AI 与界面共用的分类口径。
 *
 * 分类描述「这名武将靠什么赢」，与势力、扩展批次无关。新增武将时在对应流派下补一行即可，
 * 不按版本批次分段——避免同一流派的武将散落在不同批次里。
 *
 * 子流派为空串表示该大类不再细分（特殊、回复）。
 */
export type ArchetypeCategory = '特殊' | '辅助' | '牌差' | '菜刀' | '直伤' | '控制' | '防御' | '回复'

export interface Archetype {
    category: ArchetypeCategory
    /** 子流派，例如「辅助 / 主动补牌」；空串表示不细分 */
    sub: string
}

/** [武将 id, 大类, 子流派]。用数组而不是对象字面量，便于检查重复与条数。 */
export const GENERAL_ARCHETYPE_LIST: ReadonlyArray<readonly [string, ArchetypeCategory, string]> = [
    // ── 特殊 ──
    ['xushao_jie', '特殊', ''], // 界许劭
    ['xushao', '特殊', ''], // 许劭
    // ── 辅助 ──
    // 主动补牌
    ['liubei_jie', '辅助', '主动补牌'], // 界刘备
    ['lusu_jie', '辅助', '主动补牌'], // 界鲁肃
    ['zhangsong_jie', '辅助', '主动补牌'], // 界张松
    ['caorui', '辅助', '主动补牌'], // 曹叡
    ['liuxie', '辅助', '主动补牌'], // 刘协
    ['sunqian_jie', '辅助', '主动补牌'], // 界孙乾
    ['xujing', '辅助', '主动补牌'], // 许靖
    ['guyong_jie', '辅助', '主动补牌'], // 界顾雍
    ['kanze', '辅助', '主动补牌'], // 阚泽
    ['xuhuang_xing', '辅助', '主动补牌'], // 星徐晃
    ['dengzhi', '辅助', '主动补牌'], // 邓芝
    ['huban', '辅助', '主动补牌'], // 胡班
    ['maliang', '辅助', '主动补牌'], // 马良
    ['mazhong', '辅助', '主动补牌'], // 马忠
    ['sunshao', '辅助', '主动补牌'], // 孙邵
    ['jushou_mou', '辅助', '主动补牌'], // 谋沮授
    // 受伤补牌
    ['guojia_jie', '辅助', '受伤补牌'], // 界郭嘉
    ['xunyu', '辅助', '受伤补牌'], // 界荀彧
    ['xiaoqiao', '辅助', '受伤补牌'], // 小乔
    ['xizhicai', '辅助', '受伤补牌'], // 戏志才
    // 条件补牌
    ['luxun_jie', '辅助', '条件补牌'], // 界陆逊
    ['zhongyao', '辅助', '条件补牌'], // 钟繇
    ['chenqun', '辅助', '条件补牌'], // 陈群
    ['xiahoudun_jing', '辅助', '条件补牌'], // 夏侯惇 - 竞
    ['zhoufei', '辅助', '条件补牌'], // 周妃
    ['xiahoushi', '辅助', '条件补牌'], // 夏侯氏
    ['sunshangxiang_sp', '辅助', '条件补牌'], // SP 孙尚香
    ['xushu', '辅助', '条件补牌'], // 界徐庶
    ['cuiyan', '辅助', '条件补牌'], // 崔琰
    ['luzhi', '辅助', '条件补牌'], // 鲁芝
    ['chenqun_zu', '辅助', '条件补牌'], // 族陈群
    ['wanghun_zu', '辅助', '条件补牌'], // 族王浑
    ['tianfeng_shi', '辅助', '条件补牌'], // 势田丰
    ['xizhicai_mou', '辅助', '条件补牌'], // 谋戏志才
    // 特殊辅助
    ['shenlusu', '辅助', '特殊辅助'], // 神鲁肃
    ['chengong_jie', '辅助', '特殊辅助'], // 界陈宫
    ['guanping', '辅助', '特殊辅助'], // 关平
    ['lisu', '辅助', '特殊辅助'], // 李肃
    ['liushan', '辅助', '特殊辅助'], // 刘禅
    ['panjun', '辅助', '特殊辅助'], // 潘濬
    ['zhongyan', '辅助', '特殊辅助'], // 钟琰
    ['zhaoyan', '辅助', '特殊辅助'], // 赵俨
    ['yangzhong_zu', '辅助', '特殊辅助'], // 族杨众
    ['zhangyi_jing', '辅助', '特殊辅助'], // 张翼 - 竞
    // ── 牌差 ──
    // 多摸牌
    ['wuxian_zu', '牌差', '多摸牌'], // 族吴苋
    ['sunquan_shen', '牌差', '多摸牌'], // 神孙权
    ['zhongyu_zu', '牌差', '多摸牌'], // 族钟毓
    ['zhongyao_zu', '牌差', '多摸牌'], // 族钟繇
    ['lukang_zu', '牌差', '多摸牌'], // 族陆康
    ['luyusheng_zu', '牌差', '多摸牌'], // 族陆郁生
    ['lidian_jie', '牌差', '多摸牌'], // 界李典
    ['huangyueying_jie', '牌差', '多摸牌'], // 界黄月英
    ['wangping', '牌差', '多摸牌'], // 王平
    ['bulianshi_jie', '牌差', '多摸牌'], // 界步练师
    ['zhenji_jie', '牌差', '多摸牌'], // 界甄姬
    ['huangquan_jing', '牌差', '多摸牌'], // 黄权 - 竞
    ['sunjian_jie', '牌差', '多摸牌'], // 界孙坚
    ['zhouyu_jie', '牌差', '多摸牌'], // 界周瑜
    ['jushou_jie', '牌差', '多摸牌'], // 界沮授
    ['handang', '牌差', '多摸牌'], // 韩当
    ['fazheng', '牌差', '多摸牌'], // 法正
    ['guotu', '牌差', '多摸牌'], // 郭图逢纪
    ['quancong', '牌差', '多摸牌'], // 界全琮
    ['kuailiangkuaiyue', '牌差', '多摸牌'], // 蒯良蒯越
    ['zhoufang', '牌差', '多摸牌'], // 周鲂
    ['guohuai_jie', '牌差', '多摸牌'], // 界郭淮
    ['sunxiu', '牌差', '多摸牌'], // 孙休
    ['zhuzhi', '牌差', '多摸牌'], // 朱治
    ['zhuran_jie', '牌差', '多摸牌'], // 界朱然
    ['guanqiujian', '牌差', '多摸牌'], // 毌丘俭
    ['xuezong', '牌差', '多摸牌'], // 薛综
    ['chenlin', '牌差', '多摸牌'], // 陈琳
    ['pangtong_sp', '牌差', '多摸牌'], // SP 庞统
    ['feiyi', '牌差', '多摸牌'], // 费祎
    ['mengda', '牌差', '多摸牌'], // 孟达
    ['luoxian', '牌差', '多摸牌'], // 罗宪
    ['liyan', '牌差', '多摸牌'], // 李严
    ['lifeng', '牌差', '多摸牌'], // 李丰
    ['shamoke', '牌差', '多摸牌'], // 沙摩柯
    ['sundeng', '牌差', '多摸牌'], // 孙登
    ['zumao', '牌差', '多摸牌'], // 祖茂
    ['lvfan', '牌差', '多摸牌'], // 吕范
    ['yanghu', '牌差', '多摸牌'], // 羊祜
    ['xunyou_zu', '牌差', '多摸牌'], // 族荀攸
    ['zhanghe_sp', '牌差', '多摸牌'], // SP 张郃
    ['wuyan', '牌差', '多摸牌'], // 吾彦
    ['yangyan', '牌差', '多摸牌'], // 杨艳
    ['chengui', '牌差', '多摸牌'], // 陈珪
    ['duyu', '牌差', '多摸牌'], // 杜预
    ['qinlang', '牌差', '多摸牌'], // 秦朗
    ['pengyang', '牌差', '多摸牌'], // 彭羕
    ['xizheng', '牌差', '多摸牌'], // 郤正
    ['zhouchu', '牌差', '多摸牌'], // 周处
    ['yangxiu_zu', '牌差', '多摸牌'], // 族杨修
    ['zhonghui_zu', '牌差', '多摸牌'], // 族钟会
    // 少弃牌
    ['zhangzhaozhanghong_jie', '牌差', '少弃牌'], // 界张昭张纮
    ['lvmeng_jie', '牌差', '少弃牌'], // 界吕蒙
    ['caozhi_jie', '牌差', '少弃牌'], // 界曹植
    // 利用废牌
    ['wangji', '牌差', '利用废牌'], // 王基
    ['sunquan_jing', '牌差', '利用废牌'], // 孙权 - 竞
    ['lingtong_jie', '牌差', '利用废牌'], // 界凌统
    ['zhuhuan', '牌差', '利用废牌'], // 界朱桓
    ['wangguang_zu', '牌差', '利用废牌'], // 族王广
    // ── 菜刀 ──
    // 加伤
    ['xuchu_jie', '菜刀', '加伤'], // 界许褚
    ['guanyu_jie', '菜刀', '加伤'], // 界关羽
    ['caoxiu_jie', '菜刀', '加伤'], // 界曹休
    ['lingju', '菜刀', '加伤'], // 灵雎
    ['wangling_zu', '菜刀', '加伤'], // 族王凌
    ['lukang', '菜刀', '加伤'], // 陆抗
    // 多刀
    ['zhangfei_jie', '菜刀', '多刀'], // 界张飞
    ['huanggai_jie', '菜刀', '多刀'], // 界黄盖
    ['liuyan', '菜刀', '多刀'], // 刘焉
    ['wujing', '菜刀', '多刀'], // 吴景
    ['gaolan', '菜刀', '多刀'], // 高览
    ['litong', '菜刀', '多刀'], // 李通
    ['dingfeng', '菜刀', '多刀'], // 丁奉
    ['lingcao', '菜刀', '多刀'], // 凌操
    ['lvbu_jing', '菜刀', '多刀'], // 吕布 - 竞
    ['weiyan', '菜刀', '多刀'], // 魏延
    ['xiahouyuan_jie', '菜刀', '多刀'], // 界夏侯渊
    ['taishici_jie', '菜刀', '多刀'], // 界太史慈
    ['gaoshun_jie', '菜刀', '多刀'], // 界高顺
    ['caochun', '菜刀', '多刀'], // 曹纯
    ['caozhang_jie', '菜刀', '多刀'], // 界曹彰
    ['peixiu', '菜刀', '多刀'], // 裴秀
    ['caiwenji_sp', '菜刀', '多刀'], // SP 蔡文姬
    ['zhangmancheng', '菜刀', '多刀'], // 张曼成
    ['caoxing', '菜刀', '多刀'], // 曹性
    ['machao_sp', '菜刀', '多刀'], // SP 马超
    ['jiangwei_mou', '菜刀', '多刀'], // 谋姜维
    ['zhangyi', '菜刀', '多刀'], // 张翼
    ['caomao', '菜刀', '多刀'], // 曹髦
    ['dongcheng', '菜刀', '多刀'], // 董承
    ['qianzhao', '菜刀', '多刀'], // 牵招
    ['liubei_shen', '菜刀', '多刀'], // 神刘备
    ['chentai_zu', '菜刀', '多刀'], // 族陈泰
    ['lujing_zu', '菜刀', '多刀'], // 族陆景
    ['zhaoyan_jing', '菜刀', '多刀'], // 赵俨 - 竞
    ['xuyou_cheng', '菜刀', '多刀'], // 承许攸
    // 强中
    ['machao_jie', '菜刀', '强中'], // 界马超
    ['huangzhong_jie', '菜刀', '强中'], // 界黄忠
    ['lvbu_jie', '菜刀', '强中'], // 界吕布
    ['zhoucang_jie', '菜刀', '强中'], // 界周仓
    ['madai', '菜刀', '强中'], // 界马岱
    ['pangde_jie', '菜刀', '强中'], // 界庞德
    ['fuwan_jing', '菜刀', '强中'], // 伏完 - 竞
    ['machao_zhuan', '菜刀', '强中'], // 转马超
    ['chengji', '菜刀', '强中'], // 成济
    ['lukai', '菜刀', '强中'], // 陆凯
    // ── 直伤 ──
    // 技能直伤
    ['wenyang', '直伤', '技能直伤'], // 文鸯
    ['dianwei_jie', '直伤', '技能直伤'], // 界典韦
    ['sunchen_shi', '直伤', '技能直伤'], // 势孙綝
    ['sunchen', '直伤', '技能直伤'], // 孙綝
    ['zhaoyun_sp', '直伤', '技能直伤'], // SP 赵云
    ['yuejin', '直伤', '技能直伤'], // 乐进
    ['zhugeke', '直伤', '技能直伤'], // 诸葛恪
    ['baoxin', '直伤', '技能直伤'], // 鲍信
    ['zhangjiao_jie', '直伤', '技能直伤'], // 界张角
    ['guanyinping', '直伤', '技能直伤'], // 关银屏
    ['jiaxu_jie', '直伤', '技能直伤'], // 界贾诩
    ['caifuren_jie', '直伤', '技能直伤'], // 界蔡夫人
    ['yufan_jie', '直伤', '技能直伤'], // 界虞翻
    ['zhangxiu', '直伤', '技能直伤'], // 张绣
    ['liru', '直伤', '技能直伤'], // 界李儒
    ['zhanghua', '直伤', '技能直伤'], // 张华
    ['quyi', '直伤', '技能直伤'], // 麹义
    ['hetaihou', '直伤', '技能直伤'], // 何太后
    ['xuncai_zu', '直伤', '技能直伤'], // 族荀采
    // 群体锦囊
    ['zhurong_jie', '直伤', '群体锦囊'], // 界祝融
    ['menghuo_sp', '直伤', '群体锦囊'], // SP 孟获
    ['tianchou', '直伤', '群体锦囊'], // 田畴
    // 决斗
    ['liuchen', '直伤', '决斗'], // 界刘谌
    ['yanliangwenchou_jie', '直伤', '决斗'], // 界颜良文丑
    ['diaochan_jie', '直伤', '决斗'], // 界貂蝉
    ['huaxiong_jie', '直伤', '决斗'], // 界华雄
    // 属性传导
    ['pangtong', '直伤', '属性传导'], // 谋庞统
    ['caimao', '直伤', '属性传导'], // 蔡瑁
    ['cenhun', '直伤', '属性传导'], // 岑昏
    // ── 控制 ──
    // 限制出牌
    ['daqiao_jie', '控制', '限制出牌'], // 界大乔
    ['manchong', '控制', '限制出牌'], // 满宠
    ['fuhuanghou_jie', '控制', '限制出牌'], // 界伏皇后
    ['sunluyu', '控制', '限制出牌'], // 孙鲁育
    ['qiaozhou', '控制', '限制出牌'], // 谯周
    ['simayi_shen', '控制', '限制出牌'], // 神司马懿
    // 限制摸牌
    ['xuhuang_jie', '控制', '限制摸牌'], // 界徐晃
    ['hanhaosihuan', '控制', '限制摸牌'], // 界韩浩史涣
    // 减少手牌
    ['zhenghun', '控制', '减少手牌'], // 郑浑
    ['ganning_jing', '控制', '减少手牌'], // 甘宁 - 竞
    ['gongsunyuan', '控制', '减少手牌'], // 公孙渊
    ['masu', '控制', '减少手牌'], // 马谡
    ['zhanghulelin', '控制', '减少手牌'], // 张虎乐綝
    ['zhangliao_jie', '控制', '减少手牌'], // 界张辽
    ['xunchen_zu', '控制', '减少手牌'], // 族荀谌
    ['lidian_ji', '控制', '减少手牌'], // 骥李典
    ['jiangwei_jie', '控制', '减少手牌'], // 界姜维
    ['haozhao', '控制', '减少手牌'], // 郝昭
    ['caoshuang_mou', '控制', '减少手牌'], // 谋曹爽
    ['shanzhangliao', '控制', '减少手牌'], // 闪张辽
    ['dongzhuo_xing', '控制', '减少手牌'], // 星董卓
    // 控制判定
    ['zhugejin', '控制', '控制判定'], // 诸葛瑾
    ['simayi_jing', '控制', '控制判定'], // 司马懿 - 竞
    ['zhugeliang_jie', '控制', '控制判定'], // 界诸葛亮
    // 影响手牌
    ['ganning_shen', '控制', '影响手牌'], // 神甘宁
    ['caoren_sp', '控制', '影响手牌'], // SP 曹仁
    ['jiangqin', '控制', '影响手牌'], // 蒋钦
    ['xuyou', '控制', '影响手牌'], // 许攸
    ['zhugezhan', '控制', '影响手牌'], // 诸葛瞻
    ['jianyong', '控制', '影响手牌'], // 界简雍
    ['quhuang', '控制', '影响手牌'], // 屈晃
    ['wanglun_zu', '控制', '影响手牌'], // 族王沦
    ['jianggan_mou', '控制', '影响手牌'], // 谋蒋干
    ['jianggan', '控制', '影响手牌'], // 蒋干
    // 控制距离
    ['wenpin_jing', '控制', '控制距离'], // 文聘 - 竞
    ['liufeng_jie', '控制', '控制距离'], // 界刘封
    ['zhanghe_jing', '控制', '控制距离'], // 张郃 - 竞
    // ── 防御 ──
    // 团队防御
    ['qinmi', '防御', '团队防御'], // 秦宓
    ['caoang', '防御', '团队防御'], // 曹昂
    ['wenpin', '防御', '团队防御'], // 文聘
    ['luji', '防御', '团队防御'], // 陆绩
    // 团队保护
    ['wolong', '防御', '团队保护'], // 卧龙诸葛
    ['shanzhanghe', '防御', '团队保护'], // 闪张郃
    ['caoren', '防御', '团队保护'], // 曹仁
    ['xunyou', '防御', '团队保护'], // 界荀攸
    ['dongyun', '防御', '团队保护'], // 董允
    ['chengyu', '防御', '团队保护'], // 程昱
    ['yujin_mou', '防御', '团队保护'], // 谋于禁
    ['caiwenji_jie', '防御', '团队保护'], // 界蔡文姬
    // 肉盾
    ['dengai', '防御', '肉盾'], // 界邓艾
    ['wangyi_jie', '防御', '肉盾'], // 界王异
    ['caocao_jie', '防御', '肉盾'], // 界曹操
    ['yanyan_jie', '防御', '肉盾'], // 界严颜
    ['sunce_jie', '防御', '肉盾'], // 界孙策
    ['dongzhuo', '防御', '肉盾'], // 界董卓
    ['zhonghui_jie', '防御', '肉盾'], // 界钟会
    ['zhangchunhua_jie', '防御', '肉盾'], // 界张春华
    ['caochong_jie', '防御', '肉盾'], // 界曹冲
    ['zhoutai', '防御', '肉盾'], // 周泰
    ['zhoubuyi', '防御', '肉盾'], // 周不疑
    // ── 回复 ──
    ['huatuo_jie', '回复', ''], // 界华佗
    ['shenzhaoyun', '回复', ''], // 神赵云
    ['zhaoyun_jing', '回复', ''], // 赵云 - 竞
    ['shanzhaoyun', '回复', ''], // 闪赵云
    ['sunshangxiang_jie', '回复', ''], // 界孙尚香
    ['chengpu_jie', '回复', ''], // 界程普
    ['mizhu', '回复', ''], // 糜竺
    ['jiangwan_jing', '回复', ''], // 蒋琬 - 竞
]

const byId = new Map<string, Archetype>()
for (const [id, category, sub] of GENERAL_ARCHETYPE_LIST) byId.set(id, { category, sub })

/** 武将的流派；未收录的武将返回 undefined（乱斗版之外的武��不参与该分类） */
export function archetypeOf(generalId: string): Archetype | undefined {
    return byId.get(generalId)
}

/** 某大类（可再限定子流派）下的武将 id，按列表顺序 */
export function generalsOfArchetype(category: ArchetypeCategory, sub?: string): string[] {
    return GENERAL_ARCHETYPE_LIST
        .filter(([, c, s]) => c === category && (sub === undefined || s === sub))
        .map(([id]) => id)
}

/** 大类与子流派的展示顺序 */
export const ARCHETYPE_CATEGORIES: ReadonlyArray<{ category: ArchetypeCategory; subs: string[] }> = [
    { category: '特殊', subs: [] },
    { category: '辅助', subs: ['主动补牌', '受伤补牌', '条件补牌', '特殊辅助'] },
    { category: '牌差', subs: ['多摸牌', '少弃牌', '利用废牌'] },
    { category: '菜刀', subs: ['加伤', '多刀', '强中'] },
    { category: '直伤', subs: ['技能直伤', '群体锦囊', '决斗', '属性传导'] },
    { category: '控制', subs: ['限制出牌', '限制摸牌', '减少手牌', '控制判定', '影响手牌', '控制距离'] },
    { category: '防御', subs: ['团队防御', '团队保护', '肉盾'] },
    { category: '回复', subs: [] },
]
