# 武将操作手册（自动草稿）

> 本目录由 `client/scripts/gen-general-handbook.mjs` 生成，是「技能组武将卡 + 通用逻辑卡 + 可执行断言」三层手册的机器底稿。同一技能组的武将及变体（如 郭嘉 / 界郭嘉）合并在一张卡内；技能组不同的同族武将（如 谋郭嘉 / SP郭嘉）分开；跨武将复用的给牌、补牌、直伤、集火等写成 `common/` 通用逻辑卡。**简单通用口径已内化，不再逐条要求确认；只有各武将的进阶操作与定位/运行逻辑疑点标记为待作者确认**。自动内容只陈述技能原文、流派、引用证据与已内化口径。

## 当前产物

- 生成时间：2026-12-26T14:03:36.714Z
- 武将总数：577
- 乱斗池武将：523
- 已生成技能组武将卡：522（覆盖 577 名武将/形态）
- 已生成通用逻辑卡：23
- 证据口径：`generals.ts` 为技能文本权威；流派来自 `general-archetypes.ts`；引用为静态 token 扫描，不等同于“规则一定正确”。

## 生成命令

```bash
cd client
npm run handbook:gen                 # 试点批次
npm run handbook:gen -- --all        # 全部武将
npm run handbook:gen -- --ids=guojia,liubei  # 按武将 id（会自动补齐同技能组变体）
npm run handbook:check               # 校验源哈希 / 文件完整性
```

## 重点/试点条目（全部已生成卡见 `generals/` 与 `catalog.json`）

| 技能组 | 成员 | 定位 | 技能 | 审校优先级 | 状态 |
| --- | --- | --- | --- | --- | --- |
| [郭嘉 / 界郭嘉](generals/guojia&guojia_jie.md) | guojia、guojia_jie | 辅助 / 受伤补牌 | `guojia_jie_tiandu` `guojia_tiandu` `guojia_jie_yiji` `guojia_yiji` | 9 | auto-draft |
| [刘备 / 界刘备](generals/liubei&liubei_jie.md) | liubei、liubei_jie | 辅助 / 主动补牌 | `liubei_jie_rende` `liubei_rende` `liubei_jie_jijiang` `liubei_jijiang` | 13 | auto-draft |
| [小乔 / 界小乔](generals/xiaoqiao&xiaoqiao_jie.md) | xiaoqiao、xiaoqiao_jie | 辅助 / 受伤补牌 | `xiaoqiao_jie_tianxiang` `xiaoqiao_tianxiang` `xiaoqiao_hongyan` `xiaoqiao_jie_hongyan` | 11 | auto-draft |
| [张辽 / 界张辽](generals/zhangliao&zhangliao_jie.md) | zhangliao、zhangliao_jie | 牌差 / 偷牌；控制 / 减少手牌 | `zhangliao_jie_tuxi` `zhangliao_tuxi` | 5 | auto-draft |
| [黄盖 / 界黄盖](generals/huanggai&huanggai_jie.md) | huanggai、huanggai_jie | 牌差 / 爆发式牌差；菜刀 / 多刀 | `huanggai_jie_kurou` `huanggai_kurou` `huanggai_zhaxiang` | 9 | auto-draft |
| [司马懿 / 司马懿-竞](generals/simayi&simayi_jing.md) | simayi、simayi_jing | 辅助 / 受伤补牌；控制 / 控制判定 | `simayi_fankui` `simayi_guicai` `simayi_jing_guicai` `simayi_jing_jiaozhao` `simayi_jing_cangqi` | 13 | auto-draft |
| [华佗 / 界华佗](generals/huatuo&huatuo_jie.md) | huatuo、huatuo_jie | 回复 | `huatuo_jijiu` `huatuo_jie_qingnang` `huatuo_qingnang` `huatuo_jie_puji` | 14 | auto-draft |
| [界陈群](generals/chenqun.md) | chenqun | 辅助 / 条件补牌 | `chenqun_pindi` `chenqun_faen` | 13 | auto-draft |
| [胡班](generals/huban.md) | huban | 辅助 / 特殊辅助 | `huban_huiyun` | 4 | auto-draft |
| [星董卓](generals/dongzhuo_xing.md) | dongzhuo_xing | 牌差 / 破坏手牌 | `dongzhuo_xing_xiongjin` `dongzhuo_xing_zhenbian` `dongzhuo_xing_baoxi` | 16 | auto-draft |
| [SP于禁](generals/yujin_sp.md) | yujin_sp | 控制 / 限制出牌 | `yujin_sp_lixing` `yujin_sp_tansheng` | 9 | auto-draft |
| [势诸葛亮](generals/zhugeliang_shi.md) | zhugeliang_shi | 控制 / 特殊控制 | `zhugeliang_shi_kongcheng` `zhugeliang_shi_yuanlv` | 12 | auto-draft |
| [SP关平](generals/guanping_sp.md) | guanping_sp | 菜刀 / 连杀 | `guanping_sp_yiji` `guanping_sp_longyin` | 10 | auto-draft |
| [荀攸 / 界荀攸](generals/xunyou&xunyou_jie.md) | xunyou、xunyou_jie | 防御 / 团队保护 | `xunyou_qice` `xunyou_jie_zhiyu` `xunyou_zhiyu` | 9 | auto-draft |
| [界曹节](generals/caojie_jie.md) | caojie_jie | 辅助 / 条件补牌 | `caojie_jie_shouxi` `caojie_jie_huimin` | 11 | auto-draft |
| [SP郭嘉](generals/guojia_sp.md) | guojia_sp | 控制 / 影响手牌 | `guojia_sp_xianmou` `guojia_sp_lunshi` | 11 | auto-draft |
| [谋赵云](generals/zhaoyun_mou.md) | zhaoyun_mou | 菜刀 / 多刀 | `zhaoyun_mou_longdan` `zhaoyun_mou_jizhu` | 11 | auto-draft |
| [闪陆逊](generals/luxun_shan.md) | luxun_shan | 控制 / 限制出牌 | `luxun_shan_yujin` `luxun_shan_dailao` `luxun_shan_zhubei` | 14 | auto-draft |
| [许劭 / 界许劭](generals/xushao&xushao_jie.md) | xushao、xushao_jie | 特殊 | `xushao_jie_pingjian` `xushao_pingjian` `xushao_jie_yingmen` | 15 | auto-draft |
| [张角 / 界张角](generals/zhangjiao&zhangjiao_jie.md) | zhangjiao、zhangjiao_jie | 直伤 / 技能直伤 | `zhangjiao_jie_leiji` `zhangjiao_leiji` `zhangjiao_guidao` `zhangjiao_jie_guidao` `zhangjiao_jie_huangtian` | 21 | auto-draft |

