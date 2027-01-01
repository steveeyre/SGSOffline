# 攻略操作技巧运行期内化（第一批：族荀氏）

## 背景

`docs/handbook/annotations/groups/*.json` 的 1144 篇攻略此前只被 `gen-general-handbook.mjs` 渲染成 Markdown，
运行时的 `local-ai` 并不读取注解，族荀采等武将仍依赖少量硬编码启发式。
本轮开始按宗族/主题分批，把攻略里可执行的时机、目标、选项、留牌结论落到 `general-playbook.ts`
与既有 AI 钩子（`ai-play-skill-offers.ts`、`ai-skill-option.ts`、`ai-respond-targets.ts`、
`ai-respond-skill-pick.ts`、`hand-tendency.ts`）。

## 第一批：族荀氏 9 组

| 技能组 | 内化要点 | 落点 |
|---|---|---|
| 族荀采 | 烈誓枚举自己三种可选动作，只考虑引擎未置灰项；按目标在剩余选项下的最小损失选目标；3 血以下/判定区已废不自残；不再因「判定区已废除且杀闪都有」永久停发；1 血被烈誓宁弃牌不吃火 | `general-playbook.ts` `planLieshi`/`pickLieshiTarget`/`pickLieshiChoice`；`ai-play-skill-offers.ts`；`ai-skill-option.ts`；`ai-respond-targets.ts` |
| 族荀攸 | 百出留无懈倾向微调；既有奇策/百出摸牌或回血选项复核保留 | `hand-tendency.ts` |
| 族荀谌 | 三恇目标按条件数、手牌刚好够交且交空、首次卑势触发、敌我排序，不再只按手牌多 | `pickSankuangTarget`；`ai-respond-targets.ts` |
| 族荀淑 | 既有神君折牌与八龙锦囊出口优先级复核保留 | 既有 `ai-skill-option.ts`/`local-ai-play.ts` |
| 族荀爽 | 佯疾有可用牌即发动、选牌优先杀/低值可用牌；贴乐只在当前回合角色为敌方时确认 | `ai-skill-option.ts`；`ai-respond-skill-pick.ts` |
| 族荀莳 | 清绝弃全部重复花色牌触发补缺花色；给牌优先缺牌队友；手牌倾向提高同花色成组权重 | `pickQingjueCardIds`/`pickQingjueReceiver`；`ai-respond-targets.ts`；`ai-respond-skill-pick.ts`；`hand-tendency.ts` |
| 族荀彧 | 定安搭档优先缺牌队友，残血斩杀打伤害、同名牌多改弃牌；抚宁能同色回血/凑补牌阈值就发动，优先交给自己，否则给缺牌队友 | `pickDinganPartner`/`pickDinganFollowUpChoice`/`pickFuningPlan`/`pickFuningCards`；`ai-skill-option.ts`；`ai-respond-targets.ts`；`ai-respond-skill-pick.ts` |
| 族荀灌 | 遁迹优先本回合已掉血的敌人，为云影凑齐「扣减体力 + 失去手牌」两项 | `pickDunjiTarget`；`ai-respond-targets.ts` |
| 族荀粲 | 熨身新增报价、目标与模式：优先残血队友并让队友冰杀自己触伤神；无残血队友且手牌空时冰杀敌人；1 血不发 | `pickFushenTarget`/`pickFushenMode`；`ai-play-skill-offers.ts`；`ai-skill-option.ts`；`ai-respond-targets.ts` |

## 验证

- `node scripts/run-checks.mjs _checks-ai.ts`：通过（新增族荀氏断言 29 条）。
- `npx tsc --noEmit -p tsconfig.json`：通过。
- `npm run check:selfplay:fast`：20 局，failures=0，rejected=0。
- 已知无关失败：`_checks-ai-b.ts` 考题 22 与工作区已有「借刀杀人砍队友应放弃出杀」改动冲突，未属于本轮改动，未处理。

## 后续

剩余武将组按宗族/主题分批推进，每批 8–12 组，仍以「先读攻略原文 → 补 `general-playbook` 纯函数 →
接报价/选项/目标/选牌钩子 → 补修复前会失败的断言」为固定流程。

## 复核与按攻略修引擎（族荀氏 9 组，2026-12-27）

开始第二批前重新通读族荀氏 9 组注解，9 组 `advancedItems` 均无 pending。逐组对照技能文本、引擎与 AI 钩子后，
按攻略修正了 8 个引擎/AI 偏差（详见 `CHANGELOG.md` F-1072）：

- 族荀采【烈誓】：判定区已废除时选项1置灰且后端拒绝重复废除/重复火伤。
- 族荀采【点盏】：目标已横置或无同花色手牌可重铸时不额外摸牌。
- 族荀攸【百出】：牌名池补【无懈可击】并置优先。
- 族荀灌【遁迹】：候选含空手/虚拟牌，指定即记录目标；只有所用牌在弃牌堆时才交换。
- 族荀粲【分钗】：只记录首个异性目标；【伤神】改为可选确认并走统一判定（受分钗与耽道影响）。
- 族荀彧【抚宁】：已损失1且1人受伤时同色牌取2张，兼顾回血与补牌。
- 族荀莳【清绝】：单牌提供「交给他人 / 获得缺花色牌」二选一。

