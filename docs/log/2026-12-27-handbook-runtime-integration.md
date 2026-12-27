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