## 通用逻辑卡（共 23 张）

| 通用逻辑 | 核心口径 | 关联已生成技能组 | 状态 |
| --- | --- | --- | --- |
| [给牌](common/card-giving.md) | 把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。 | 104 | auto-draft |
| [补牌](common/card-draw.md) | 摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。 | 427 | auto-draft |
| [直伤](common/direct-damage.md) | 技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。 | 321 | auto-draft |
| [集火](common/focus-fire.md) | 多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。 | 338 | auto-draft |
| [留牌与防御](common/retain-defense.md) | 回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。 | 258 | auto-draft |
| [控制与拆牌](common/control-disrupt.md) | 拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。 | 327 | auto-draft |
| [过牌与牌差](common/card-economy.md) | 过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。 | 185 | auto-draft |
| [杀与命中](common/slash-hit.md) | 杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。 | 236 | auto-draft |
| [多刀与连杀](common/multi-slash.md) | 多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。 | 68 | auto-draft |
| [锦囊使用](common/trick-usage.md) | 锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。 | 162 | auto-draft |
| [装备与距离](common/equipment-range.md) | 装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。 | 187 | auto-draft |
| [延时锦囊与判定](common/delayed-judge.md) | 延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。 | 51 | auto-draft |
| [回复与生存](common/healing-survival.md) | 回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。 | 186 | auto-draft |
| [手牌管理与弃牌](common/hand-management.md) | 手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。 | 218 | auto-draft |
| [卖血与受伤收益](common/hurt-gain.md) | 卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。 | 214 | auto-draft |
| [转化与虚拟牌](common/card-conversion.md) | 转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。 | 188 | auto-draft |
| [响应与无懈](common/response-negate.md) | 响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。 | 138 | auto-draft |
| [目标选择与队友协作](common/team-targeting.md) | 目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。 | 439 | auto-draft |
| [牌序与动作顺序](common/action-ordering.md) | 牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。 | 476 | auto-draft |
| [残局与斩杀](common/endgame-lethal.md) | 残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。 | 421 | auto-draft |
| [蓄爆与节奏](common/burst-tempo.md) | 蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。 | 475 | auto-draft |
| [模式与主公技](common/mode-commander.md) | 模式与主公技：4v4 有主公位、主公技生效；统率三军 / 2v2 / 斗地主无主公位、主公技不生效。 | 30 | auto-draft |
| [技能发动与代价](common/skill-activation.md) | 技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。 | 440 | auto-draft |

## 优先审校队列（全部生成中优先级最高）