验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-skills-3.ts`、`_checks-skills-2b.ts`、`_checks-xunshu-zu.ts`、
`_checks-brawl-card.ts`、`_checks-brawl-damage.ts`、`_checks-wutugu.ts`、`_checks-xunyu-zu-luxun.ts`、
`_checks-skills-20.ts`、`_checks-ai.ts`、`doc-links` 与 `npm run check:selfplay:fast`（20 局 failures=0）均通过。

作者确认并补齐的 5 项复杂机制（详见 `CHANGELOG.md` F-1075）：
- 【神君】改为任意阶段结束询问，同一阶段只问一次；虚拟牌也记录「神君」。
- 【云影】两项均满足时可自选先出杀或先摸牌（AI 默认先杀后摸）；「失去过手牌」改为手牌基线同步，覆盖任意手牌离开入口。
- 【百出】响应牌统一通知钩子，按响应类型计入/排除，无懈通过抵消路径记录。
- 【奇策】+【蹈节】保留虚拟牌关联的全部实体牌，蹈节取回全部实体牌；【点盏】暂存至蹈节结算后执行，先收回锦囊再点盏。
- 【佯疾】耽道增加体力上限导致已损体力变化时记录并触发。

手册去重：生成器删除每张武将卡末尾内容相同的「通用逻辑」段，已 `npm run handbook:gen -- --all` 全量重生成（524 张武将卡 + 23 张通用逻辑卡），`npm run handbook:check` 通过。
## 第二批：族王氏 8 组攻略内化（2026-12-27）

按「先读攻略注解 → 对照技能文本与引擎 → 修引擎/补 AI 钩子 → 补修复前会失败的断言」推进族王氏 8 组：
族王昶（开济）、族王沈（岸然/告变/中流）、族王广（离论）、族王浑（抚循）、族王凌（驳龙）、
族王沦（求心/简远/沉雅）、族王明山（弹雀/剩墨）、族王允（解悬/铭戒）。详见 `CHANGELOG.md` F-1077。

- 引擎：统一中流来源判定与刷新字段；开济支持装备牌并去掉重复入弃牌堆；岸然每次受伤询问与标记解除；告变使用弃牌堆实体【杀】；
  离论支持装备区同名重铸；抚循放宽为只校验目标手牌变化并动态生成合法转化选项；驳龙合法选项与目标自选 X 张牌；求心扩展即时普通锦囊；
  简远/沉雅收紧出牌阶段限一次；弹雀/剩墨改为结算后记账与选牌成功后才消耗周期；解悬支持装备牌并校验距离/帷幕，失败不耗；
  铭戒①校验额外目标合法性，②复用弃牌堆实体牌。
- AI：新增族王氏 `general-playbook` helper，并接入报价、选项、目标与选牌各入口。
- 手册阅读增强：生成器将攻略内容合并整理为「攻略整理（多来源整合）」区段，按技能/要点归类并合并多篇攻略中的重复内容；同时合并「形态详情」「快速卡片」「成员一览」并去掉「自动草稿」说明段；已全量重生成（524 张武将卡 + 23 张通用逻辑卡），`handbook:check` 通过。
- 断言：新建 `_checks-wang-zu.ts`（37 条），并修正旧夹具三处（铭戒卡补 `trickType`、弹雀改非杀牌、点盏隔离蹈节）。
- 验证：`npx tsc --noEmit -p tsconfig.json`、相关的 13 个检查片、`check:regression`、`check:selfplay:fast`（20 局 failures=0）、`doc-links`、`handbook:check` 均通过。
- 有 5 项机制口径已向作者列出（中流矛盾、铭戒②张数、剩墨响应闪杀、驳龙酒落点、岸然响应使用限制），当前按现状实现，待作者确认后调整。

## 第二轮族荀氏 9 组复核（2026-12-27）

在继续族王氏前，按用户要求对族荀氏 9 组 64 条攻略规则做第二轮代码级复核，逐条对照 `generals.ts` 权威文本、引擎入口与 AI 钩子，详见 `CHANGELOG.md` F-1089。

- 响应牌：百出/蹈节/点盏/三恇/定安/神君/遁迹/萦香补上响应牌路径（闪/桃/无懈/借刀挑衅乱武出杀），按响应类型排除南蛮万箭等不算使用的牌。
- 同时机：三恇与蹈节同时触发时先蹈节后三恇；三恇只从弃牌堆或使用者装备区认所用牌，先被蹈节取回或目标空手空装时拿不到牌。
- 蹈节：可失去任意锁定技（`loseSkill:<id>`），族荀粲无存活异性时可放弃【分钗】；蹈节给牌也记录分钗首次异性目标。
- 佯疾/抚宁：佯疾以体力变化钩子捕获蹈节失去体力并改为玩家/AI 自选目标；抚宁首次体力变化即消耗轮次机会。
- 遁迹/奇策/定安/熨身 AI：遁迹支持多实体牌交换并按云影条件选目标；奇策+蹈节放开回收报价；定安队友优先拆牌；熨身优先异性队友挂分钗。
- 断言：新建 `client/checks/engine/_checks-xun-zu-audit.ts`（19 条）并登记清单；同步更新旧夹具。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0）通过；相关检查片全部通过；`npm run check` 仅既有无关项 `_checks-ai-b.ts` 考题22 失败。

## 族王氏 5 项作者确认口径落地（2026-12-27）

作者确认：①中流按现实现（装备区/弃牌堆/虚拟牌等非手牌渠道触发，自己及同族手牌不触发）；②铭戒②允许依次使用多张；③剩墨支持响应【闪】【杀】时从弃牌堆取牌印基本牌；④驳龙②酒效果落在王凌身上；⑤岸然按「本回合使用的下一张牌不能为“岸然”牌」覆盖响应入口。详见 `CHANGELOG.md` F-1091。

- 铭戒②：新增链式复用询问与 `wangyun_zu_mingjie_usedIds`，已用牌不重复出现，可连续使用多张，AI 收益不足时主动停手。
- 剩墨：新建 `shengmo-utils.ts` 统一主动/响应口径；接入【闪】（含万箭）、【杀】（含南蛮/决斗/借刀/挑衅/乱武）响应与 AI 候选。
- 岸然：`anranCardBlocked` 统一响应入口拦截（闪/杀/桃/酒/无懈），响应中用出非岸然牌也会解除标记；AI 响应选牌同步排除岸然牌。
- 断言：`_checks-wang-zu.ts` 新增 11 条，共 48 条全部通过；`npx tsc --noEmit -p tsconfig.json`、`npm run check -- wang-zu`、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0）均通过。

## 第三批族钟氏 4 组攻略内化（2026-12-27）

对照 `docs/handbook/annotations/groups/{zhonghui_zu,zhongyu_zu,zhongyao_zu,zhongyan_zu}.json` 共 30 条攻略规则逐条内化，详见 `CHANGELOG.md` F-1094。

- 观骨：阳面先选观看 1..4 张，阴面可选择自己并限制观看张数为目标手牌数，剩余牌原顺序留顶；阴面观看自己手牌用【杀】不占普通次数（可一回合多杀），目标按攻击范围校验。
- 啸咏：改为按本回合每个牌名字数的首次使用占用，只有首次且字数等于上次观骨观看数 X 时刷新观骨。
- 承启：转化牌使用后记录牌名与出牌计数，使“已用牌名除外”和诫厉 Y 生效；牌名字数等于 X 时先由发动者选摸牌角色，无懈窗口内选择并在窗口关闭后续接。
- 诫厉：改为观看最大字数手牌后由发动者选择交换子集或放弃；牌堆为空时仍可观看。
- 保族/挟术/惶汗：保族对已横置目标不再询问；挟术已横置不发动，虚拟牌伤害按牌名识别；惶汗改为自选弃置牌并加入 AI 取舍；捷谏对桃/酒/无中生有补自己为目标。
- AI：补齐观骨选张数与阴面目标、承启牌名（优先与 X 同字数）与摸牌角色、诫厉/惶汗选牌及确认条件。
- 断言：新增 `_checks-zhong-zu.ts`（15 条）并登记清单；同步更新 `_checks-zhongyan-zu.ts`、`_checks-skills-3.ts`。
- 验证：`npx tsc --noEmit -p tsconfig.json` 通过；相关检查片全部通过。
- 冲突说明：族钟会【挟术】“桃/酒脱离濒死后仍可发动”与 `generals.ts` 权威文本冲突，本批保留权威文本口径。

## 第四批族杨氏 4 组攻略内化（2026-12-27）

对照 `docs/handbook/annotations/groups/{yangci_zu,yangxiu_zu,yangbiao_zu,yangzhong_zu}.json` 逐条内化，详见 `CHANGELOG.md` F-1095。

- 切议：所用牌与亮出牌比较颜色/类别，相同获得否则自选一张手牌或装备置顶；初始观看计 1 次发动；只记录出牌阶段使用牌的花色。
- 谏直：X = 初始观看 1 次 + 本回合首次使用的花色数（至多 5）；使用过花色的判定牌由发动者分配给任意角色，未使用花色受 1 点无来源雷伤。
- 捷悟：展示使用牌指定目标角色的手牌；可见角色排除自己；AI 优先选有手牌的敌人。
- 间难：选项执行角色由发动者选择；选项三重铸所有装备牌（含手牌装备）；选项四由目标选择锦囊置顶或失去体力。
- 义叱：X=0 仍可拼点。
- 绝途：空手仍令一名角色弃牌；苦渡目标含自己；AI 补齐切议置顶、谏直给牌、间难目标/选项四、绝途目标。
- 断言：新增 `_checks-yang-zu.ts`（17 条）并登记清单；同步更新 `_checks-brawl-phase.ts` 旧夹具。
- 验证：`npx tsc --noEmit -p tsconfig.json`、相关检查片、`check:regression`、`check:selfplay:fast`（20 局 failures=0、rejected=0）通过。

- 补充（2026-12-27，F-1096）：谏直逐次判定已改走通用判定流程（`performSkillJudge` + `yangci_jiandzhi` 结算），鬼道/缓释/鬼才/神品等改判技能均可介入，按替换后的判定牌花色分配或触发雷伤。

## 第五批族吴氏 2 组攻略内化（2026-12-27）

对照 `docs/handbook/annotations/groups/{wuban_zu,wuxian_zu}.json` 逐条内化，详见 `CHANGELOG.md` F-1098。

- 族吴班【斩钉】：出手前校验本回合【杀】次数、目标距离与材料归属；命中占一次次数、未造成伤害不计次数；失败回滚恢复装备区并清掉标记。攻略「投入牌越多上限压得越低」与 `generals.ts`「每次手牌上限-1」冲突，按权威文本。
- 族吴班【穆荫】：只能选候选内「当前手牌上限不为全场最多」的同族；AI 先给自己补上限再斩钉，队友优先手握关键牌且避免顶成全场最多。
- 族吴苋【移荣】：仅限自己的出牌阶段，每个出牌阶段各两次（贵相转化出的阶段重新计数）；手牌少于/多于上限分别只能走摸至/弃至分支；AI 按手牌余量权衡，不硬弃高价值牌。
- 族吴苋【贵相】：按当前手牌上限匹配本回合阶段，移荣改变上限后可命中后续阶段（新增断言）。
- AI 斩钉：次数用尽不报价；手牌富余时即使有真【杀】也把多余废牌一并压出，目标优先满血/可集火。
- 断言：新增 `_checks-wu-zu.ts`（12 条）并登记清单；`_checks-ai.ts` 增补 2 条斩钉 AI 报价断言。
- 验证：`npx tsc --noEmit -p tsconfig.json`、相关检查片、`check:regression`、`check:selfplay:fast`（20 局 failures=0、rejected=0）均通过。

## 第六批族陈氏 2 组攻略内化（2026-12-28）

对照 docs/handbook/annotations/groups/{chenqun_zu,chentai_zu}.json 逐条内化，详见 CHANGELOG.md F-1101。

- 族陈群【革制】：封牌规则抽出 gezhiBlocksCategory / gezhiBlocksCard，覆盖出牌、闪/桃酒救援/无懈/决斗/南蛮/挑衅/借刀等响应与技能用牌入口；修复多族陈群同时在场时的革制去重；同一受伤同时满足【明典】与自己的【革制】时提供先后选择。
- 族陈群【明典】：保留每轮每个牌名限一次与重铸本回合已用牌名后获得手牌未拥有牌名基本牌；AI 优先重铸本回合用过牌名，断杀时优先富余桃/酒/闪。
- 族陈泰【奋剑】：仅限自己的出牌阶段；结算校验目标攻击范围关系与同项未用；换目标弃牌延迟到确认，取消/失败不丢牌；阶段/回合切换重置上次目标；攻击范围允许按「至多减至0」降到 0。
- 族陈泰【动虚】：阳形态无装备/无其他角色不询问；确认携带所选装备与目标；被抵消的奋剑杀经动虚依然造成伤害时补记奋剑范围-1；阴形态摸至攻击范围（至多5）。
- AI：补齐奋剑真【杀】优先与按范围关系/换目标成本取舍、明典选牌、动虚阳选择装备与目标、士则同族选择、革制残血选牌与分配；手牌将超上限时革制牌优先给缺牌队友。
- 断言：新增 client/checks/engine/_checks-chen-zu.ts（31 条）并登记 checks-manifest.json。
- 验证：
px tsc --noEmit -p tsconfig.json、_checks-chen-zu、_checks-skills-3、_checks-skills-16、_checks-ai、check:regression、check:selfplay:fast（20 局 failures=0、rejected=0）均通过；
pm run check 仅既有无关项 _checks-ai-b.ts 考题22 失败。

## 第七批族诸葛氏 3 组攻略内化（2026-12-28）

对照 docs/handbook/annotations/groups/{zhugedan_zu,zhugeguo_zu,zhugezhan_zu}.json 逐条内化，详见 CHANGELOG.md F-1109。

- 族诸葛诞【矫节】：回合外使用响应牌（闪/桃/无懈）也触发；多张差异牌合并为同一次询问，选择转吴后剩余差异牌不再扣血；目标仅装备区有牌时也获得该装备牌；AI 低血转吴保命、高血失去体力保住魏势力。
- 族诸葛诞【抚驭】：X=0 且未获得牌时不触发回复/摸牌（空集不算类型均相同）；AI 已损失体力且敌方有牌时发动、优先敌方目标并获得其牌，可回血时回复体力。
- 族诸葛瞻【承望】：响应牌花色首次出现也询问发动；阳无牌可获得时不卡在空选牌而直接转阴；AI 1 血无桃不发动、健康且弃牌堆有牌才发动、阴无同花色不发动；阳每花色取最高价值且花色不同、阴取低价值牌、回血优先己方受伤角色（无己方则放弃）。
- 族诸葛果【扶摇】：单数手牌无法发动阳（不空发动）；阳把 revealedCardIds 展示过的牌计入已展示、展示牌本人选，展示后直接选视为使用的普通锦囊且不可放弃；无中生有直接结算并记录本阶段已用；重铸一张手牌由本人选；阴弃牌须使展示/未展示数量相等（可全弃）并转阳；本阶段无可用锦囊不可发动；借刀杀人持武器者与被要求出杀者两段目标都由玩家选；阶段变化重置已用牌名；AI 阴只弃最少低价值牌、阳优先展示低价值牌、锦囊优先无中生有。
- 纷势：满足同族手牌数等于势力数时判据可用，AI 报价接入加分。
- 断言：新增 client/checks/engine/_checks-zhuge-zu.ts（26 条）并登记 checks-manifest.json。
- 验证：npx tsc --noEmit -p tsconfig.json、_checks-zhuge-zu、check:regression、check:selfplay:fast（20 局 failures=0、rejected=0，hashAgg=2d7791de49deaa51）均通过。

## 第八批族陆氏 4 组攻略内化（2026-12-28）

对照 docs/handbook/annotations/groups/{lujing_zu,lukang_zu,lutan_zu,luyusheng_zu}.json 逐条内化，详见 CHANGELOG.md F-1111。

- 族陆景【探锋】：装备差按「你−其」有符号差值结算，对方更多时摸 0 张；AI 目标按装备少→手牌少→残血，残血无闪且最佳目标手牌≥2 时不报价。
- 族陆景【绝围】：区分自己使用与成为目标（incoming），受动群体牌候选为原牌其他目标、单目标回退原使用者；重铸装备计入重铸钩子；AI 受动残血选无效，其余选重铸。
- 族陆康【修备】/【孤城】：平点对方同得同色基本牌+装备牌各一张；修备在场时双方仅装备区有牌也可拼点并继续拼点；孤城可选仅装备区有牌的其他角色；AI 按自身最大点≥10 打少牌敌人、否则打多牌敌人。
- 族陆氏【泽烈】：同族（含自己）失去场上最后一张牌均可触发，且同回合不限次数。
- 族陆郁生【坚白】：响应中使用的牌触发①；单花色无可重铸也记保留；每回合按类别限一次并跨回合重置；②未保留过的牌摸 0 张、保留 2 次摸 2 张；回合结束遍历全部存活角色；AI 优先交出保留次数最多的牌。
- 族陆郁生【拾昔】：只记录单目标普通锦囊（无中生有/过河拆桥/顺手牵羊/决斗/火攻/借刀杀人，铁索不记录）并校验目标数；改为虚拟锦囊走完整用牌流程（无懈窗口/用牌后触发/借刀响应），借刀支持持刀者与被杀者两段目标；AI 按牌名价值与同花色成本选择。
- 族陆昙【款曲】：满血隐藏含回复项；项 1 弃牌由执行者自选手牌/装备至多两张（0 张合法）；多项依次执行，手牌=体力后选择目标获得其一张牌并令其执行剩余项；AI 按达成手牌=体力与转嫁收益选择，目标优先敌人且牌多者。
- 族陆昙【暗流】：去掉每回合限一次；摸牌按发动时原始 X 而非实际弃牌人数；AI 只选敌人、手牌少优先，无敌人放弃。
- 断言：新增 client/checks/engine/_checks-lu-zu.ts（47 条）并登记 checks-manifest.json；修正 _checks-skill-text.ts 拾昔旧断言（铁索按权威文本不可记录/使用）。
- 验证：npx tsc --noEmit -p tsconfig.json、_checks-lu-zu、check:regression、check:selfplay:fast（20 局 failures=0、rejected=0、hashAgg=2d7791de49deaa51）均通过。

## 乱斗池非族系盘点与第九批·回复/急救主题攻略内化（2026-12-28）

先在 `docs/reports/brawl-guide-runtime-inventory.md` 生成乱斗池非族系盘点清单（生成快照，不入库）：
乱斗池 527 将，扣除前八批 36 个族系后，有公开攻略（`docs/handbook/annotations/groups/*.json` 中 `guides.length > 0`）
的非族系武将共 376 将。按 `general-archetypes.ts` 主分类：控制 78、牌差 76、辅助 71、菜刀 65、直伤 41、防御 35、回复 6、特殊 4。
后续按该清单与主题逐批推进，每批读攻略 → 对照 `generals.ts` 与实现 → 修引擎/AI → 补修复前会失败的断言 → tsc/回归/快速自对弈 → 记录。

### 第九批：回复/急救主题（司马朗 / 界吴国太 / 闪赵云，详见 CHANGELOG.md F-1112）

- 闪赵云【龙临】：引擎仅在该角色自己的出牌阶段首次使用【杀】时触发（回合外响应杀/借刀/南蛮/跳过阶段等无效，且不消耗首杀标记）；AI 支付费用按手牌+装备总牌数判断，不再只看手牌数。
- 界吴国太【甘露】：AI 在装备差超过已损体力、需弃两张手牌时，仅在血线>1 且手牌≥3 时报价，残血/手牌少不硬换；【补益】：AI 仅当濒死角色手牌含非基本牌时发动，全是基本牌不白交。
- 司马朗【去疾】：AI 去掉“己方伤员数≥敌方伤员数”的错误比较，己方有伤员、体力≥2、手牌+装备≥3 即可报价；新增支付选牌分支，优先低保留价值牌并在当前体力≤2时避免弃两张黑牌自损进濒死。
- 断言：新增 `client/checks/engine/_checks-brawl-reply-1.ts`（10 条）并登记 manifest；同步修正 `_checks-core.ts` 龙临旧夹具未设使用者为当前行动角色的问题。
- 验证：`npx tsc --noEmit -p tsconfig.json`、新检查片 10/10、`_checks-core/_checks-ai/_checks-brawl-phase/_checks-zero-assert` 通过（`_checks-brawl-active` 仅既有并行 `剩墨` 失败）；`npm run check:regression` 通过；`npm run check:selfplay:fast` 20 局 failures=0、rejected=0、hashAgg=f7452bfe06d77359。
## 第十批·回复/急救主题（下）攻略内化（2026-12-28）

承接第九批回复/急救主题，处理剩余 3 将（详见 CHANGELOG.md F-1113）。

- 糜竺【资援】：AI 目标不再只认伤员；按已损体力、濒危、手牌空缺（≤2）综合评分，满血空手队友也会考虑；队友均满血且手牌充足时不硬交 13 点。
- 蒋琬-竞【尽瘁】：AI 按座位循环取下家，只有下家是敌人时在代价为 0 且体力≥2 时换位（压后敌人/给后续队友抢动）；下家是队友不换。
- 神赵云【龙魂】：双红转【杀】的伤害+1 绑定该【杀】牌 id——多目标每个目标均 +1，被闪避/无懈后不泄漏到下一张【杀】（旧实现第一次伤害后全局清零）。
- 断言：新增 `client/checks/engine/_checks-brawl-reply-2.ts`（6 条）并登记 manifest。
- 验证：`npx tsc --noEmit -p tsconfig.json`、新检查片 6/6、`npm run check -- _checks-ai` 3 片全过、`npm run check:regression` 通过、`npm run check:selfplay:fast` 20 局 failures=0、rejected=0、hashAgg=f7452bfe06d77359。

## 第十一批·防御/团队防御主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{caoang,luji,qinmi}.json` 内化「防御/团队防御」3 将（详见 CHANGELOG.md F-1114）。

- 曹昂【慷忾】：自己成为【杀】目标时只获得摸一张牌，不再进入选牌/把装备挪进手牌；AI 给队友优先交【闪】，无防具时优先防具。
- 秦宓【谏征】：移除错误的每回合限一次，同回合每次其他角色【杀】指定目标都可发动；AI 黑色杀直接确认，红色杀残血无闪不硬接。
- 陆绩【遗礼】：AI 血线健康（hp≥3）优先失去体力保自己的“橘”，残血（hp≤2）才移橘；目标优先橘最少的队友。
- 断言：新增 `client/checks/engine/_checks-brawl-defense-1.ts`（8 条）并登记 manifest。
- 验证：`npx tsc --noEmit -p tsconfig.json`、新检查片 8/8、`npm run check -- _checks-ai` 3 片全过、`npm run check:regression` 通过、`npm run check:selfplay:fast` 20 局 failures=0、rejected=0、hashAgg=f7452bfe06d77359。

## 第十二批·神赵云【龙魂】双牌机制补齐（2026-12-28）

对照 `generals.ts` 权威文本补齐【龙魂】「一至两张花色相同」的双牌分支（详见 CHANGELOG.md F-1115）。

- 双♣当【闪】：普通【杀】与【万箭齐发】响应入口均支持 `cardIds` 两张♣；打出后弃置当前回合角色一张牌（优先装备区、否则随机手牌）。
- 双♠当【无懈可击】：无懈窗口支持 `cardIds` 两张♠，结算后弃置当前回合角色一张牌。
- 双♥当【桃】：濒死求桃支持双♥回复 2 点（完杀取消/续跑同步保留两张牌）；主动双♥回复 2 点保留。
- 双♦当火【杀】：主动使用保持伤害 +1（绑定牌 id）；决斗/南蛮「打出」支持双♦但按文本不加伤害，仍弃当前回合角色一张牌。
- AI：双♣出闪、双♠无懈、濒死双♥求桃、主动双♥桃/双♦火杀均已报价或选择；UI 补齐三处双牌按钮/选牌面板。
- 断言：新增 `client/checks/engine/_checks-brawl-longhun.ts`（13 条）并登记 `checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、新检查片 13/13、`_checks-brawl-reply-2` 6/6、`npm run check -- brawl-longhun`、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=f7452bfe06d77359）均通过。
## 第十三批·防御/肉盾主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{caochong_jie,chunyuqiong_mou,huaman}.json` 内化「防御/肉盾」3 将（详见 CHANGELOG.md F-1116）。

- 界曹冲【称象】：凑 13 标记不再累加，固定为 +1，下一次最多亮 5 张；【仁心】AI 在目标/队友已有足够桃酒自救时不再白翻面。
- 谋淳于琼【顽抗】：AI 手里有【杀】才发动（回复体力+获得“抗”摸两张），无【杀】不硬开。
- 花鬘【嬉战】：AI 询问按血量与敌人爆发选择弃牌或失去体力；选牌按花色收益取舍（对敌优先♦斩杀/♥过牌、避♠送酒；对队友优先♠酒配合）。
- 断言：新增 `client/checks/engine/_checks-brawl-defense-2.ts`（8 条）并登记 `checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、新检查片 8/8、`npm run check -- brawl-defense-2`、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=171ce60382d29ab6）均通过。
## 乱斗池【剩墨】检查断言口径对齐（2026-12-28）

原 `_checks-brawl-active.ts` 在发出 `wangmingshan_zu_shengmo_pick` 后立即断言 `wm.shengmoRound === 1` 失败。核对 `generals.ts` 权威文本与 `wang-yang-zu-skills.ts`：`runShengmo` 仅在询问发起时校验轮次并用 pending 守卫防止重复询问，真正扣「每轮限一次」在选牌响应结算（含已选点数记录、获得牌与置 `shengmoRound`）；`markCentralCard` / `getCentralCards` 按 `centralTurn === turnSerial` 正常命中，候选包含 `sm-a`。判定为夹具断言时点过旧，不是引擎/本回合弃牌堆标记口径 bug。已把断言改为「询问候选含 `sm-a` + 响应选牌后牌移入手牌、弃牌堆移除且 `shengmoRound === 1`」，详见 CHANGELOG.md F-1117。

## 第十四批·防御/团队保护主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{caiwenji_jie,chengyu,yujin_mou}.json` 内化「防御/团队保护」3 将（详见 CHANGELOG.md F-1118）。

- 界蔡文姬【悲歌】/【曲终】：拥有【曲终】后所有悲歌判定均互换「其」与伤害来源（不再只限曲终那张【杀】）；悲歌代价与梅花来源弃牌均允许手牌或装备区牌。
- 界蔡文姬 AI：悲歌只在四种判定都利己时发动，残血不弃最后一张防御牌；断肠按击杀者牌数清空所有牌或拆技能。
- 谋于禁 AI：狭援残血且仅两张手牌时不弃光救队友；节钺交牌只给队友并优先交低保留价值牌；程昱设伏按己方残血/敌方残血选择伏【杀】/【闪】，贲育弃牌反伤不在不能留牌且不能击杀来源时弃光手牌。
- 断言：新增 `client/checks/engine/_checks-brawl-defense-3.ts`（20 条）并登记 `client/checks-manifest.json`；同步更新 `_checks-core.ts` 旧的曲终普通杀不互换断言。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-defense-3` 20/20、`_checks-core`、`_checks-shefu`、`_checks-brawl-active`、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=2e23bf88a3023cba）均通过。
## 龙魂双黑弃牌人工选牌与狭援代价选牌（2026-12-28）

按用户纠正，神赵云【龙魂】双牌转化后的「黑色牌，你弃置当前回合角色的一张牌」由同步自动代选改为 `askPickCard` 人工选牌（手牌+装备区合法、暗置手牌点牌背由引擎随机取一张、同阵营/自己手牌与装备逐张明选），AI 仍按策略选牌。覆盖双♣【闪】、双♠【无懈可击】、双♦决斗/南蛮响应等全部入口；双♠因无懈窗口未关闭时响应层拒绝选牌询问，待 `resolveNegateWindow` 结算后统一排入人工选牌（`NegateWindow.longhunDiscardPending`）。前端新增 `respond-skill-pick-card-longhun-discard.tsx`。

同期排查近期同类「自动挑牌」简化：谋于禁【狭援】原在确认后按点数自动弃两张手牌，已改为 `askPickCard` 人工选两张手牌（`yujin_mou_xiayuan_cost`），确认选中后再弃牌并补回护甲、记本轮已发动；AI 仍按保留价值最低策略选。断言新增/更新于 `_checks-brawl-longhun.ts`（15 条）、`_checks-brawl-defense-3.ts`（22 条）、`_checks-core.ts`，详见 CHANGELOG.md F-1119。验证：tsc、上述检查片、`check:regression`、`check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=2e23bf88a3023cba）通过。
## 第十五批·防御/肉盾主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{dengai,dongzhuo,luotong}.json` 内化「防御/肉盾」3 将（详见 CHANGELOG.md F-1120）。

- 界董卓【横征】AI：需至少能拿 2 张且其中含敌方区域牌才放弃摸牌；【酒色】新增主动报价，无真酒时取最低价值手牌或敌方女性装备当【酒】，不碰队友装备。
- 骆统【进谏】受伤 AI：残血或伤害数值达到当前体力（不减即濒死）时发动；界邓艾核对既有屯田/凿险/急袭 AI 已覆盖，未改。
- 断言：新增 `client/checks/engine/_checks-brawl-defense-4.ts`（6 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-defense-4` 6/6、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=2e23bf88a3023cba）通过。
## 龙魂双♦响应清理（2026-12-28）

按用户确认，【龙魂】双牌弃牌只限黑色牌。移除双♦在【决斗】/【南蛮入侵】响应打出后的 `beginLonghunDiscardPick` 调用：双♦仅保留响应打出合法的【杀】、不额外加伤害，不再弹弃牌选牌也不再弃当前回合角色牌；双♣【闪】/双♠【无懈可击】人工选牌与无懈窗口延迟逻辑不变。`_checks-brawl-longhun.ts` 的决斗/南蛮断言同步改为「不弹弃牌、不弃牌且续接正常」，tsc、相关检查片、`check:regression`、`check:selfplay:fast` 均通过（详见 CHANGELOG.md F-1121）。
## 第十六批·防御/肉盾主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{luyusheng,menghuo_jie,taoqian}.json` 内化「防御/肉盾」3 将（详见 CHANGELOG.md F-1122）。

- 陆郁生【润微】补 AI 应答：只帮己方受伤角色，手牌紧选摸牌、溢出选弃牌，敌方放弃；`luyusheng_runwei_pick` 补选牌 AI 弃最低保留价值手牌。
- 陶谦【揖让】补 AI 应答：只在有体力上限高于自己的队友时交出非基本牌，优先手牌少/上限高的队友，无合格队友放弃。
- 陆郁生【藏心】防伤改为只弃一张牌堆底红桃，不再弃光底三张里的全部红桃；界孟获【再起】核对既有 AI 口径一致未改。
- 断言：新增 `client/checks/engine/_checks-brawl-defense-5.ts`（7 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-defense-5` 7/7、`_checks-buzhi`、`_checks-brawl-state`、`_checks-brawl-longhun`、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=2e23bf88a3023cba）通过。
## 第十七批·防御/肉盾主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{wangai,wutugu,xiahoudun_mou}.json` 内化「防御/肉盾」3 将（详见 CHANGELOG.md F-1123）。

- 王皑【勤励】：结束阶段改为对所有存活王皑本人弹出 `wangai_qinli_end` 询问，确认后才弃“勤励”牌并对当前回合角色造成伤害；AI 仅敌方回合确认、自己/队友回合放弃。
- 兀突骨【悍勇】：补 AI 选项分支，残血/缺牌摸两张、健康且敌方残血选伤害+1，不背水。
- 谋夏侯惇【刚烈】/【清俭】核对既有 AI 分支已符合攻略，未改。
- 断言：新增 `client/checks/engine/_checks-brawl-defense-6.ts`（6 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-defense-6` 6/6、`_checks-core`、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=2e23bf88a3023cba）通过。
## 第十八批·防御/肉盾主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{zhangchunhua_jie,zhonghui_jie,zhoubuyi}.json` 内化「防御/肉盾」3 将（详见 CHANGELOG.md F-1125）。

- 周不疑【十计】合法声明牌名表过滤掉默认目标含自己的【桃园结义】【五谷丰登】，AI 声明优先级表同步移除这两项；其余界张春华/界钟会/周不疑 AI 分支核对已存在且符合攻略。
- 断言：新增 `client/checks/engine/_checks-brawl-defense-7.ts`（2 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-defense-7` 2/2、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=86626bcb0c3f1eb6）通过。
## 第十九批·防御/肉盾主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{zhoutai,zhuji_sp}.json` 内化「防御/肉盾」剩余两将（详见 CHANGELOG.md F-1126）。

- SP朱绩【事尊】补 AI 应答：目标全是敌人且有装备选 `extra`、无装备且体力≥2 选 `selfUse`；目标全是队友且体力≥2 选 `redirect`；混合目标或残血放弃；选牌 AI 按保留价值弃最低装备。
- SP朱绩【胆卫】补 AI 必确认；周泰【奋激】核对既有 AI 分支符合攻略。
- 顺带修复 `card-play.ts` 啖酪询问前 `requiredDodges` TDZ，恢复快速自对弈。
- 断言：新增 `client/checks/engine/_checks-brawl-defense-8.ts`（5 条）并登记 `client/checks-manifest.json`。
- 验证：`_checks-brawl-defense-8` 5/5、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=86626bcb0c3f1eb6）通过；tsc 暴露的并行杨修啖酪类型错误另行说明。
## 第二十批·防御/团队保护主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{caoren_mou,chengpu_shi,chengyu_sp}.json` 内化「防御/团队保护」3 将（详见 CHANGELOG.md F-1127）。

- 谋曹仁【解围】AI 修正为护甲充足继续叠甲、残血/缺牌才翻面；【据守】AI 合并装备与手牌按保留价值取至多两张废牌；【解围②】弃牌补 AI 最低价值选牌。
- 势程普【蔽扦】改为选定对象后必须人工选牌（`chengpu_shi_biqian_pick`），不再引擎自动弃末尾手牌；AI 改为保队友优先、自己富余可替队友弃牌，敌方仅高牌量溢出才扒牌。
- 势程普【督佐】补目标 AI，优先把火【杀】交给断杀的己方菜刀队友。
- SP程昱【设伏】/【贲育】核对既有 AI 分支符合攻略，未改。
- 断言：新增 `client/checks/engine/_checks-brawl-defense-9.ts`（7 条）并登记 `client/checks-manifest.json`；更新 `_checks-brawl-damage.ts` 蔽扦两条断言为人工选牌流程。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-defense-9` 7/7、`_checks-brawl-damage` 全部通过、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=2abc2d85d1258cbd）通过。
## 第二十一批·防御/团队保护主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{dongyun,liubei_shan,liuzhang_mou}.json` 内化「防御/团队保护」3 将（详见 CHANGELOG.md F-1129）。

- 董允【秉正】弃牌改为目标本人人工选牌（`dongyun_bingzheng_pick`），只从手牌中选，不再引擎自动拿第一张/装备牌；弃后统一结算“等于体力值→董允摸一张并交牌”。
- 闪刘备【积善】AI 增加 1 血必不发动；普通 1 伤且队友满血时保留防伤，只挡致命/关键伤害。
- 谋刘璋【仁善】AI 手牌不富余时保留闪/桃等防御牌；【据土】补选牌 AI（仅红色牌按保留价值最低弃）；舍宴核对既有实现未改。
- 断言：新增 `client/checks/engine/_checks-brawl-defense-10.ts`（7 条）并登记 `client/checks-manifest.json`；同步更新 `_checks-ai-b.ts` 秉正流程。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-defense-10` 7/7、`_checks-ai-b` 全部通过、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=14a1c78e11dadb5f）通过。
## 第二十二批·防御/团队保护主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{wolong_jie,yanghuiyu,zhanghe_shan}.json` 内化「防御/团队保护」3 将（详见 CHANGELOG.md F-1130）。

- 界卧龙诸葛【藏拙】记录选项补【无懈可击】并按攻略优先级收敛；补开局记录 AI（可重复记录、记满结束）；同阵营角色出的记录牌名不再自动无效，避免误伤队友。
- 羊徽瑜【劝封①】AI 自己体力≤2 时保留限定技用于濒死自救，仅对强技能尸体确认；【弘仪】AI 按敌方输出核心评分选目标，必要时退己方输出位。
- 闪张郃【先著】AI 候选覆盖手牌与装备区闲置装备，按保留价值最低转化，装备类型用过后不重复。
- 断言：新增 `client/checks/engine/_checks-brawl-defense-11.ts`（11 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-defense-11` 11/11、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=316482e9ada6b677）通过。
## 第二十三批·防御/团队保护主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{zhangjiao_shan,zhenji_shan,zhupeilan}.json` 内化「防御/团队保护」剩余 3 将（详见 CHANGELOG.md F-1131）。

- 朱佩兰补【辞虑】确认/选项目 AI（安全时优先获得锦囊、残血危急优先无效/防伤）与【痛悼】优先选自己重置技能。
- 闪张角【相濡】AI 计算本回合第几次发动及实际代价，第二次需弃两张且会打空手牌时不为救队友放弃。
- 闪甄姬补【称贤】主动报价与牌名 AI（优先无中生有/团队控制锦囊）。
- 断言：新增 `client/checks/engine/_checks-brawl-defense-12.ts`（9 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-defense-12` 9/9、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=030d6a9b6b78439a）通过。
## 第二十二批补充·用户答复落实（2026-12-28）

- 界卧龙诸葛【藏拙】：敌方使用记录牌名时改为弹出 `wolong_jie_cangzhuo_ask` 运行期确认窗口；同阵营仍跳过；确认才移去记录、摸一张并令此牌无效，拒绝则带 `__cangzhuoResume` 重入正常结算；AI 按关键锦囊/威胁己方/富余记录判断是否发动。
- 羊徽瑜【劝封①】：在现有粗略启发式上新增 `QUANFENG_WEAK_SKILL_IDS` / `quanfengUsefulSkills`，显式过滤崩坏、悲魂、止息等明显废技。
- 断言：`client/checks/engine/_checks-brawl-defense-11.ts` 扩至 17 条（藏拙弹窗/拒绝/确认/AI、劝封废技过滤），修复前新增项会失败。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-defense-11` 17/17、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=d2ec21c68c9e9dbd）通过。
## 第二十四批·菜刀/多刀主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{caiwenji_sp,caochun,caoxing}.json` 内化攻略（详见 CHANGELOG.md F-1133）。

- SP蔡文姬：陈情 AI 判定每轮一次与敌方濒死制衡条件，选目标优先带额外摸/弃收益的队友（孙尚香/步骘/诸葛瑾/凌统/邓艾/界夏侯惇等），选牌救己方凑四花色、救敌方刻意同花色避免四花色误救；默识 AI 残血/只剩防御不为普通杀打空，优先高效锦囊，复制杀针对仁王盾选红牌，目标按牌名区分。
- 曹纯：缮甲 AI 全关键牌且无装备才跳过；选牌优先弃装备、剩余只弃同一类非装备（避免混弃基本+锦囊）；虚拟杀优先补刀残血少牌敌人。
- 曹性：流矢 AI 修复 keepValue 尺度导致几乎不发动的问题，下家是敌人避开桃/闪/无懈/无中、下家是队友可送好牌，保留最后一张防御；目标优先叠同一名已叠层/手牌将超上限敌人；流矢②仅在敌方当前回合角色手牌将超上限时确认。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-1.ts`（21 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-1` 21/21、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=9cc635bdef6d2f3e）通过。
## 第二十五批·菜刀/多刀主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{caomao,caoyi,dongcheng}.json` 内化攻略（详见 CHANGELOG.md F-1134）。

- 曹髦：忿肆改为真实选目标窗口（候选含自己，满足体力不小于曹髦），AI 2 血未用决讨时主动选自己压血；潜龙只拿保留价值 ≥55 的牌，1 血未开决讨时把可用的杀/即时锦囊排到牌堆底末尾供决讨优先取用；选自己只受伤不触发反杀。
- 曹轶：蜜饴 AI 优先对有 1 血敌人的伤害，否则治疗 hp>1 的受伤队友（避免结束阶段反伤致死）；寅君仅对敌方残血目标确认，自己 ≤1 血时不为血厚有手牌敌人浪费次数；虚拟杀无来源符合文本。
- 董承：承诏目标只选不同阵营、残血优先的存活敌人，手牌少不强行拼点；拼点选牌避开闪/桃/无懈，改用大点废牌；手牌充足才确认。
- 修复了忿肆处理器迁入 `skill-hooks.ts` 时的循环 import（`registerHealHook` undefined）。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-2.ts`（15 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-2` 15/15、`_checks-core`、`_checks-spec-optional-28`、`_checks-brawl-state`、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=098c98660906d37c）通过。
## 第二十六批·菜刀/多刀主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{gaolan,gaoshun_jie,guanhai}.json` 内化攻略（详见 CHANGELOG.md F-1135）。

- 管亥：补齐【卸尾】“视为使用一张【闪】”的响应侧实现（【杀】与【万箭齐发】均可，两张手牌置为“饵”，前端新增响应按钮）；AI 选牌优先凑黑桃饵并至少留一张手牌，危机时自动以卸尾防御；【诱阙】AI 优先选对方手牌最多的敌人。
- 高览：【峻攻】AI 允许第一刀被闪掉后继续发动第二刀（按 X 递增代价与血量安全裁决），2 血无牌可弃时不再卖血；新增峻攻残血少牌目标 AI；【等力】维持纯收益确认。
- 界高顺：【陷阵】AI 优先拼有防具/范围外/残血核心，拼点避免交出闪/桃/无懈；拼点没赢后不再出牌送唯一目标两张牌；【禁酒】AI 把手牌里的【酒】作为点数 K 的【杀】打出。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-3.ts`（15 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-3` 15/15、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=9cc635bdef6d2f3e）通过。
## 第二十七批·菜刀/多刀主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{huatuo_sp,huzun,jiangwei_mou}.json` 内化攻略（详见 CHANGELOG.md F-1136）。

- SP华佗：灭害 AI 优先空手/少手牌（难闪）目标，显式保留闪/桃作素材排序末位，牌量富余或必中时主动发动。
- 胡遵：斩涛、安境由自动触发改为运行期“是否发动”确认窗口；安境新增至多 X 名已受伤角色的人工多选（AI 只选己方受伤角色、优先低体力不资敌）。
- 谋姜维：燃己两条件同时满足时可同时获得困奋与诈降并增加放弃项，AI 满血满牌不低收益觉醒；逐日允许放弃拼点，AI 手牌少不硬拼、低血线拼输选失去技能、拼点用大点牌避开关键防御、拼赢优先使用拼点牌。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-4.ts`（17 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-4` 17/17、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=fe255a9d840746fd）通过。
## 第二十八批·菜刀/多刀主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{lechen,lingcao,linglie}.json` 内化攻略（详见 CHANGELOG.md F-1137）。

- 乐綝：破锐 AI 只在有敌方候选且收益足够时确认，按敌方本回合失去牌数选目标；弃牌/交牌成本优先低价值牌、显式避开闪/桃/无懈。
- 凌操：独锋 AI 满血且装备栏未废时双执行，槽位按 +1马→宝物→-1马→防具→武器排序；低血线只废一个栏不失血。
- 凌烈：凝准 AI 优先选“移动场上的一张牌”，移动改为按阵营定向搬运（拆敌装备/搬己方判定给敌人/己方废栏转队友），无牌可搬才选攻击范围+1；狩虎目标按手牌少、体力低优先，可刷新名单含刚打过的目标，濒死摸牌改挂 `dyingEntry` 钩子以确保进入濒死瞬间发放且救活不丢；无次数限制标记逐张打上。
- 待确认疑点：凌烈【凝准】“移动场上的一张牌”当前仍是引擎自动按阵营挑选最优牌，没有人工作为选牌/选目标窗口；是否要补人工选择交互，留待集中汇总确认。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-5.ts`（15 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-5` 15/15、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=20c243ff7435e4cc）通过。
## 第二十九批·菜刀/多刀主题攻略内化（2026-12-28）

对照 docs/handbook/annotations/groups/{liubei_shen,liuyan,lvlingqi}.json 内化攻略（详见 CHANGELOG.md F-1138）。

- 神刘备：龙怒阳形态 AI 支持无距离火杀，远位敌人也能被指定；结营结束阶段优先横置未横置队友、藤甲队友降权，避免把敌人连进手牌上限/传导链。
- 刘焉：通绝 AI 只交给同阵营群势力角色，没有群队友时不向敌方送牌锁自己；图射 AI 优先先用掉最后一张基本牌再打锦囊；留牌倾向加权♦牌（立牧素材）与非装备锦囊。
- 吕玲绮：帼武 AI 确认窗口必发动（拿弃牌堆杀/无距离/多目标）；妆戎觉醒与神威无双已验证。
- 断言：新增 client/checks/engine/_checks-brawl-offense-6.ts（9 条）并登记 client/checks-manifest.json。
- 验证：
px tsc --noEmit -p tsconfig.json、_checks-brawl-offense-6 9/9、
pm run check:regression、
pm run check:selfplay:fast（20 局 failures=0、rejected=0、hashAgg=3ee1a24b9aaeceae）通过。
## 第三十批·菜刀/多刀主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{machao_sp,madai_xing,menghuo_mou}.json` 内化攻略（详见 CHANGELOG.md F-1139）。

- SP马超：誓仇 AI 按已损失体力铺满额外目标（不再是只多打一个），追击距离规则已由 RB_ZHUIJI 支持并在断言中锁定。
- 星马岱：隐锋二选一补 AI 分支（低血线选②回收伤害牌/减上限/触发陇骁，健康或敌方目标选①封回复）；决仇不再要求自己满血，按敌方净损失与残血优先判断。
- 谋孟获：击虚换牌 self 避开响应牌交低价值牌、foe 直接读目标手牌优先拿响应牌；决斗印牌数至多敌人数并挑空手敌人，不把队友拖进决斗。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-7.ts`（11 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-7` 11/11、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=e94c03a6fdb7d4af）通过。
## 第三十一批·菜刀/多刀主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{peixiu,qianzhao,taishici_jie}.json` 内化攻略（详见 CHANGELOG.md F-1140）。

- 裴秀：行图 AI 在排序与选杀阶段按点数链优先约数牌（摸牌）、倍数杀免次数；爵制弃牌剔除闪/桃/无懈，安全牌不足两张宁可放弃。
- 牵招：威抚弃牌避开闪/桃/无懈并优先与牌堆顶判定牌同类别以补摸一张，且先于关键牌发动；款塞补齐 AI 确认/多目标任选（新增 SKILL_CHOOSE_TARGET 人工与 AI 窗口）/目标交牌或回血/交牌选最差，满血挑手牌最多敌人、受伤优先队友。
- 界太史慈：天义 AI 需手里有杀才拼点，先拼点再出杀，优先手牌最少的敌人；拼点选牌多杀取最大杀（酣战②回收）、唯一杀保留、避开闪桃无懈；酣战①只对敌方手牌≥2发动；legal-actions 与 AI 候选同步支持天义赢后无距离，多目标可打到范围外敌人。
- 交互说明：款塞多目标时的「任选一名目标」新增人工选目标窗口（`qianzhao_kuansai_target`），AI 走同窗口的收益分支；未简化既有交互。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-8.ts`（18 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-8` 18/18、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=088c2db48d1c8ae4）通过。
## 第三十二批·菜刀/多刀主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{weiyan,wenchou_xing,wenqin}.json` 内化攻略（详见 CHANGELOG.md F-1141）。

- 魏延：狂骨 AI 通常摸牌找输出，仅 1 血濒死线或摸牌会溢出手牌上限才回血；奇谋需手里有输出牌且（输出牌≥2 或存在攻击范围外敌人）才发动，按集火目标距离与输出牌数计算失去体力，至少留 1 血安全线。
- 星文丑：连战补齐 AI 分支——集火空手/残血目标选额外结算一次，需压第二名脆弱敌人时选 `target:N` 分叉，敌方手牌多且自己无闪时放弃以免全落空被反打同名牌；未受伤双次命中摸两张沿用引擎既有实现。
- 文钦：犷骜成为他人【杀】额外目标仅偶数手牌确认（摸牌+令目标无效），奇数放弃；无效目标只选己方；偕举选人只选自己/队友（不选敌人白嫖出杀），每张虚拟【杀】由出杀者选敌方残血/手牌少目标。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-9.ts`（15 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-9` 15/15、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=a5f7454664f52619）通过。
## 第三十三批·菜刀/多刀主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{wenyang_sp,wufu,wujing}.json` 内化攻略（详见 CHANGELOG.md F-1142）。

- SP文鸯：覆阵补上无 options 确认分支（3 血以上或 2 血有桃才发动，残血不硬开）；秘密目标选残血/手牌少的敌人而不挑手牌最多赌空；多目标优先横置敌人。
- 伍孚：忠锷满血找敌方手牌最少对爆、残血找队友手牌最少稳摸牌；自己选项对敌选 2、对友选 1，对方选项跟随伍孚以拒绝额外执行；残血出牌报价直接找队友。
- 吴景：合击只对敌方目标接刀（队友不追刀）；选牌优先实体【杀】/【决斗】以拿非转化牌红牌收益。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-10.ts`（14 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-10` 14/14、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=5b575c3199a804ab）通过。
## 第三十四批·菜刀/多刀主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{xuyou_sp,yanrou,zhangfei_mou}.json` 内化攻略（详见 CHANGELOG.md F-1143）。

- SP许攸：轻袭统一报价口径（先压手牌较多的敌人，差额≤3 且成本≤150 才发）；烬灭改按手牌最多（牌差最大）优先的敌方核心。
- 阎柔：仇讨补 AI 分支（自用有备用牌确认强命不计次；被敌方杀指定且无闪/1血时弃其牌反制，有闪时正常闪）；襄戌新增是否发动的确认窗口，AI 伤害≥2 或己方濒死线才交出限定技，目标只给己方最残血线。
- 谋张飞：协击补 AI 分支——选队友（手牌最多优先），队友亮出全部牌凑高协力点数和、敌方只亮最低价值一张，额外目标只选敌方残血。
- 交互说明：阎柔【襄戌】在造成伤害后的结束阶段新增 `SKILL_ACTIVATE_CONFIRM|yanrou_xiangxu` 确认窗口（人工与 AI 共用），未简化原有选目标流程。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-11.ts`（13 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-11` 13/13、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=060b2045dc8a7227）通过。## 人工选牌口径整改（2026-12-28）

对照 `generals.ts` 改正“移动场上一张牌 / 弃置 / 获得”由引擎自动挑牌的简化（详见 CHANGELOG.md F-1144）。

- 凌烈【凝准】：选项 3 不再由 `moveOneFieldCard` 按阵营自动搬牌，改为「来源角色 → 去向角色 → 具体牌」三步人工窗口（复用 `movableFieldCards` / `applyFieldMove`），无合法牌时不提供选项 3；AI 来源优先拆敌方装备，去向拆敌给己方 / 己方判定贴敌方核心，选牌按价值/判定牌优先。
- 阎柔【仇讨】：确认后新增 `yanrou_choutao_pick`，由仇讨发动者选择弃置【杀】使用者哪张牌；AI 对敌方使用者拆价值最高牌，对自己/己方选最不值钱牌。
- SP蒋干【纵横】：获得牌改为 `jianggan_sp_zongheng_gain_card` 由蒋干选，随后按类别/花色/点数依次弹 `jianggan_sp_zongheng_discard`（可不弃）；AI 获得挑价值最高，弃敌方挑价值最高、友方不弃。
- 邓芝【素俭】：目标角色选定后新增 `dengzhi_sujian_discard` 由邓芝选目标手牌/装备至多等量张（可不弃）；AI 对敌方拆价值最高、友方不弃。
- 排查记录：朱绩【竭逐】已有 `SKILL_PICK_CARD|zhuji_jiezhu` 人工选牌（旧注释已过时），李异谢旌【斗阵】已走 `TRICK_TARGET_CARD_PICK` 人工选牌；其余既有技能中涉及隐藏手牌随机/唯一合法目标保留随机或自动（规则允许）。`_context-keys-check` 与 `_skill-id-check` 仍有其他并行会话遗留的未登记 id/key 报错，本批新增 id 已全部清除。
- 断言：新增 `client/checks/engine/_checks-brawl-manual-pick.ts`（25 条）并登记 `client/checks-manifest.json`；更新 offense-5 / offense-11 / jianggan-sp / skill-text 旧交互断言。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-manual-pick` 25/25、相关旧检查片、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=9cf5cd558672b1eb）通过。
## 第三十五批·人海/多点主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{zhangfei_sp,zhanghe_xing,zhangmancheng}.json` 内化攻略（详见 CHANGELOG.md F-1145）。

- SP张飞：暴喝确认后新增 `zhangfei_sp_baohe_pick` 人工选两张牌弃置窗口（手牌或装备均可，AI 优先影/低价值并保桃），虚势拒绝同一角色重复领牌；AI 暴喝在敌方多目标或目标残血/少手牌时确认，虚势会给空手队友造影。
- 星张郃：知略移动分支没有合法场上牌时不再空耗次数；AI 选牌优先搬己方判定区乐不思蜀，去向把己方判定贴敌方核心/拆敌装给自己或友方，杀目标按残血、少手牌选取。
- 张曼成：螽集确认后新增 `zhangmancheng_zhongji_pick` 人工选 X 张弃置窗口（AI 按收益确认、弃低价值牌）；掠城 AI 要求有杀且目标按残血/少手牌排序，回合结束反打仅敌方张曼成且手中有杀时发动。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-12.ts`（20 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-12` 20/20、`_checks-zhangfei-sp`、`_checks-skills-4b`、`_checks-brawl-state`、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=1fd3502703df3955）通过。
## 第三十六批·伏匿/附袭/暮锐主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{zhangren,zhangxiu_mou,zhangyi}.json` 内化攻略（详见 CHANGELOG.md F-1146）。

- 张任：伏匿攻击范围锁定为0；每轮开始改为逐个 `zhangren_funi_target` 人工选目标发【影】（可重复给同一角色）；影被置入弃牌堆后本回合使用牌无距离限制且不可响应；穿心改为结束阶段确认→`zhangren_chuanxin_pick` 人工选牌（手牌/装备）→`zhangren_chuanxin_target` 人工选目标，并按目标本回合回复体力值加伤；AI 确认、选牌、选目标与伏匿分配目标均内化。
- 谋张绣：附袭确认后改为 `mouzhangxiu_fuxi_give`/`mouzhangxiu_fuxi_discard` 人工选牌窗口；豪义获得后新增 `mouzhangxiu_haoyi_give` 逐张分配窗口；AI 敌方拆高价值牌、友方交低价值牌，豪义优先分给队友。
- 张翼：暮锐 AI 选牌优先能造成伤害的合法【杀】/伤害锦囊，规避攻击范围外的杀，残血才先吃桃；鏖刃 AI 使用基本牌结算后优先收回并计数（修复前默认放弃）。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-13.ts`（35 条）并登记 `client/checks-manifest.json`，同步修正 `_checks-brawl-state.ts` 旧附袭断言。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-13` 35/35、`_checks-brawl-state`、`_checks-brawl-offense-12`、`_checks-xunshu-zu`、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=ef1894b4034ed58c）通过。## 第三十七批·抚宁/秉纪、诈夺、龙胆/积著主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{zhaoyan_sp,zhaoyun,zhaoyun_mou}.json` 内化攻略（详见 CHANGELOG.md F-1147）。

- SP赵俨：抚宁 AI 在现有手牌可直接秉纪时先不发动，前两次正常发动，第三次仅在手牌卡单一花色且数量超过本次弃牌数时过牌换花色；抚宁弃牌先弃手牌最低价值牌、尽量保留装备；秉纪【杀】选目标与结算统一按攻击范围过滤（不再额外 `noRange`），与技能文本及选项列表一致。
- 赵云：诈夺 AI 至少要有两名可拿牌敌人且其中存在低决斗风险对象才发动，成对目标优先持牌更多的敌人，杀目标优先更脆者并尽量把无双/卖血反伤敌人安排为【杀】目标而非【决斗】发起者。
- 谋赵云：龙胆补基本牌框 AI 优先 `out:peach`；转化后框含【桃】时濒死响应支持【杀】/【闪】当【桃】救队友（含自救【酒】）并摸一张牌，UI 增加“龙胆（当桃）”人工确认按钮，求桃 AI 同步识别；积著补协力对象（最近下家队友）、亮牌（队友全亮/敌方一张最低价值）、伤害目标（敌方残血）、牌名（优先新牌名）AI；`jizhu_name` 只移动本次亮出的同名牌，不再卷走伙伴未亮出同名牌。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-14.ts`（22 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-14` 22/22、`_checks-coop-new-generals`、`_checks-brawl-longhun`、`_checks-skills-7`、`_checks-skills-4b`、`_checks-virtual-limits`、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=81ce942afa4fd9c5）通过。
## 第三十八批·竭逐/兼虑、倾袭、凌人/伏间主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{zhuji,caoxiu_jie,caoying}.json` 内化攻略（详见 CHANGELOG.md F-1148）。

- 朱绩：竭逐 AI 选目标只打敌人并按手牌少/残血优先；出牌报价要求弃牌数不超过敌人数；兼虑无敌人时放弃伤害，击杀后仅剩队友时重置计数。
- 界曹休：倾袭弃牌按攻击范围与目标手牌+装备总数取小，弃牌改为目标本人人工选牌（含装备区）；目标 AI 把装备计入可拆牌数。
- 曹婴：凌人多目标时新增人工选目标窗口，再开始三项猜测；猜牌 AI 使用伏间看过的手牌明牌信息，目标 AI 优先明牌/残血敌人。
- 交互说明：未简化人工选牌/选目标窗口；单一合法目标保留自动。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-15.ts`（18 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-15` 18/18、`_checks-brawl-offense-14`、`_checks-skills-4b`、`_checks-core`、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=236928537dd7aa25）通过。
## 第三十九批·剿狄/保京、威势/倨傲、竭缘/焚心主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{gongsunzan_mou,guanyu_mou,lingju}.json` 与权威文本内化攻略（详见 CHANGELOG.md F-1149）。

- 谋公孙瓒：修正剿狄“不大于→伤害+1+获得手牌 / 不小于→弃牌+额外目标”的分支配对与挂起时机；保京目标/方向 AI 与剿狄额外目标、弃牌/拿牌选牌 AI 补齐。
- 谋关羽：威势①弃半数手牌改为发动者本人人工选牌，AI 避免弃空桃/闪/无懈；倨傲选项/目标/弃牌 AI 补齐，不误选队友、不空开。
- 灵雎：竭缘 AI 按目标体力与斩杀线决定加伤/摸牌、濒死风险决定减伤/摸牌，并保留关键响应牌；焚心确认 AI 补为直接发动。
- 交互说明：威势①弃牌不再由引擎自动挑，改为人工选牌窗口；其余人工选牌/选目标窗口保持不变。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-16.ts`（21 条）并登记 `client/checks-manifest.json`；同步 `_checks-five-new-generals.ts` 威势旧断言。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-16` 21/21、`_checks-brawl-offense-15`、`_checks-five-new-generals`、`_checks-core`、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=4e580617ab5df4b1）通过；`_checks-engine-rules` 仍有 5 项既有慷忾/忠义失败，与本批无关。
## 第四十批·恪守/筑围、壮誓/饮战、裸衣主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{lukang,weiyan_shi,xuchu_jie}.json` 与权威文本内化攻略（详见 CHANGELOG.md F-1150）。

- 陆抗：恪守 AI 仅在致命伤害或造成伤害可斩杀时发动，凑不出同色对不发动，优先拆低价值同色牌、致命时可弃含桃对保命；筑围获得判定牌确认，后续杀上限/手牌上限增益仅给己方当前回合角色确认，敌方回合放弃。
- 势魏延：壮誓弃牌选项看是否有两张安全废牌，掉血选项看是否有多次杀需求；新增壮誓选牌 AI 只弃非桃/闪/无懈废牌；饮战拆牌 AI 修正为优先拿目标最高保留价值牌，杀目标评分叠加“体力/牌数不大于自己”偏好。
- 界许褚：裸衣 AI 改为按牌堆顶实际亮牌判断能否拿到至少两张且有攻击组件、能打到敌人；空白装备栏为 0 时不再弹出裸衣，直接正常摸牌。
- 交互说明：未简化人工选牌/选目标/响应窗口；本批仅补齐 AI 决策与裸衣触发边界。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-17.ts`（23 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-17` 23/23、`_checks-brawl-offense-16`、`_checks-five-new-generals`、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=81f0299e3a727349）通过。
## 第四十一批·威风、龙吟、透髓主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{zhangliao_xing,guanping_sp,chengji}.json` 与权威文本内化攻略（详见 CHANGELOG.md F-1151）。

- 星张辽：威风确认仅在有敌方目标时发动；阳面目标 AI 只给敌方目标挂下次伤害+1（多选全选敌人），阴面目标 AI 优先偷敌方牌最少的目标，不选队友。
- SP关平：补龙吟确认与弃牌 AI——只帮自己/队友，红杀有非关键牌且手牌≥2 时发动，黑杀必须有后续【杀】且未装连弩；弃牌先避桃/闪/无懈，再优先同色牌拿团队摸牌。
- 成济：透髓 AI 素材改为避开桃/闪/无懈的冗余手牌或装备，并按目标手牌量决定置底张数，手牌紧张时不硬拆防御牌。
- 交互说明：未简化人工选牌/选目标/响应窗口；龙吟弃牌仍由发动者人工选牌，威风选目标保持窗口。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-18.ts`（14 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-18` 14/14、`_checks-b22`、`_checks-skills-4`、`_checks-skills-4b`、`npm run check:regression`、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、hashAgg=32ae534e11f5ef1b）通过。
## 第四十二批·狂战、烈弓、鸱张/断鞅主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{dianwei_mou,huangzhong_jie,huangzu}.json` 与权威文本内化攻略（详见 CHANGELOG.md F-1152）。

- 谋典韦：狂战 AI 报价改为随手牌缺口升高（越空越值得先开），且只在有手牌的敌人存在时发动；目标 AI 优先手牌薄的敌人、残血次之，跳过本回合已赢过的对手，不把队友当拼点对象。
- 界黄忠：烈弓目标评分叠加「出杀后手牌数≥目标→强命」「体力≤目标→伤害+1」；酒杀命中率把烈弓强命计入（先喝酒再出杀少两张手牌）。
- 黄祖：鸱张补齐合法目标层/结算层的伤害牌无距离限制；断鞅阶段结束改为人工选目标（AI 选敌人，不误伤队友），仅在实际造成伤害后询问重铸，重铸覆盖判定区；决斗/南蛮打出的【杀】与重铸失去的【杀】也进入断鞅记录；鸱张选牌 AI 按牌型颜色弃安全牌并避开桃/闪/无懈，断鞅重铸 AI 对队友优先兵乐、对敌人只拆高价值装备。
- 交互说明：断鞅阶段结束使用【杀】保留人工选目标窗口（AI 另一支），鸱张仍由黄祖本人人工选牌；未简化人工选牌/选目标/响应窗口。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-19.ts`（16 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-19` 16/16、`_checks-brawl-card`、`_checks-brawl-hand`、`_checks-brawl-offense-17`、`_checks-brawl-offense-18`、`npm run check:regression`（exit 0）、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、maxSteps=515、hashAgg=32ae534e11f5ef1b）通过。
## 第四十二批疑点落实·断鞅物理暂存 / 烈弓多目标 / 手工选牌（2026-12-28）

对照作者对第四十二批疑点的答复落实（详见 CHANGELOG.md F-1153）。

- 黄祖断鞅：失去的【杀】从弃牌堆物理移出并完整暂存到武将牌（`duanyangCards`），阶段结束使用暂存的实体牌，放弃则送回弃牌堆；不再只靠弃牌堆 id 记录。
- 界黄忠烈弓②：加伤标记改为按目标列表 `liegongBonusTargets` 记录并逐目标消耗，多目标【杀】后一个目标不再覆盖前一个。
- 星张辽威风·阴、赵云诈夺：获得牌改为人工选牌窗口（AI 按保留价值优先），诈夺两名目标依次选牌后再选承受【杀】目标。
- 徐盛破军：回合结束还“军”改为人工选牌窗口（AI 低价值优先交回），选择完成后继续回合收尾；整给/整留直接结算。
- 谋典韦狂战：确认现有实现为逐次拼点、每次拼点后立即结算【杀】，保持不改。
- 谋张绣附袭：核对现有实现已使用人工选牌与 AI（敌方拆高价值、己方选低价值），无需改动；张任伏匿保持逐个目标人工选、可重复获得的理解。
- 交互说明：未简化人工选牌/选目标窗口；新增选牌 AI 与窗口均登记断言。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-20.ts`（16 条）并登记 `client/checks-manifest.json`；同步 `_checks-brawl-offense-19.ts` 两条断鞅断言。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-20` 16/16、`_checks-brawl-offense-19`、`_checks-brawl-offense-18`、`_checks-brawl-manual-pick`、`_checks-brawl-card`、`_checks-brawl-hand`、`npm run check:regression`（exit 0）、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、maxSteps=515、hashAgg=d45d3301e70b5035）通过。
## 第四十三批·玄注、利驭、潜袭主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{lukai,lvbu_mou,madai}.json` 与权威文本内化攻略（详见 CHANGELOG.md F-1154）。

- 陆凯：玄注 AI 置牌装备优先（可移去所有玄注摸等量）、无装备才最低价值手牌，手牌 0 但有装备仍报价；封堵「打出」窗口发动玄注（决斗/南蛮打【杀】、万箭打【闪】均拒），仅保留使用基本牌的响应。
- 谋吕布：利驭确认 AI 有装备区牌或可击杀才发动、选牌先装备再最高价值手牌；无双②按目标记录已响应的【杀】/【决斗】牌 id，对方使用/打出过【杀】或【闪】时不再 +1（含无双①只出一张闪的情况）。
- 界马岱：潜袭确认 AI 去掉牌堆非空错误条件、按是否有伤害牌决策；选牌改读 `candidateCardIds` 并按 AOE/杀/决斗/颜色评分。
- 交互说明：未简化人工选牌/选目标/响应窗口；玄注封堵“打出”属于按权威文本收紧合法性。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-21.ts`（17 条）并登记 `client/checks-manifest.json`；同步 `_checks-skills-4.ts` 玄注旧断言。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-21` 17/17、`_checks-skills-4`、`_checks-brawl-offense-20`、`npm run check:regression`（exit 0）、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、maxSteps=515、hashAgg=e00a401ef175ae35）通过。

## 第四十四批·秘会/死志、天妒/遗计、驱虎/节命主题攻略内化（2026-12-28）

对照 `docs/handbook/annotations/groups/{diaochan_sp,guojia_mou,xunyu}.json` 与权威文本内化攻略（详见 CHANGELOG.md F-1155）。

- SP貂蝉：秘会选项/目标、死志确认/拼点/目标 AI 补齐（敌方秘会拿摸牌/出牌/结束、把弃牌留给敌人；队友秘会取给队友摸牌/出牌/弃牌；死志 2 血以上且有红大点或手牌≥2 才发动，拼点优先红色大点）。
- 谋郭嘉：天妒确认/弃牌/锦囊/目标 AI 补齐（至少保留两张非保命牌；偷>拆>摸2>决斗；1 血有风险无桃放弃天妒阴）；遗计分牌自身至少留一张防御牌。
- 界荀彧：驱虎对象/拼点 AI 与节命选项/目标 AI 补齐（节命比较两选项收益，平收益优先 mode1）。
- 交互说明：未简化人工选牌/选目标/响应窗口；均为 AI 分支补充。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-22.ts`（19 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-22` 19/19、`_checks-guojia-mou`、`_checks-core`、`_checks-ai-legality`、`npm run check:regression`（exit 0）、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、maxSteps=515、hashAgg=c9dae98fbe8f4fb2）通过。
## 第四十五批·化萍/沙舞、礼赂/翊正、晖云主题攻略内化（2026-12-29）

对照 `docs/handbook/annotations/groups/{laiyinger,caosong,huban}.json` 与权威文本内化攻略（详见 CHANGELOG.md F-1156）。

- 来莺儿：化萍自死人工选继承人（阵亡者本人可响应）；沙舞弃两张手牌走人工选牌窗口，多目标逐个询问；补齐化萍/沙舞 AI。
- 曹嵩：礼赂改为先人工选受牌对象、再人工选至少一张手牌；补齐礼赂确认/目标/选牌 AI 与翊正目标选择 AI。
- 胡班：晖云支持装备区牌当【火攻】；闪/无懈不可作为展示牌直接使用；目标使用【杀】/单体锦囊改为使用者本人人工选目标窗口；补齐选项/使用/报价 AI。
- 交互说明：未将人工选牌/选目标窗口简化为引擎自动；AI 分支逐项补齐。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-23.ts`（21 条）并登记 `client/checks-manifest.json`；同步更新 `_checks-brawl-state.ts` 旧礼赂断言。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-23` 21/21、`_checks-brawl-state`、`_checks-ai-legality`、`_checks-brawl-manual-pick`、`_checks-brawl-offense-22`、`npm run check:regression`（exit 0）、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、maxSteps=515、hashAgg=155e6fc99b4b08d8）通过。
## 第四十六批·抚蛮、催进、先辅/筹策主题攻略内化（2026-12-29）

对照 `docs/handbook/annotations/groups/{mazhong,yuejiu,xizhicai}.json` 与权威文本内化攻略（详见 CHANGELOG.md F-1157）。

- 马忠：抚蛮报价优先非防御素材与有杀的菜刀队友，避开桃/闪/无懈；新增 `mazhong_fuman_use` 目标 AI（只打敌人，优先残血，无敌人放弃）。
- 乐就：催进确认 AI 区分队友/敌方与自身是否为目标，队友只跟非防御牌、敌方打自己且有闪+废牌才发动；新增 `lejiu_cuijin_pick` 选牌 AI 保留桃/闪/无懈。
- 戏志才：先辅 AI 选己方核心；筹策红优先先辅目标摸两张；判黑优先敌方延时锦囊/装备/手牌，自己最后。
- 交互说明：未简化人工选牌/选目标窗口；均为 AI 分支补充。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-24.ts`（12 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-24` 12/12、`_checks-brawl-state`、`_checks-ai-legality`、`_checks-brawl-manual-pick`、`_checks-brawl-offense-23`、`npm run check:regression`（exit 0）、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、maxSteps=515、hashAgg=dfd5c950b197eae2）通过。
## 第四十七批·龙吟/竭勇、当先/伏枥、放权/享乐主题攻略内化（2026-12-29）

对照 `docs/handbook/annotations/groups/{guanping_jie,liaohua,liushan_jie}.json` 与权威文本内化攻略（详见 CHANGELOG.md F-1158）。

- 界关平：龙吟确认保留最后一张红牌给竭勇、只弃非防御废牌；新增龙吟弃牌 AI 避开桃/闪/无懈与最后红牌。
- 廖化：当先低血线改选不相邻阶段保血；伏枥优先找手牌多且持有更多杀/闪的队友交换，并只在换完能对敌决斗时加分。
- 界刘禅：新增放权跳过确认 AI，放权目标优先能出杀/用锦囊的爆发队友；新增享乐弃牌 AI（敌方刘禅有废基本牌才弃，只有桃/闪则让杀无效）。
- 交互说明：未简化人工选牌/选目标窗口；均为 AI 分支补充。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-25.ts`（11 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-25` 11/11、`_checks-brawl-state`、`_checks-ai-legality`、`_checks-brawl-manual-pick`、`_checks-brawl-offense-24`、`npm run check:regression`（exit 0）、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、maxSteps=515、hashAgg=efdf74ea009ffaa6）通过。
## 第四十八批·遁世、观微主题攻略内化（2026-12-29）

对照 `docs/handbook/annotations/groups/{guanning,panjun}.json` 与权威文本内化攻略（详见 CHANGELOG.md F-1159）。

- 管宁：遁世视为使用【杀】改为管宁本人人工选目标窗口；补齐选项 AI（低血桃 > 有敌杀 > 补闪 > 酒）与防伤选项 AI（队友打敌不防止选 23，敌打队友选 13/12）；目标 AI 只打敌人、无敌人放弃。
- 潘濬：观微只对队友发动、敌方回合不发动；手里只有桃/闪或关键装备时不发动；新增选牌 AI 优先弃非防御废牌，无安全牌放弃。
- 交互说明：未简化人工选牌/选目标窗口；管宁【杀】目标从引擎自动改为人工窗口。
- 范围疑点：管宁遁世选项 1 的“三选一”技能选择仍为引擎自动取首个未拥有技能，待集中确认后再处理。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-26.ts`（10 条）并登记 `client/checks-manifest.json`。
- 验证：`npx tsc --noEmit -p tsconfig.json`、`_checks-brawl-offense-26` 10/10、`_checks-brawl-state`、`_checks-ai-legality`、`_checks-brawl-manual-pick`、`_checks-brawl-offense-25`、`npm run check:regression`（exit 0）、`npm run check:selfplay:fast`（20 局 failures=0、rejected=0、maxSteps=515、hashAgg=efdf74ea009ffaa6）通过。
### 补充修整：管宁遁世选项 1 三选一人工窗口（2026-12-29，详见 CHANGELOG.md F-1160）

- 管宁：遁世选项 1 改为弹出 `guanning_dunshi_grant_skill` 人工三选一窗口（三个未拥有的仁义礼智信技能），由管宁本人选择后才授予伤害来源；AI 对队友优先强发动/防御技，对敌方选收益最低技能。
- 交互说明：未简化人工选择；补 4 条断言（`_checks-brawl-offense-26.ts` 14/14）。
- 验证：主源码 tsc 无错误；相关检查通过；`check:regression` exit 0；`check:selfplay:fast` failures=0、rejected=0、hashAgg=0967c8871989b213。
### 第四十九批（2026-12-29，详见 CHANGELOG.md F-1161）

- 刘永【诛佞】：诛佞交给己方队友的非防御牌（优先已拿过“义”的队友/手牌多者），伤害仍给敌人，只有桃/闪等防御牌时不发动。
- 张星彩【枪舞】：枪舞先筛非防御牌（不给桃/闪/无懈），无安全牌或没有可受益【杀】时不报价。
- 李肃【馈珠】：馈珠选项优先移珠泄压，只有存在 1 血敌人可补刀时才选伤害。
- 断言：新增 `_checks-brawl-offense-27.ts` 5 条并登记 `checks-manifest.json`。
- 验证：相关检查通过；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、hashAgg=0edc087f89e0aba9。
### 第五十批（2026-12-29，详见 CHANGELOG.md F-1162）

- 吴懿【奔袭/识变】：AI 必发动奔袭并按覆盖敌人数选角，识变必摸牌且只复制打向敌人的牌。
- 神吕布【无谋/无前/神愤】：无真杀时普通锦囊转杀，南蛮/万箭多目标输出；攒神愤途中只对带防具/可补刀目标开无前；神愤收益纳入敌方残血加权。
- 闪孙坚【平讨】：目标选交牌后改为人工选牌窗口（`sunjian_shan_pingtao_give`），AI 对敌交废牌、对队友递关键牌；第二选项虚拟杀恢复受本回合【杀】次数限制，AI 出杀次数用尽后不再报价平讨。
- 断言：新增 `_checks-brawl-offense-28.ts` 15 条并登记 `checks-manifest.json`。
- 验证：相关检查通过；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、hashAgg=ecab605f01b0f545。
### 第五十一批（2026-12-29，详见 CHANGELOG.md F-1163）

- 卞玥【庇族/无胁】：庇族 AI 改为同手牌数队友多于敌方才发动；无胁目标按威胁评分选敌方菜刀/强命。
- 界周妃【良姻/箜声】：良姻②改为人工选牌窗口并由被指定角色自选弃牌；AI 只给手牌更多的队友摸牌、只压手牌更少的敌人；箜声确认/选牌/结束使用 AI 从当前回合角色区域取牌并优先高价值牌。
- 断言：新增 `_checks-brawl-offense-29.ts` 11 条并登记 `checks-manifest.json`。
- 验证：相关检查通过；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、hashAgg=8a076c47cd06ba97。
### 第五十二批（2026-12-29，详见 CHANGELOG.md F-1164）

- 数曹冲【仁心】：补显式确认 AI（只救己方）与选牌 AI（手牌装备优先、保防具）。
- 星徐晃【治严】：手牌超体力值时先把差额交给最缺牌队友，补至上限只作兜底。
- 界朱然【胆守】：④不对敌人送牌、队友少手牌可补；③非斩杀手牌不足3张不硬开；报价与选项 AI 预判对齐，修复自对弈死循环。
- 断言：新增 `_checks-brawl-offense-30.ts` 10 条并登记 `checks-manifest.json`。
- 验证：相关检查通过；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、hashAgg=4e7f538890483238。
### 第五十三批（2026-12-29，详见 CHANGELOG.md F-1165）

- 界伏皇后【惴恐】：确认 AI 改为血线安全可小拼、1 血只在稳赢时拼；【求援】目标按手牌数与同类别不同名牌评分选敌方。
- 蒋钦【尚义】：目标评分优先握有关键牌的敌人；拿牌 AI 按桃/连弩/防具/关键锦囊/伤害锦囊/闪优先级选牌。
- 断言：新增 `_checks-brawl-offense-31.ts` 5 条并登记 `checks-manifest.json`。
- 验证：相关检查通过；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、hashAgg=520fc531cc9db0bf。
### 第五十四批（2026-12-29，详见 CHANGELOG.md F-1166）

- 势陈群【定品】：AI 选己方手牌最少的候选补牌，只有敌方候选时放弃。
- 蒯良蒯越【荐降】：只有敌方手牌最少时不发动；有己方并列最少时发动并优先选低血队友。
- 蒯良蒯越【审时】：阳阶段按 5-X 枚举最优人数补牌；阴阶段避开并列最多者保证造成 1 点伤害。
- 断言：新增 `_checks-brawl-offense-32.ts` 7 条并登记 `checks-manifest.json`。
- 验证：相关检查通过；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=595、hashAgg=a937ca296ced0d29。
### 第五十五批（2026-12-29，详见 CHANGELOG.md F-1167）

- 界张松【强识】：目标按同类别手牌匹配评分选择，展示牌选自己同类别最多者；【献图】按队友伤害牌潜力决定交牌数量，交牌优先伤害牌。
- 界郝昭【镇骨】：确认改问郝昭本人并记录被镇骨目标，摸/弃牌作用到目标；AI 对敌选弃牌、对己选摸牌，目标按收益筛选。【整备】新增受伤弃牌、未受伤失技能与留防御牌 AI。
- 断言：新增 `_checks-brawl-offense-33.ts` 16 条并登记 `checks-manifest.json`。
- 验证：相关检查通过；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=595、hashAgg=5774db4a1519c57a。
### 第五十六批（2026-12-29，详见 CHANGELOG.md F-1168）

- 沙摩柯【蒺藜】：当前范围触发点未到时先出冗余牌、延后顶武器，避免提前改范围丢摸牌。
- 辛宪英【才鉴】：补主动报价（选有手牌且手牌最多的敌人）；【诫节】补主动报价与目标评分（敌方威胁 `deal`、己方残血 `take`）。
- 断言：新增 `_checks-brawl-offense-34.ts` 8 条并登记 `checks-manifest.json`。
- 验证：相关检查通过；`check:regression` exit 0（补跑）；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=595、hashAgg=5774db4a1519c57a。
### 第五十七批（2026-12-29，详见 CHANGELOG.md F-1169）

- 神吕布【无谋】：有真杀时群体锦囊转杀仍参与候选比较，南蛮/万箭转杀按多目标敌人数量加权。
- 神吕布【无前/神愤】：无前只对防具目标优先并给杀加断防权重；神愤己方损失排除自身。
- 闪孙坚【平讨/绝烈】：平讨目标按手牌/闪数评分并新增给队友关键牌（酒/连弩/延时）；绝烈确认按目标空区只弃 1 张、否则按牌型与防御保留评分，目标选牌争取不低于对方牌型。
- 交互说明：未简化人工选牌/选目标窗口；平讨/绝烈均保留人工窗口，由 AI 分支决策。
- 断言：新增 `_checks-brawl-offense-35.ts` 8 条并登记 `checks-manifest.json`。
- 验证：相关检查通过；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=595、hashAgg=d2c673d127a0ba0c。
### 第五十八批（2026-12-29，详见 CHANGELOG.md F-1170）

- 王荣【丰姿/赋颂】：丰姿确认按牌种收益评分、不耗最后防御，选牌优先废牌；赋颂只传高上限己方队友，优先爆发位并对其选丰姿。
- 李丰【屯储/输粮】：屯储有废牌或溢出才发动，选牌存废留桃闪且不空手；输粮两段只补给己方，不资敌。
- 交互说明：未简化人工选牌/选目标窗口；均为 AI 分支补充。
- 断言：新增 `_checks-brawl-offense-36.ts` 12 条并登记 `checks-manifest.json`。
- 验证：相关检查通过；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=595、hashAgg=72577595cbfcdff3（`batch60-*`，与第五十九批同树）。

### 第五十九批（2026-12-29，详见 CHANGELOG.md F-1171）

- 谋吕布【无双②/利驭】：无双②在决斗期望与杀目标评分中体现“对方无杀/闪时 +1”；利驭决斗目标由受伤角色选自己的敌人，避免替谋吕布挑队友。
- SP曹髦【助势】：只让己方主公摸牌，不给敌方主公发动。
- 交互说明：未简化人工选牌/选目标窗口；利驭决斗目标窗口保留，由 AI 按受伤角色阵营决策。
- 断言：新增 `_checks-brawl-offense-37.ts` 8 条并登记 `checks-manifest.json`。
- 验证：相关检查通过；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=595、hashAgg=72577595cbfcdff3（`batch60-*`）。
### 第六十批（2026-12-29，详见 CHANGELOG.md F-1172）

- 桓阶【清政/谏立】：清政按残血回复、手牌 1 摸牌、空装备补装备；谏立可报价两次并附带废牌凑手牌 1 触发清政。
- 胡烈【传舆/倚投】：传舆确认/选牌/目标/结束均由 AI 分支决策，素材优先杀/高质量锦囊并只传己方；倚投只交给己方爆发位。
- 交互说明：未简化人工选牌/选目标窗口；胡烈传舆的选牌与目标、倚投确认均保留人工窗口，由 AI 分支决策。
- 断言：新增 `_checks-brawl-offense-38.ts` 15 条并登记 `checks-manifest.json`。
- 验证：相关检查通过；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=595、hashAgg=507b74e15b42f6ee。
### 第六十一批（2026-12-29，详见 CHANGELOG.md F-1173）

- 势桓阶【共谋】：选人分支按空手/有手牌区分，有手牌时只在换牌收益或补防御收益足够时发动，否则放弃。
- 闪朱儁【分敌】：确认仅选敌方；展示牌优先非响应废牌以封住目标响应并抢高价值牌。
- 交互说明：未简化人工选牌/选目标窗口；共谋目标、分敌确认与选牌窗口保留，由 AI 分支决策。
- 断言：新增 `_checks-brawl-offense-39.ts` 7 条并登记 `checks-manifest.json`。
- 验证：相关检查通过；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=595、hashAgg=25bc763a9809d900。
### 第六十二批（2026-12-29，详见 CHANGELOG.md F-1174）

- 陈登【周旋】：手牌≥2 且有非桃/闪废牌才报价，优先弃废牌不交光；记录优先【闪】。
- SP陈登【望族/营说/扶援】：望族仅高伤/致死才弃牌并优先弃废牌；营说只在攻击范围内有敌人且有废牌可交时报价，目标只选敌人、给废牌/先交废牌、残血择交牌；扶援只助己方。
- 交互说明：未简化人工选牌/选目标/选项窗口；相关窗口保留，由 AI 分支决策。
- 断言：新增 `_checks-brawl-offense-40.ts` 13 条并登记 `checks-manifest.json`。
- 验证：相关检查通过；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=595、hashAgg=1b11c5a0107c35e6。
### 第六十三批（2026-12-29，详见 CHANGELOG.md F-1175）

- 谋张绣【附袭/豪义】：附袭按目标阵营选交牌或弃牌贴杀；豪义回收伤害牌并优先分配给己方输出位，无队友则留己。
- 界满宠【峻刑/御策】：峻刑只弃 1 张废牌逼对方选择，受术者按血线选弃牌或翻面；御策确认与受术者弃牌/回血按敌我及牌价值取舍。
- 交互说明：未简化人工选牌/选目标/选项窗口；相关窗口保留，由 AI 分支决策。
- 断言：新增 `_checks-brawl-offense-41.ts` 13 条并登记 `checks-manifest.json`。
- 验证：相关检查通过；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=456、hashAgg=502b18ec50a988c3。
### 第六十四批（2026-12-29，详见 CHANGELOG.md F-1176）

- 用户拍板四项落地：辛宪英才鉴补隐藏牌候选（对方不猜、主方循环猜至中）；陈登周旋改为逐张任意分配窗口并加分配 AI；李丰屯储防御牌溢出确认存粮并补断言；闪孙坚平讨多目标真正计入【杀】目标上限并在使用后消耗，修正旧断言为人工选交哪张牌。
- 交互说明：未简化人工选牌/选目标/选项窗口；相关窗口保留，由 AI 分支决策。
- 断言：新增 `_checks-brawl-offense-42.ts` 12 条并登记 `checks-manifest.json`，更新 `_checks-skills-4b.ts`。
- 验证：tsc 无新错；`_checks-skills-4b.ts` 全过；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=456、hashAgg=71052753bc38096e。
### 第六十五批（2026-12-29，详见 CHANGELOG.md F-1177）

- 界刘封【陷嗣/侵凌】：陷嗣无敌方目标不空发、目标优先拆敌方关键装备；侵凌弃非防御废牌/冗余装备，不交桃闪无懈。
- 界张郃【巧变】：行动阶段也会为移走队友判定区延时锦囊而跳过；挪牌来源/去向/选牌按“队友判定牌→敌方、敌方装备→己方”方向处理，不张冠李戴。
- 交互说明：未简化人工选牌/选目标/选项窗口；相关窗口保留，由 AI 分支决策。
- 断言：新增 `_checks-brawl-offense-43.ts` 10 条并登记 `checks-manifest.json`。
- 验证：tsc 无新错；相邻检查通过；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=456、hashAgg=78f58458d4835efa。
### 第六十六批（2026-12-29，详见 CHANGELOG.md F-1178）

- 界鲁肃【好施】：摸 2 后仍不超 5 张直接发动；会超 5 张时只有全场手牌最少者里有队友才发动，手牌最少者是敌人时放弃，不白送一半手牌。
- 界鲁肃【缔盟】：只拿非桃/非闪/非无懈废牌作换牌代价，手里只剩防御牌时不报价。
- 曹叡【明鉴】：目标只选己方队友，按杀/伤害锦囊、武器与手牌溢出综合评分，优先交给能转化输出的核心。
- 交互说明：未简化人工选牌/选目标/选项窗口；相关窗口保留，由 AI 分支决策。
- 附加修复：拆分 `liuhong-tuxing-notify.ts` 解除并行改动引入的 base 循环导入，使全量检查恢复可启动。
- 断言：新增 `_checks-brawl-offense-44.ts` 8 条并登记 `checks-manifest.json`。
- 验证：tsc 无新错；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=454、hashAgg=c0d3676098b43bc8。
### 第六十七批（2026-12-29，详见 CHANGELOG.md F-1179）

- SP陈群【定品】：素材类别补齐本回合使用/弃置限制（弃置走 `registerCardLostHook` 记录），AI 目标改为优先受伤队友、其次仅在自身翻面且受伤时选自己，不再给受伤敌人补牌。
- 界韩浩史涣【慎断】：无敌方合法目标且判定区已有同名兵粮时不空转化；目标优先判定区无同名兵粮且手牌多者。
- 界韩浩史涣【勇略】：按敌我与攻击范围决策——范围内队友拆牌摸牌，范围外敌人转免费杀，范围内敌人与范围外队友不发动。
- 交互说明：未简化人工选牌/选目标/选项窗口；相关窗口保留，由 AI 分支决策。
- 断言：新增 `_checks-brawl-offense-45.ts` 13 条并登记 `checks-manifest.json`。
- 验证：tsc 无新错；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=454、hashAgg=c0d3676098b43bc8。
## 第六十八批（SP甘宁 / 界于禁）

- 来源攻略：`docs/handbook/annotations/groups/ganning_sp.json`、`yujin_jie.json`；权威文本：`client/src/engine/generals.ts`。
- 引擎：SP甘宁【奇袭】支持从手牌或装备区选一张牌当【过河拆桥】（`zhugeliang-sp-skills.ts`）。
- AI：SP甘宁【奇袭】不拿桃/闪/杀/无懈与高价值装备作素材；【奋威】有敌人确认、只选敌人；界于禁【镇军】确认/选项/目标/弃牌四类 AI 分支按攻略决策（`local-ai-play.ts`、`skill-activate-confirm.ts`、`ai-respond-targets.ts`、`ai-skill-option.ts`、`ai-respond-skill-pick.ts`）。
- 断言：`client/checks/engine/_checks-brawl-offense-46.ts` 11 条通过并登记 `client/checks-manifest.json`。
- 验证：`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、hashAgg=c0d3676098b43bc8。
## 第六十九批（曹芳 / 界简雍）

- 来源攻略：`docs/handbook/annotations/groups/caofang.json`、`jianyong.json`；权威文本：`client/src/engine/generals.ts`。
- 曹芳【诏图】：红色非锦囊含装备；回合结束安排目标额外回合并在该回合手牌上限 -2（`zhangren-caofang-skills.ts`、`turn-advance.ts`、`turn-start-phase.ts`、共享状态字段）。
- 曹芳【惊惧】：可移判定区/蓄谋牌；保留人工选牌与视为基本牌选项窗口（`options.ts`、`zhangren-caofang-skills.ts`）；AI 选项/目标/选牌分支（`ai-skill-option.ts`、`ai-respond-targets.ts`、`ai-respond-skill-pick.ts`、`local-ai-play-tail.ts`）。
- 界简雍【巧说】：延时锦囊与装备不消耗分叉，拼输清分叉；AI 先出需用普通锦囊再拼点（`card-play.ts`、`card-play-tricks.ts`、`pindian.ts`、`local-ai-play-tail.ts`）。
- 附带修复：公孙瓒剿狄选牌 AI 在目标阵亡/手牌变化时兜底提交候选，避免自对弈 rejected（`ai-respond-skill-pick.ts`）。
- 断言：`client/checks/engine/_checks-brawl-offense-47.ts` 20 条通过并登记 `client/checks-manifest.json`。
- 验证：`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、hashAgg=329f4ff648a0bf35。
## 第七十批（孙峻）

- 来源攻略：`docs/handbook/annotations/groups/sunjun.json`；权威文本：`client/src/engine/generals.ts`。
- AI：备诛剩余项分配目标新增（摸牌给己方、伤害打残血敌人、弃牌拆牌多敌人），弃牌选牌优先丢低价值牌（`ai-respond-targets.ts`、`ai-respond-skill-pick.ts`）。
- 断言：`client/checks/engine/_checks-brawl-offense-48.ts` 6 条通过并登记 `client/checks-manifest.json`。
- 验证：`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、hashAgg=329f4ff648a0bf35。
## 第七十一批（界步练师）

- 来源攻略：`docs/handbook/annotations/groups/bulianshi_jie.json`；权威文本：`client/src/engine/generals.ts`。
- 界步练师【安恤】：允许自己作为目标（只取装备区、不含判定区），他人取手牌/装备；逐名角色弹出人工选牌窗口 `bulianshi_anxu_pick`，收完再进入展示交牌窗口；非♠摸牌保留。AI 更新双敌人/敌+少牌队友/单敌人+自己装备≥2 的配对，以及敌人装备优先级选牌、队友最高价值选牌。
- 界步练师【追忆】：既有实现/AI 不变，新增目标优先受伤队友断言。
- 交互说明：未简化人工选牌/选目标/选项窗口；安恤逐人选牌与交牌展示窗口保留，由 AI 分支决策。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-49.ts` 7 条并登记 `client/checks-manifest.json`，同步更新 `_checks-zero-assert.ts` 旧安恤段。
- 验证：tsc 本批无错；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=357、hashAgg=c2c8cdf882e27993。

## 第七十二批（黄权）

- 来源攻略：`docs/handbook/annotations/groups/huangquan.json`；权威文本：`client/src/engine/generals.ts`。
- 黄权【点虎】：首回合候选只列敌方（修复前会把队友也放进候选）；AI 标记评分优先残血、手牌少、己方队友攻击范围覆盖多的敌人，避开防具/+1 马等重防御目标。
- 黄权【谏计】：AI 目标优先缺牌且有伤的队友，兼顾空手加权；既有摸牌后使用确认与选目标窗口保留。
- 交互说明：未简化人工选牌/选目标/选项窗口；点虎目标与谏计选目标仍走原窗口，由 AI 分支决策。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-50.ts` 5 条并登记 `client/checks-manifest.json`。
- 验证：tsc 本批无错；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=357、hashAgg=c2c8cdf882e27993。

## 第七十三批（陈祗）

- 来源攻略：`docs/handbook/annotations/groups/chenzhi.json`；权威文本：`client/src/engine/generals.ts`。
- 陈祗【权势】AI：阳面仅对伤害牌发动（避免未造成伤害失效）；阴面仅对非伤害牌且弃牌成本足够时发动（避免造成伤害失效）。
- 陈祗【仇隙】AI：视为伤害牌优先补刀残血敌人（残血 > 手牌少 > 座次），不误选队友。
- 交互说明：未简化人工选牌/选目标/选项窗口；权势确认与仇隙选项/选目标保留，由 AI 分支决策。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-51.ts` 5 条并登记 `client/checks-manifest.json`。
- 验证：tsc 本批无错；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=357、hashAgg=c2c8cdf882e27993。

## 第七十四批（何进、顾雍）

- 来源攻略：`docs/handbook/annotations/groups/hejin.json`、`docs/handbook/annotations/groups/guyong.json`；权威文本：`client/src/engine/generals.ts`。
- 何进【诏兵】【诛宦】：补齐可选确认窗口（不再自动弃全部手牌/自动弃杀），诛宦受伤后的弃牌改为人工选牌窗口；AI 内化诏兵/诛宦发动取舍、无杀目标优先、残血目标优先、低价值弃牌。
- 顾雍【慎行】【秉壹】：非界慎行接入秉壹组合选项；秉壹目标按受伤/缺牌优先给己方队友。
- 交互说明：未简化人工选牌/选目标/选项窗口，全部由 AI 分支决策。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-52.ts` 12 条通过并登记 `client/checks-manifest.json`。
- 验证：tsc 本批无错；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=357、hashAgg=c2c8cdf882e27993。

## 第七十五批（界李儒）

- 来源攻略：`docs/handbook/annotations/groups/liru.json`；权威文本：`client/src/engine/generals.ts`。
- 【灭计】目标优先有锦囊且手牌多的敌人，压顶用低价值黑锦囊；目标选项在仅一张非锦囊时选弃牌项、否则交非无懈锦囊。
- 【焚城】补全 AI 主动发动候选及安全线（至少两名残血/空牌敌人、自身血量手牌安全），受击弃牌计入装备区并 2 血以下优先保命。
- 【绝策】残血优先，同血优先少牌敌人。
- 交互说明：未简化人工选牌/选目标/选项窗口，全部由 AI 分支决策。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-53.ts` 8 条通过并登记 `client/checks-manifest.json`。
- 验证：tsc 本批无错；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=357、hashAgg=efa183e704bb1bd8。

## 第七十六批（界典韦）

- 来源攻略：`docs/handbook/annotations/groups/dianwei_jie.json`；权威文本：`client/src/engine/generals.ts`。
- 【狞恶】：第二次受伤后摸一张牌；目标场上有牌时改为人工选牌窗口（界典韦从目标装备区/判定区选牌进弃牌堆），AI 优先拆判定区，其次武器/防具/坐骑。
- 【强袭】：AI 优先弃手牌中低价值武器，卖血输出按「4 血以上或 3 血且有桃」安全线决策，2 血无桃/3 血无桃不卖血。
- 交互说明：未简化人工选牌/选目标/选项窗口，全部由 AI 分支决策。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-54.ts` 7 条通过并登记 `client/checks-manifest.json`。
- 验证：tsc 本批无错；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=357、hashAgg=efa183e704bb1bd8。

## 第七十七批（鲍信）

- 来源攻略：`docs/handbook/annotations/groups/baoxin.json`；权威文本：`client/src/engine/generals.ts`。
- 【募讨】保留敌方多杀且最后落在己方的路线；新增自用杀路线（自己手牌有杀且最后一名接牌者落在敌方时对自己发动，下家敌人仅 1 杀场景稳定命中；会弹回己方时不报），避免敌方目标路线最后伤到自己。
- 【毅谋】队友受伤选递牌+摸牌、自己受伤选补杀、敌人受伤按是否还有其他敌人可接牌决定放弃/递牌；给牌目标只给友方并优先手牌少的队友；牌堆任意【杀】系（含火杀/雷杀）均可获得。
- 交互说明：未简化人工选牌/选目标/选项窗口，全部由 AI 分支决策。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-55.ts` 9 条通过并登记 `client/checks-manifest.json`。
- 验证：tsc 本批无错；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=3（均为并行改动暴露的 `zhanghe_shan_xianzhu`/`liuzhang_mou_jutu` 既有样本，与本批无关）、maxSteps=683、hashAgg=7cb4b7a46645cde8。

## 第七十八批（费祎）

- 来源攻略：`docs/handbook/annotations/groups/feiyi.json`；权威文本：`client/src/engine/generals.ts`。
- 【晏如】0 张手牌拒绝发动；AI 手牌 ≥1 即按奇偶形态报价（1/2 张手牌也能发动）。
- 【和衷】方向选择只算普通锦囊（排除延时锦囊），双向都有时按可命中数量取更优方向。
- 交互说明：未简化人工选牌/选目标/选项窗口，全部由 AI 分支决策。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-56.ts` 6 条通过并登记 `client/checks-manifest.json`。
- 验证：tsc 本批无错；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=3（均为并行改动暴露的 `zhanghe_shan_xianzhu`/`liuzhang_mou_jutu` 既有样本，与本批无关）、maxSteps=683、hashAgg=7cb4b7a46645cde8。

## 第七十九批（界贾诩）

- 来源攻略：`docs/handbook/annotations/groups/jiaxu.json`；权威文本：`client/src/engine/generals.ts`。
- 【乱武】结算后额外【杀】AI：拆出独立分支，只筛选敌人并优先残血/少牌；候选只剩队友时放弃，不再顺着「最近目标」排序误伤友方。
- 交互说明：未简化人工选牌/选目标/选项窗口，全部由 AI 分支决策。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-57.ts` 3 条通过并登记 `client/checks-manifest.json`。
- 验证：tsc 本批无错；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=305、hashAgg=e41ce2cedd7b7618。

## 第八十批（蔡夫人 / 界蔡夫人）

- 来源攻略：`docs/handbook/annotations/groups/caifuren.json`；权威文本：`client/src/engine/generals.ts`。
- 【窃听】标蔡夫人 AI 改为按选项表决策，修复回 `confirm` 导致固定摸牌/牌堆空放弃；界蔡夫人对队友只摸牌，不拿队友装备。
- 【窃听】按攻略优先拿敌方武器/防具/+1 马；敌方只有低价值装备且自己残血或缺闪桃时改摸一张补防御。
- 【窃听】多件装备逐张列出 `equip:<槽位>` / `both:<槽位>` 选项，保留人工选牌窗口，引擎按所选槽位结算。
- 【献州】修正每名目标只受 1 点伤害的斩杀判断；给牌目标优先攻击范围大、自保强的己方核心；选择方 AI 残局补刀优先、蔡夫人濒死时先回血。
- 交互说明：未简化人工选牌/选目标/选项窗口，全部由 AI 分支决策。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-58.ts` 13 条通过并登记 `client/checks-manifest.json`。
- 验证：tsc 本批无错；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=305、hashAgg=8c75f19cb2f1b4fd。

## 第八十一批（大乔 / 界大乔）

- 来源攻略：`docs/handbook/annotations/groups/daqiao.json`；权威文本：`client/src/engine/generals.ts`。
- 【流离】发动 AI：未被集火但范围内无敌人时，也可转给卖血队友（郭嘉/曹操）或仁王盾/藤甲队友；普通/残血队友仍不接刀。
- 【流离】转移目标 AI：候选全为队友时按卖血/防具收益排序，过滤 1 血普通队友，只剩残血普通队友时放弃。
- 交互说明：未简化人工选牌/选目标/选项窗口，全部由 AI 分支决策。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-59.ts` 4 条通过并登记 `client/checks-manifest.json`。
- 验证：tsc 本批无错；`check:regression` exit 0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=305、hashAgg=8c75f19cb2f1b4fd。

## 第八十二批（曹芳【惊惧】响应链专项）

- 来源攻略：`docs/handbook/annotations/groups/caofang.json`；权威文本：`client/src/engine/generals.ts`。
- 【惊惧】完整接入闪 / 万箭齐发（AOE_DODGE）/ 求桃（PEACH_SAVE_ASK）响应链，新增共享原语 `game-actions/caofang-jingju-response.ts`；回合外可移动其他角色判定区/蓄谋区牌并视为使用基本牌；仅曹芳自救额外提供“视为【酒】”。
- 交互说明：未简化人工选牌/选目标/选项窗口；响应选牌窗口列出其他角色判定区/蓄谋区牌，选项窗口保留闪/桃/酒/放弃。
- AI：补齐响应选牌评分、闪/万箭响应发动、选项窗口与濒死自救选酒；`bestSaveMethod` 纳入惊惧。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-60.ts` 22 条通过并登记 `client/checks-manifest.json`。
- 验证：tsc 本批文件无错；`check:regression` exit=0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=305、hashAgg=8c75f19cb2f1b4fd。

## 第八十三批（全主公技运行期 AI 与曹芳【危坠】）

- 来源：`client/src/engine/generals.ts` 与各主公技实现文件。
- 曹芳【危坠】接入结束阶段，保留确认/人工选黑色手牌/标准【过河拆桥】目标选牌窗口；AI 按敌我方与曹芳判定区延时锦囊决策。
- 全主公技排查补齐：兴衰、勤王（含决斗响应与出牌阶段报价）、黄天、暴虐、破虏、坠庭、举才；已有 AI 的激将/任能/横槊/立军/助势/若愚/血裔/诏缚等保留。
- 交互说明：人工选牌/选目标/选项窗口全部保留，由 AI 分支决策；不自动替玩家选牌或选目标。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-61.ts` 22 条通过并登记 `client/checks-manifest.json`。
- 验证：tsc 本批文件无错；`check:regression` exit=0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=305、hashAgg=8c75f19cb2f1b4fd。
## 第八十四批（势曹真【伺锋】）

- 来源攻略：`docs/handbook/annotations/groups/caozhen_shi.json`；权威文本：`client/src/engine/generals.ts`。
- 【伺锋】AI：结束阶段确认发动并把三张伺锋集中给手牌少的敌人；回合结束按敌我/残血/自己缺牌选择获得伺锋或移去打伤害。
- 交互说明：保留结束阶段确认/多目标选人窗口与回合末获得/伤害选项窗口，由 AI 分支决策。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-62.ts` 8 条通过并登记 `client/checks-manifest.json`。
- 验证：tsc 本批文件无错；`check:regression` exit=0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=305、hashAgg=8c75f19cb2f1b4fd。
## 第八十五批（势贺齐【闪袭】【绮胄】）

- 来源攻略：`docs/handbook/annotations/groups/heqi_shi.json`；权威文本：`client/src/engine/generals.ts`。
- 【闪袭】引擎改为出牌阶段每名角色限一次（新增本阶段目标记录 `heqiShiShanxiTargets`），同目标仍拒绝且失败复位；AI 去掉 `onceUsed`，按未用目标连续发动并优先低手牌敌人、保留【杀】来源应机牌。
- 【绮胄】补齐运行期目标与选牌 AI，保留人工目标/选牌窗口；敌方优先标【杀】/高价值，己方标低价值废牌。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-63.ts` 11 条通过并登记 manifest；旧 `_checks-brawl-active.ts` 闪袭断言同步按目标口径更新。
- 验证：tsc 仅既有旧错；单测/检查全通过；`check:regression` exit=0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=305、hashAgg=8c75f19cb2f1b4fd。

## 第八十六批（笮融【残肆】【佛宗】）

- 来源攻略：`docs/handbook/annotations/groups/zerong.json`；权威文本：`client/src/engine/generals.ts`。
- 修正【佛宗】手牌数 ≤7 时出牌阶段开始重复触发他人选项的偏差；手牌 >7 才置牌，牌数 ≥7 才令他人选项。
- 补齐【残肆】目标 AI（优先低手牌敌人）与【佛宗】置牌 AI（低价值牌优先）、选项 AI（队友回血/敌人失血）；保留人工目标、选牌、选项窗口。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-64.ts` 8 条通过并登记 manifest。
- 验证：tsc 仅既有旧错；`_checks-brawl-offense-64.ts` 全通过；`check:regression` exit=0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=305、hashAgg=8c75f19cb2f1b4fd；顺跑 `_checks-brawl-state.ts` 遇并行既有【诛宦】夹具失败，与本批改动无关。

## 第八十七批（界张昭张纮【固政】）

- 来源攻略：`docs/handbook/annotations/groups/zhangzhaozhanghong_jie.json`；权威文本：`client/src/engine/generals.ts`。
- 【固政】触发从仅弃牌阶段扩展到统一弃牌原语钩子，覆盖非弃牌阶段他人弃置≥2张牌；每阶段限一次，弃牌阶段保留显式调用防重复入队；人工 return 选项窗口保留。
- AI 选项：队友弃牌交还高价值牌，敌人弃牌交还最低点牌。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-65.ts` 6 条通过并登记 manifest；`_checks-ai-legality.ts` 通过。
- 验证：tsc 仅既有旧错；`check:regression` exit=0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=305、hashAgg=8c75f19cb2f1b4fd。

## 第八十八批（曹宪【灵犀】【知否】）

- 来源攻略：`docs/handbook/annotations/groups/caoxian.json`；权威文本：`client/src/engine/generals.ts`。
- 【灵犀】结束阶段由自动置翼改为人工选牌窗口（保留“至多体力上限张”与放弃），响应后重入弃牌阶段入口续接；新增独立结束阶段 key 防重入重复询问。
- AI 补齐：`caoxian_lingxi_pick` 低价值/保防御/补花色且至少留两张；`caoxian_zhifou_trigger` 按敌方厚度选弃两张、残血敌人失体力、最后置入翼补牌。
- 交互说明：保留人工选牌/选目标/选项窗口，不自动替玩家选择。
- 断言：新增 `client/checks/engine/_checks-brawl-offense-66.ts` 11 条通过并登记 `client/checks-manifest.json`；`_checks-brawl-state.ts` 曹宪段 8 条通过（仅并行既有【诛宦】夹具失败，与本批无关）。
- 验证：tsc 仅既有旧错；`check:regression` exit=0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=305、hashAgg=a3cf48dd784ea619。

## 第八十九批（界刘谌【战绝】）

- 来源攻略：`docs/handbook/annotations/groups/liuchen.json`；权威文本：`client/src/engine/generals.ts`。
- 【战绝】引擎：自伤时按“自己一张 + 受伤角色一张”摸两张并如实累计本阶段摸牌数（修复前 Set 去重只摸一张且计数只 +1）。
- AI：修正已摸 2 张时第 3 次仍合法的门槛（原 `<2` 误挡）；目标先筛 `hand<=2` 再按残血/无手牌/威胁排序；满血优势只剩桃/闪/无懈时不押防御。
- 交互说明：保留人工目标窗口。断言：新增 `client/checks/engine/_checks-brawl-offense-67.ts` 8 条通过并登记 manifest（修复前会失败）。
- 验证：tsc 仅既有旧错；`check:regression` exit=0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=305、hashAgg=a3cf48dd784ea619。

## 第九十批（界朱治【安国】）

- 来源攻略：`docs/handbook/annotations/groups/zhuzhi_jie.json`；权威文本：`client/src/engine/generals.ts`。
- 引擎：第 3 项补闪后朱治摸牌计入获得牌数（`gained += selfDrawn.length`）；目标已有闪仅得 1 张仍可护甲，补闪+朱治摸牌共 2 张则中断护甲。
- AI：安国目标按队友残血/缺闪/缺杀/缺装备评分（不再固定自己）；选项缺闪先 3、缺杀先 1、否则从 1 起走；出杀优先残血手牌少敌人。
- 交互说明：保留人工目标、1/2/3/4 选项与出杀/skip 窗口。
- 断言：新增 `_checks-brawl-offense-68.ts` 9 条通过并登记 manifest（修复前会失败）；`_checks-skills-4b.ts` 安国旧断言同步更新通过；`_checks-ai.ts` 安国旧断言通过（其余失败与本批无关）。
- 验证：tsc 仅既有旧错；`check:regression` exit=0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=305、hashAgg=33ac867384ed04c4。

## 第九十一批（SP荀彧【迴策】）

- 来源攻略：`docs/handbook/annotations/groups/xunyu_sp.json`；权威文本：`client/src/engine/generals.ts`。
- AI：新增 2 体力门槛避免 1 血双输被两张 1 点伤害打死；目标由座次前两个改为残血、手牌少优先。
- 交互说明：保留人工选目标与拼点选牌窗口。断言：新增 `_checks-brawl-offense-69.ts` 4 条通过并登记 manifest（修复前会失败）。
- 验证：tsc 仅既有旧错；`_checks-xunyu-zu-luxun.ts` 全通过；`check:regression` exit=0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=305、hashAgg=33ac867384ed04c4。

## 第九十二批（黄承彦【解阵/择才/隐世】）

- 来源攻略：`docs/handbook/annotations/groups/huangchengyan.json`；权威文本：`client/src/engine/generals.ts`。
- 引擎：解阵替换技能排除主公技（`commanderOnly`），保留锁定/限定/主公技原有技能，其余替换为八阵。
- AI：解阵出牌与目标选择窗口按敌方可替换技能数选核心（不再取第一个敌人）；择才目标优先锦囊多的队友配合集智。
- 交互说明：保留人工选目标、择才选目标/询问与解阵选项窗口。断言：新增 `_checks-brawl-offense-70.ts` 6 条通过并登记 manifest（修复前会失败）。
- 验证：tsc 仅既有旧错；`check:regression` exit=0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=305、hashAgg=33ac867384ed04c4。

## 第九十三批（SP严夫人【谗逆/匿伏】）

- 来源攻略：`docs/handbook/annotations/groups/yanfuren_sp.json`；权威文本：`client/src/engine/generals.ts`。
- AI：谗逆出牌与目标窗口优先高爆发/强命队友，给 2-3 张低价值牌并保留保命牌；补 `yanfuren_sp_channi_pick` 选牌 AI；敌方送牌拒绝转化决斗；决斗目标优先手牌少/残血敌人。
- 交互说明：保留人工选目标、选牌、转化确认/放弃与决斗选目标窗口。断言：新增 `_checks-brawl-offense-71.ts` 8 条通过并登记 manifest（修复前会失败）。
- 验证：tsc 仅既有旧错；`check:regression` exit=0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=305、hashAgg=33ac867384ed04c4。

## 第九十四批（志张角【天启】）

- 来源攻略：`docs/handbook/annotations/groups/zhangjiao_zhi.json`；权威文本：`client/src/engine/generals.ts`。
- AI：天启目标窗口与出牌候选支持队友/自己补牌（封置全部手牌或众信记录牌名后摸至体力上限）；敌方按封置张数压制评分，仍优先封敌。
- 交互说明：保留人工选目标与补牌确认窗口。断言：新增 `_checks-brawl-offense-72.ts` 4 条通过并登记 manifest（修复前会失败）。
- 验证：tsc 仅既有旧错；`check:regression` exit=0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=305、hashAgg=33ac867384ed04c4。

## 第九十五批（闪司马懿【蜕骨】）

- 来源攻略：`docs/handbook/annotations/groups/simayi_shan.json`；权威文本：`client/src/engine/generals.ts`。
- AI：蜕骨目标从“只看敌人装备数”改为优先己方装备联动角色（枭姬/旋风/直谏/固政等）拿回装备重启，其次拆敌方装备最多者。
- 交互说明：保留发动确认与目标选择窗口。断言：新增 `_checks-brawl-offense-73.ts` 3 条通过并登记 manifest（修复前会失败）。
- 验证：tsc 仅既有旧错；`check:regression` exit=0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=305、hashAgg=33ac867384ed04c4。

## 第九十六批（界郭淮【精策】）

- 来源攻略：`docs/handbook/annotations/groups/guohuai_jie.json`；权威文本：`client/src/engine/generals.ts`。
- 引擎：响应使用【闪】/【桃酒】/【无懈】补记精策类别（修复前漏计响应使用牌）；“打出”不触发。
- AI：出牌阶段结束确认发动摸牌；不同花色首张永久手牌上限+1 断言锁定。交互说明：保留确认/放弃窗口。
- 断言：新增 `_checks-brawl-offense-74.ts` 4 条通过并登记 manifest（修复前会失败）。
- 验证：tsc 仅既有旧错；`check:regression` exit=0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=305、hashAgg=33ac867384ed04c4。

## 第九十七批（界颜良文丑【双雄】）

- 来源攻略：`docs/handbook/annotations/groups/yanliangwenchou_jie.json`；权威文本：`client/src/engine/generals.ts`。
- 引擎：去掉双雄结算后额外摸两张牌（权威文本无此效果）。
- AI：仅红黑两色都有时确认发动；弃牌选少数色保留更多异色牌当【决斗】，机会不好可放弃。
- 交互说明：保留确认/放弃、本人选弃牌与颜色转化窗口。断言：新增 `_checks-brawl-offense-75.ts` 6 条通过并登记 manifest（修复前会失败）；既有双雄可选断言通过。
- 验证：tsc 仅既有旧错；`check:regression` exit=0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=305、hashAgg=33ac867384ed04c4。

## 第九十八批（SP刘封【怀兵】）

- 来源攻略：`docs/handbook/annotations/groups/liufeng_sp.json`；权威文本：`client/src/engine/generals.ts`。
- 引擎：无需改动；确认展开选两名目标、各取一张并展示手牌、体力较少者受限、并列二次选择均由既有实现覆盖。
- AI：红牌少优先两名敌人；仅剩一名敌人需队友补位时改选高体力队友，避免低值限制落队友；红牌多选残血队友与敌人补牌。
- 交互说明：保留人工选目标、并列二选一与放弃窗口。断言：新增 `_checks-brawl-offense-76.ts` 5 条通过并登记 manifest（修复前会失败）；既有 `_checks-liufeng-sp.ts` 通过。
- 验证：tsc 仅既有旧错；`check:regression` exit=0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=343、hashAgg=d5a4941fda3689b5。

## 第九十九批（界曹节【守玺】【惠民】）与全量覆盖审计

- 来源攻略：`docs/handbook/annotations/groups/caojie_jie.json`；权威文本：`client/src/engine/generals.ts`。
- 引擎：守玺弃牌条件从“与来袭牌同名牌”修正为“包含任意伤害牌”（异名伤害牌也可发动）。
- AI：守玺选牌只弃一张最低价值伤害牌、确认保留唯一伤害牌；惠民增加出牌阶段报价与选满合法目标 AI，保留人工窗口。
- 断言：新增 `_checks-brawl-offense-77.ts` 8 条通过并登记 manifest（修复前会失败）；既有界曹节检查通过。
- 审计：重生成 `docs/reports/brawl-guide-runtime-inventory.md`（412 将：388 已完全内化、1 已修复、23 待复核潜在缺口）。
- 验证：tsc 仅既有旧错；`check:regression` exit=0；`check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=343、hashAgg=6d30d0d9c7be807f。

## 第一百批（陈式【擎北】、董予安【泽光】【承恩】、谋黄月英【理贤】【并才】、罗宪【带砺】）

- 来源攻略对应 JSON；权威文本 `client/src/engine/generals.ts`。
- AI：补确认/选牌/目标分支；保留人工窗口；陈式擎北多花色选择窗口待拍板（当前引擎只允许单选一种）。
- 断言：`_checks-brawl-offense-78.ts` 13 条通过并登记 manifest。

## 第一百零一批（马良【应援】【呈策】、谋马谡【心战】、孟达【苟得】、谋庞统【寅谋】【宏策】）

- AI：补确认、选牌、目标分支；`_checks-brawl-offense-79.ts` 17 条通过并登记 manifest。

## 第一百零二批（屈晃【切谏】【泥首】、士燮【礼下】、司马昭【谦吞】【威肆】、神庞统）

- AI：补确认、选牌、目标与报价；神庞统三技能核对为锁定技；`_checks-brawl-offense-80.ts` 18 条通过并登记 manifest。

## 第一百零三批（神貂蝉【神魅】【迷朦】、界孙鲁班【谮毁】【骄矜】、卫瓘【忠允】、徐馨【育贤】【愍善】）

- AI：补确认、选牌、目标分支；卫瓘忠允自动伤害改优先敌人避免误伤队友；`_checks-brawl-offense-81.ts` 16 条通过并登记 manifest。

## 第一百零四批（陈泰【救陷】【沉勇】、杨婉【诱言】【追还】、谋杨婉【暝眩】【陷仇】、谋袁术【矜名】【枭噬】）

- AI：补确认、选牌、目标分支；`_checks-brawl-offense-82.ts` 18 条通过并登记 manifest。

## 第一百零五批（闪诸葛诞【坐瞻】【阑干】、诸葛果【祈禳】、谋诸葛瑾【厚德】【讨州】）

- AI：补确认、选牌、目标分支；`_checks-brawl-offense-83.ts` 11 条通过并登记 manifest。
- 审计：`docs/reports/brawl-guide-runtime-inventory.md` 更新为 412 将：已完全内化 411、已修复缺口 1、待复核 0、规则歧义 0。
- 验证：tsc 仅既有旧错；offense-78..83 全部通过；check:regression exit=0；check:selfplay:fast failures=0/rejected=0/maxSteps=344/hashAgg=d2eb7305727aaf3c。

## 第一百零六批（拍板四项规则/交互修复：陈式【擎北】、卫瓘【忠允】、闪诸葛诞【摧冰】、诸葛果【羽化】）

- 来源：作者拍板 + 权威文本 `client/src/engine/generals.ts`；遵循人工选牌/选目标/选项窗口口径，不自动替换人工决策。
- 陈式【擎北】：`brawl-passive-new-skills.ts` 改为 `multiSelect/mandatory` 花色多选窗口（4 花色、无 decline），响应解析 `actions` 至少一种并去重；AI 输出 `action`+`actions`；多选 UI 在 `respond-skill-activate-confirm.tsx`。
- 卫瓘【忠允】：手牌变化满足体力=手牌后弹“摸一张牌/弃置一名其他角色一张牌”二选一窗口；弃牌链路依次进入人工选目标与 `SKILL_AREA_PICK` 选牌（手牌/装备/判定区）；AI 按局势选弃牌+目标+区域关键牌，无目标时自动摸牌。
- 闪诸葛诞【摧冰】：`zhugedan-shan-skills.ts` 弃场上牌改为逐名角色人工 `SKILL_AREA_PICK`（敌方优先、覆盖判定区、每名角色限一次、可放弃）；AI 优先敌方判定区/装备，队友候选放弃。
- 诸葛果【羽化】：`zhugeguo-skills.ts` 观顶后进入 `SKILL_GUANXING_ARRANGE(mode='yuhua')`，`respond-simple.ts` 校验并分配置顶/置底，AI 按 keepValue 分配。
- 断言：`_checks-brawl-offense-84.ts` 24 条（修复前会失败）通过并登记 manifest；更新 `_checks-brawl-state.ts` 羽化旧断言适配人工窗口。
- 验证：tsc 无新增错误；受影响断言与 offense-78/81/83/84 通过；`brawl-state` 仅余既有“诛宦”失败、`brawl-card` 仅余既有“鸱张/同援/节应”失败（均未改相关代码）；check:regression exit=0（`client/.batch/batch106-regression.log`）；check:selfplay:fast 20 局 failures=0/rejected=0/maxSteps=344/hashAgg=d2eb7305727aaf3c（`client/.batch/batch106-selfplay.log`）；审计报告 `docs/reports/brawl-guide-runtime-inventory.md` 已重新生成并标注四项 F-1223 修复。

## 第一百零七批（遗留失败排查：节应回合标记判空 + 诛宦人工确认断言适配）

- 来源：用户指定排查 `_checks-brawl-state.ts` 的“诛宦”与 `_checks-brawl-card.ts` 的“鸱张/同援/节应”失败；对照 `generals.ts` 权威文本。
- 根因一（同类排查，引擎） ：【节应】回合标记 `hanfuJieyingNoUseTurn` / `hanfuJieyingActiveTurn` 与 `state.turnSerial` 比较未先判 `undefined`，夹具或未初始化回合序号的场景下 `undefined === undefined` 误触发【节应】，造成禁牌与额外目标。修复 `card-use.ts`、`card-play.ts`、`card-play-tricks.ts`、`legal-actions.ts` 全部相关比较点统一加 `!== undefined` 守卫；真实回合序号行为不变。`_checks-brawl-card.ts` 修复前失败、修复后全绿，断言保留。
- 根因二（旧断言未适配人工窗口）：【诛宦】实现已按权威文本先弹 `hejin_zhuhuan_ask`（confirm/decline），旧断言直接期待弃杀。改为断言先出现人工确认窗口且手牌未变，confirm 后再弃至 1 张并询问目标；非规则歧义、非引擎缺陷。
- 并行保护：补回 `shared/src/types/general.ts` 两条并行新增字段间的缺失换行（仅换行），不覆盖字段改动。
- 验证：brawl-card exit=0、brawl-state exit=0；tsc 无新增错误；check:regression exit=0；check:selfplay:fast 20 局 failures=0/rejected=0/maxSteps=428/hashAgg=1b503467304de2c4；CHANGELOG F-1224，审计报告已标注。

## 覆盖审计口径补充：无攻略武将分类（2026-12-30）

- 用户口径：缺少攻略的武将，若其有同名/同源武将或拥有相同/相近技能的其他武将，可参照那些武将的攻略补全运行期 AI 与实现（“可参照补齐”）；纯 DIY 且没有攻略的武将属于正常情况（“DIY 无攻略正常”），不算缺口、无需强行编造攻略。
- 当前盘点报告复核：`docs/reports/brawl-guide-runtime-inventory.md` 仅审计乱斗池 550 名中的 412 名有攻略武将，其余 138 名无攻略武将未纳入“已完全内化/存在缺口/待复核/规则歧义”统计，不存在将纯 DIY 无攻略误列为缺口的情况；已在报告头部补充口径说明，后续覆盖审计按“可参照补齐 / DIY 无攻略正常”区分。
- 逐名补分类（138 名全部逐名判定，清单与逐将依据见报告文末附录）：**可参照补齐 96 名**（同名/同源有攻略武将，或与有攻略武将共享同技能 id/技能名，或明显相近模板技能如星颜良【促狭】参照星文丑【威名】）；**DIY 无攻略正常 42 名**（无同名/同源有攻略武将，且无相同/明显相近技能可参照，按正常情况处理、不算缺口）。

## 第一百零八批（无攻略武将“可参照补齐”96 名：参照同源/同技能有攻略武将内化运行期 AI 与断言）

- 来源：用户要求完成乱斗池 138 名无攻略武将中“可参照补齐”96 名的参照补齐；42 名纯 DIY 无攻略正常保持不变、不计缺口。
- 逐名审计：96 名均已有权威文本实现、固定检查与至少通用 AI 命中；其中 16 名原先仅命中 `local-ai.ts` 成本表，缺少确认/目标/选牌分支（SP邓艾为锁定技自动结算无需决策），其余 79 名复用同源/同技能 AI 并逐名复核。
- 实现：新增 `client/src/engine/ai-reference-variants.ts`，覆盖 SP鲁肃【盟谟】、SP袁绍【会盟】、数张梁【集军】、SP公孙瓒【趫猛】、星颜良【骁决】、SP司马懿【伏枭】、SP徐晃【长驱】、星孙尚香【闺忌】、文聘【守御】、SP文聘【庇部】、谋黄盖【烈计】、闪周瑜【劫火】、谋黄盖【灭虢】、谋黄盖【香饵】、星董允【弼士】【正听】、星黄忠【义释】【骑射】、谋张让【赂存】【蜕生】、SP曹真【司敌】（移“司”修复前 `generalPile` 不在手牌候选池导致选牌失败）；三入口分别挂入 `skill-activate-confirm.ts`、`ai-respond-targets.ts`、`ai-respond-skill-pick.ts`。
- 断言：新增 `client/checks/engine/_checks-brawl-reference-96.ts` 38 条（修复前会失败），`npm run check -- reference-96` 通过并登记 `checks-manifest.json`；新检查片 38/38（`client/.batch/batch109-checkref.log`）。
- 审计报告：`docs/reports/brawl-guide-runtime-inventory.md` 更新为 96 名“已参照内化”、42 名“DIY 无攻略正常”；待拍板：SP鲁肃【盟谟】“视为使用【无懈可击】”因出牌阶段缺少稳定窗口尚未落地（`lusu-sp-skills.ts` 文件头已注明），集中记录待确认。
- 验证：`npx tsc --noEmit` 仅既有旧错、本次文件无新增错误；`check:regression` exit=0（`client/.batch/batch109-regression.log`）；`check:selfplay:fast` 20 局 warmWins=10、coolWins=10、failures=0、maxSteps=428、rejected=0、hashAgg=0bc3d1900c46bcd2（`client/.batch/batch109-selfplay-fast.log`）。

## 第一百零九批（SP鲁肃【盟谟】：无懈窗口完整落地“视为使用【无懈可击】”+ 人工选目标/选弃牌 + AI）

- 发动窗口：`lusu-sp-skills.ts` 移除出牌阶段旧主动入口与旧 `_target`/`_discard` 应答，盟谟仅在无懈窗口（`state.negateWindow`）响应；`card-utils.ts` 新增 `canUseMengmoAsNegate` 并纳入 `canRespondNegate` / `anyoneHasNegate`，修复仅 SP鲁肃可无懈时窗口误判无人响应。
- 响应链：`respond-batch.ts` 校验目标（其他存活、手牌不多于自己、伏骑/侻失）与弃牌后，翻转抵消状态、写入无懈链（`lastNegateByIdx/lastNegateBySkill/negateCount`）、补用牌记账/钩子、清 `passedPlayerIds` 并刷新 `anyoneHasNegate`，再交换手牌与装备区；可继续被实体无懈反制。
- 人工窗口：`negate-panel.tsx` 盟谟分步选目标 → 手牌多于目标时打开 `CardPickPanel` 手动选恰好差额张弃牌（确认/取消）→ 提交 `targetIndex+cardIds`；引擎 `validateMengmoDiscard` 不再自动代弃，错误不翻窗。移除旧 `lusu_sp_mengmo_targetIndex` 上下文键及 `ctx-stages.tsv` 行。
- AI：`bestMengmoPartner` 只挑敌方合格目标；新增 `pickMengmoDiscardIds` 显式提交低价值弃牌，`aiAct` 支持 0 手牌按装备收益触发，保留 `mengmoChainBlocked` 防互顶。
- 断言与验证：`_checks-lusu-sp.ts` 共 27 条通过（新增/改写盟谟 19 条，修复前失败）；`npm run check -- lusu-sp`、`_checks-brawl-reference-96.ts`、`_checks-ai-legality.ts` 通过；tsc 仅既有旧错；`check:regression` exit=0；`check:selfplay:fast` 20 局 failures=0/rejected=0/maxSteps=428/hashAgg=c83b06057efd2707。
- 审计报告 `docs/reports/brawl-guide-runtime-inventory.md` 已更新 SP鲁肃备注；规则歧义记录：交换范围沿用旧口径（手牌+装备区，判定区不动），如“区域内”应含判定区需作者拍板。

## 第一百一十批（锁定技行动选择层 AI：四类系统审计 + 显式策略补齐 + 断言）

- 口径：锁定技同样需要运行期 AI。没有“是否发动”的自由，但有通过是否行动、行动顺序、选牌、选目标、选项决定触发/规避的自由；按四类归档：自身增益/减益、必须触发但有选项、影响自身出牌策略、全场/他人光环。
- 审计数据：`client/.batch/locked-brawl.json`（乱斗池 233 条 LOCKED 技能）→ `client/.batch/gen-locked-report.mjs` 生成 `docs/reports/brawl-locked-ai-audit.md`：一类 77、二类 25、三类 101、四类 30；覆盖状态：显式 AI+断言 21、合法性守卫/通用响应链 10、通用询问/选项兜底 26、自动结算/无独立选项 176。
- 实现：`client/src/engine/ai-locked-skills.ts` 增加【崩坏】、【振鞘】、【兴化】、【象阵/祸首】南蛮加分、【决进】全场光环后处理；`local-ai-play-candidates.ts` 增补【骤临】、【逐北】、【毅重】黑杀/目标评分；`ai-respond-skill-pick.ts` 增补界孟获【祸首】弃牌加伤/放弃分支；`skill-activate-confirm.ts` 增补花鬘【嬉战】敌方攻击范围判断与骆统【进谏】安全血线下 ≥2 伤害主动减伤（触发【仁政】摸 2）。
- 断言：`client/checks/engine/_checks-locked-ai.ts` 17/17 通过（含本轮新增 10 条，修复前会失败），已登记 `client/checks-manifest.json`。
- 报告：`docs/reports/brawl-guide-runtime-inventory.md` 更新第一百一十批说明，删除 SP邓艾“自动结算无需决策窗口”旧口径；待拍板项见 F-1228 与审计报告“待拍板/复核”。

- 验证：`npm run check -- locked-ai` 17/17 通过；`npx tsc --noEmit` 仅既有旧错（无本次新增错误）；`check:regression` exit=0；`check:selfplay:fast` 20 局 warmWins=8、coolWins=12、failures=0、maxSteps=407、rejected=0、hashAgg=c4eef5a0756ffc2c。

## 第一百一十一批（锁定技拍板四项落实 + 26 条选项兜底抽检）

- 花鬘【嬉战】/【芳踪】：读取 `knownHand` 明牌 + `guessHand` 预测伤害牌（杀/决斗/火攻/万箭）判断保芳踪价值；新增明牌伤害断言。
- 骆统【仁政】/【进谏】：默认几乎总是发动，仅自己与队友同时横置时收敛（濒死仍保命）；新增横置收敛断言。
- SP曹髦【决进】：不新增持久状态字段，沿用 `usedLimitedSkills` 全场光环 AI。
- 26 条选项兜底逐条核对，补齐谋黄权【推诚】、蒋钦【俭衣】、族荀彧【蹈节】运行期 AI 与断言；更新审计报告统计（通用兜底 0）。
- 全面待拍板复核：历史批次疑点均已关闭或本轮落实，当前剩余 SP鲁肃【盟谟】交换范围是否含判定区一项待拍板。
- 断言与验证：`_checks-locked-ai.ts` 22/22 通过；`npm run check -- locked-ai`、`check:regression`、`check:selfplay:fast`、`tsc --noEmit` 结果见 CHANGELOG F-1230。

## 第一百一十二批（SP鲁肃盟谟判定区 + 同类区域技能排查）

- 用户拍板：“区域”按标准术语包含判定区。
- SP鲁肃【盟谟】：交换实现纳入双方判定区，面板/日志展示同步为手牌、装备区与判定区；AI 换牌收益计入判定区延时锦囊负担（自己的延时锦囊换走计正收益，目标的延时锦囊计负面负担）；补修复前会失败的 4 条断言（判定区对调、日志、AI 两类估值）。
- 同类排查“区域内/区域里的牌”：修复神张辽【止啼】②遗漏判定区、闪司马懿【鹰视】只取手牌遗漏装备区/判定区；补 2 条修复前会失败断言。其余区域类技能与卡牌（筹策/刚鲠/选备/奇袭/振锋/利驭/制蛮/涅槃/解阵/横征/断鞅/雉盗/推心置腹/瞒天过海）已覆盖判定区；【率俭】按文本仅限手牌区/装备区。
- 验证：`npm run check -- lusu-sp simayi-shan zhangliao-shen locked-ai` 通过；`doc-links` 通过；`tsc --noEmit` 仅既有旧错；`check:regression` exit 0；`check:selfplay:fast` exit 0（20 局，failures=0，rejected=0，hashAgg=363a454eb97a979d）。
- 报告更新：`brawl-guide-runtime-inventory.md` 与 `brawl-locked-ai-audit.md` 已关闭 SP鲁肃待拍板项，当前无剩余待拍板项。

## 第一百一十三批（离魂人工选牌 + 秘计无队友不资敌 + 结营优先未横置队友 + 过时注释清理）

- 离魂：`turn-discard-phase.ts` 阶段结束交还改为人工选牌窗口 `diaochan_jie_lihun_return`（全手牌候选、恰好债务张、mandatory），应答后交还目标并重新进入 `enterDiscardPhaseOrSkip` 续接；`ai-respond-skill-pick.ts` 补 AI 交还价值最低的债务张。`_checks-skills-2b.ts` 原同步断言改为窗口断言 4 条。
- 秘计：`ai-respond-branches.ts` `SKILL_MIJI_GIVE` 只选非敌方队友（手牌最少优先）；无队友可交直接 `decline`，不把牌交给敌人。`_checks-ai-strategy-q.ts` 新增 2 条断言。
- 注释清理：说盟拼点口径写入注释；星卜 `two` 清理「待确认」并按攻略写明队友手牌降序；`zu-zhuge-misc-skills.ts` 文件头更新为讨州按轮恢复与伤害钩子已落地的现状。
- 结营：`turn-end-phase.ts` 排序明确未横置队友优先于未横置敌人/已横置队友，避免漏掉同阵营未横置队友；`_checks-skills-2b.ts` 夹具补未横置华佗并断言横置华佗、仅己方横置角色摸牌。
- 验证：`_checks-skills-2b.ts` 与 `_checks-ai-strategy-q.ts` 通过；`npx tsc --noEmit` 仅既有 7 条旧错；`npm run check:regression` exit 0；`npm run check:selfplay:fast` 20 局 failures=0/rejected=0/maxSteps=497/hashAgg=419cf4e06eb22687。
- 仍待拍板：昌豨反侧“交换之”、族王允铭戒②连续多张口径、族王凌驳龙酒落点、谋诸葛瑾讨州“选择数字轮”恢复边界；其余第四/五类旧“简化/未改候选”经逐项核对多为并行批次已关闭或属规则边界，未发现新的明确自动代选/AI 敌我错误。

## 第一百一十四批（昌豨反侧交换与远交近攻补齐）

- 反侧：按用户拍板实现三组前半句 6 种排列交换人工窗口（`fance_exchange` → `fance_perm`），排列持久化到 `fanceConditionPerm`，同阶段仅交换一次；补 `fance_far` / `fance_borrow` 目标选择与 AI 选项。
- 锦囊：新增 `TrickCardName.FAR_REACH`【远交近攻】，补牌名、合法目标（异势力其他角色）、结算（目标摸1、自己摸3）及无懈窗口；修掉摸牌未入手牌问题。
- 断言与验证：`_checks-xunshu-zu.ts` 新增 5 条全通过；`_checks-wang-zu.ts`、`_checks-zhuge-zu.ts`、`_checks-simayi-shan.ts` 通过；`tsc` 仅既有 7 错；`check:regression` exit 0；`check:selfplay:fast` failures=0/rejected=0。
- 未完成项（留待下一批）：第 8–12 项所列实现简化（蓄谋/指逆/炴营/同裳/飏驹/矫节/忠允/自矜/间难/中流/巧思、鹰视人工排序、大回合边界、来莺儿/张任曹芳文件头简化）本次未逐项落地；第 3–7 项核对为既已实现并有断言覆盖。

## 第一百一十五批（选将表 schema 自检 + 文档建议产物清理 + AI 候选核对）

- 选将两表：`auditGeneralTables()` 增补 schema 级自检（定位数组/合法枚举/位置职责枚举），`_checks-ai-b.ts` 新增断言并通过。
- 文档：`docs/README.md` 删除 `generals-tags-3v3-suggest.*` 待确认说明；清理 `.batch` 残留建议产物；`npm run check -- doc-links` 通过。
- AI 候选：复核 F-1263/1264/1265 候选在并行批次（F-1268/1269/1279/1281/1282）中的关闭情况，未发现新明确缺口，未重复改动。
- 验证：`_checks-ai-b.ts`、`doc-links`、`check:selfplay:fast`（failures=0/rejected=0）通过；`tsc` 仅余既有 7 条旧错。
- 未完成：第 1 项剩余实现简化/人工窗口/大回合边界/反侧无懈转化窗口；第 4 项残余候选仅完成核对无新增代码改动。

## 第一百一十六批（昌豨反侧场牌无懈窗口）

- 反侧：新增 `canUseFanceAsNegate`，按 `fanceConditionPerm` 取效果组 0 当前映射的条件组（默认 A 组计入本阶段使用/获得牌，交换后可看 B/C 组）；`changxi-skills.ts` 钩子写 `fanceActivityUsedPhase/GainedPhase`；`canRespondNegate`、`respond-batch.ts` 无懈响应分支与 `local-ai.ts` 无懈候选接入场牌当【无懈可击】、移场牌入弃牌堆并写日志。
- 断言：`_checks-xunshu-zu.ts` 新增 4 条（默认排列不满足、交换后满足、成功抵消并移牌、日志记录）通过。
- 验证：`_checks-xunshu-zu.ts` 通过；`tsc` 仅 7 条既有旧错；`check:selfplay:fast` 20 局 failures=0/rejected=0/maxSteps=497/hashAgg=419cf4e06eb22687。
- 仍未完成：蓄谋/蓄逆①、指逆/炴营人工选择与火攻/火杀转化、同裳防具共享/装备效果摸牌、飏驹反向拼点、鹰视人工排序、大回合边界、来莺儿/张任曹芳文件头简化逐条落地。

## 第一百一十七批（飏驹文本核对）

- 核对 `generals.ts` 飏驹权威文本：只含摸牌阶段多摸 X 张与距离 -1，旧注释中的反向拼点末句不存在，清理过时注释；其余 6 项仍未落地，完整 regression 未补跑。