| 武将 | 技能组 | 定位 | 优先级 | 原因 |
| --- | --- | --- | --- | --- |
| 族王广（wangguang_zu） | wangguang_zu | 牌差 / 利用废牌 | 26 | 变体（族）；零实现引用：中流；无检查引用：中流 |
| 族王浑（wanghun_zu） | wanghun_zu | 辅助 / 条件补牌 | 26 | 变体（族）；零实现引用：中流；无检查引用：中流 |
| 族王沦（wanglun_zu） | wanglun_zu | 控制 / 影响手牌 | 26 | 变体（族）；零实现引用：中流；无检查引用：中流 |
| 族王允（wangyun_zu） | wangyun_zu | 控制 / 减少手牌 | 26 | 变体（族）；零实现引用：中流；无检查引用：中流 |
| 族王明山（wangmingshan_zu） | wangmingshan_zu | 直伤 / 技能直伤 | 25 | 变体（族）；长文本技能：剩墨；零实现引用：中流 |
| 闪司马懿（simayi_shan） | simayi_shan | 牌差 / 蓄势牌差 | 24 | 变体（闪）；无检查引用：鹰视；无检查引用：蜕骨 |
| SP董昭（dongzhao_sp） | dongzhao_sp | 辅助 / 特殊辅助 | 23 | 变体（SP）；无 AI 引用：先略；长文本技能：先略 |
| 彭羕（pengyang） | pengyang | 牌差 / 多摸牌 | 23 | 无检查引用：嚣翻；长文本技能：嚣翻；无检查引用：侻失 |
| 族荀采（xuncai_zu） | xuncai_zu | 直伤 / 技能直伤 | 23 | 变体（族）；无检查引用：点盏；无检查引用：还阴 |
| 谋袁术（yuanshu_mou） | yuanshu_mou | 辅助 / 特殊辅助 | 23 | 变体（谋）；长文本技能：矜名；零实现引用：伪帝 |
| 司马昭（simazhao） | simazhao | 控制 / 影响手牌 | 22 | 主公技模式差异 |
| 族王凌（wangling_zu） | wangling_zu | 菜刀 / 加伤 | 22 | 变体（族）；零实现引用：中流；无检查引用：中流 |
| 曹髦（caomao） | caomao | 菜刀 / 多刀 | 21 | 无检查引用：忿肆；主公技模式差异 |
| 族吴苋（wuxian_zu） | wuxian_zu | 牌差 / 多摸牌 | 21 | 变体（族）；无检查引用：贵相；无检查引用：穆荫 |
| 界张角（zhangjiao_jie） | zhangjiao | 直伤 / 技能直伤 | 21 | 变体（界）；长文本技能：雷击；主公技模式差异 |
| 钟琰（zhongyan） | zhongyan | 特殊 | 21 | 特殊/未分类流派；长文本技能：博览；无检查引用：仪法 |
| 张裕（zhangyu） | zhangyu | 特殊 | 20 | 特殊/未分类流派；长文本技能：相谶；长文本技能：命定 |
| 界曹操（caocao_jie） | caocao | 防御 / 肉盾 | 19 | 变体（界）；主公技模式差异 |
| 界曹叡（caorui） | caorui | 辅助 / 主动补牌 | 19 | 变体（界）；主公技模式差异 |
| 花鬘（huaman） | huaman | 防御 / 肉盾 | 19 | 无检查引用：象阵；无检查引用：芳踪；无检查引用：嬉战 |

## 文件结构

- `generals/<memberId&memberId>.md`：同技能组武将及变体合并卡，文件名包含组内全部武将 id（如 `guojia&guojia_jie.md`），便于按任意成员检索；基础口径已内化，只列需要作者确认的进阶操作/定位疑点；
- `data/<memberId&memberId>.json`：技能组结构化事实与成员事实，可供后续 LLM / 断言生成消费；
- `common/<topic>.md` / `data/common/<topic>.json`：跨武将复用的通用逻辑卡（给牌、补牌、过牌与牌差、直伤、集火、杀与命中、多刀、锦囊、控制、装备、判定、留牌防御、回复生存、手牌管理、卖血、转化、响应、队友协作、牌序、残局、蓄爆、模式、技能发动等）；
- `manifest.json`：生成索引与源哈希（`inventory` / `entries` / `commonDocs`），不含全量目录；
- `catalog.json`：全部武将的定位、所属技能组、优先级与是否已生成的目录快照（README 的审校队列取自这里）；
- `annotations/<id>.json`（单个形态）/ `annotations/groups/<groupId>.json`（技能组共用）/ `annotations/common/<topic>.json`（通用逻辑）：作者确认规则与备注，生成时合并、不会被覆盖；`groups` 注解可用 `guides: [{ title, source, rules, covers }]` 写入公开攻略提炼出的专属操作逻辑，`covers` 命中后对应进阶确认项自动收起。
