# 更新日志

## 1.0.0 — 2026-11-02

首个整理发布版本。

### 游戏内容

- 单机大厅，支持统率三军（3v3）、斗地主、欢乐成双三种模式
- 统率三军支持洛书版（146 将）、平衡版（62 将）、2013 版（32 将）武将池，以及 156 张军争 / 108 张标准牌堆
- 规则 AI 具备出牌评分、公开信息记忆、结果预测与集火分析；不读取对手暗牌
- 本地对战（同一设备轮流操作）、随机种子复现、对局日志导出
- 离线单文件产物（构建生成，不纳入版本控制），武将原画已内嵌，页面标题为「三国杀单机版」

### 规则 AI

- 遗计（郭嘉）改为按主帅、缺牌、受伤程度分配全部遗计牌，不再固定给第一名队友
- 仁德（刘备）在队友手牌见底时也会发动
- 新增武将操作手册接口 `rendeOpportunity`、`pickYijiReceiver`，技能判定从 `local-ai.ts` 迁入 `general-playbook.ts`
- 500 局同种子自对弈：暖方胜局 296→308，104 局变化全部落在郭嘉或刘备相关对局

### 工程整理

- 版本号统一为 1.0.0
- 仓库仅保留源码、文档与必要资源，排除 `node_modules`、构建产物、调试脚本与 AI 审计日志
- 新增根级 `build:standalone`、`check` 脚本
- 离线构建产物（仓库根目录的 `SGSOffline.html`）不纳入版本控制
- 更新 README 与 `.gitignore`；BGM 不随仓库提供

### 依赖安全

- 执行 `npm audit fix` 修复间接依赖漏洞
- `react-router-dom` 升级至 7.18.5
- 通过 `overrides` 将 `qs` 固定到 6.17.1、`minimatch` 固定到 11.0.3
- `npm audit` 结果：0 个漏洞

## 问题修复台账

> 问题修复记录（按编号顺序排列；编号只用于条目互引，允许跳号）。

### F-001 文聘【镇卫】光环挂错对象（P1，已修复）

#### 文本

- 文聘-竞 `wenpin_zhenwei_jing`（原 id，已改为 `wenpin_jing_zhenwei`；[generals.ts:347](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L347)）：锁定技，对方角色计算与其他己方角色的距离时，始终 +1。
- 文聘 `wenpin_zhenwei`（[generals.ts:3177](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L3177)）：转移 / 无效版本，不是距离光环。

#### 修复前现状

[game-state.ts:569](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-state.ts#L569) 的距离管线用基 id 判定光环：

```ts
const wenpinAlly = allGenerals.find(g =>
    g.alive && g !== target && g.faction === target.faction &&
    hasSkillOnGeneral(g, 'wenpin_zhenwei')
)
```

而 `skillBaseId`（[generals.ts:4292](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L4292)）只处理中间的 `_jie_` / `_jing_`，不处理结尾的 `_jing`。结果是：

- `wenpin_jing` 查 `wenpin_zhenwei` → `false`，3v3 光环缺失。
- `wenpin` 查 `wenpin_zhenwei` → `true`，普通文聘误挂 3v3 光环。

只读探针（同一 3 人座次）：

```json
{
  "noProtector": { "distance": 1, "modifiers": [] },
  "baseWenpin": { "distance": 2, "modifiers": [{ "label": "镇卫", "value": 1 }] },
  "wenpinJing": { "distance": 1, "modifiers": [] }
}
```

#### 风险

不能只修 `skillBaseId`：修完后 `wenpin_jing` 会同时命中基 id 的转移 / 无效实现（[game-actions.ts:5815](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L5815)），把完全不同的技能串在一起。

#### 处理（2026-11-15）

按作者选择“改名分离基 id”执行：

1. 文聘-竞镇卫改为独立 id `wenpin_jing_zhenwei`（[generals.ts:347](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L347)），并登记到 `SEPARATE_BASE_SKILL_IDS`（[generals.ts:4291](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L4291)）；普通文聘保留 `wenpin_zhenwei`。
2. 距离管线查询新 id（[game-state.ts:569](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-state.ts#L569)）；普通文聘不再提供光环，竞版只提供光环。
3. 在 `skillBaseId` 中为该 id 增加独立基 id 例外，不全局取消 `_jing_` 归一（否则会影响 `zhugejin_jing_huanshi` 等共用实现的变体）。新增断言覆盖：竞版光环 +1、竞版自身不受光环、竞版拥有独立 id、id 不参与归一、竞版不拥有转移镇卫、普通文聘无光环、普通文聘保留转移镇卫、普通文聘不拥有竞版镇卫。
4. 验证：`npm run check` 全通过；`npx tsc -b` 通过；3v3 selfplay 20 局 0 失败。

### F-002 缓释日志写成鬼道（P2，已修复）

[turn-manager.ts:2296](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L2296) 的 `judgeInterveneSkillName` 返回类型包含 `'缓释'`，但函数体没有该分支，诸葛瑾-竞发动缓释时返回 `'鬼道'`。

只读探针：

```json
{ "skillName": "鬼道" }
```

#### 处理（2026-11-15）

在鬼道分支后补 `zhugejin_huanshi` → `'缓释'`（[turn-manager.ts:2300](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L2300)）。新增断言覆盖：诸葛瑾/诸葛瑾-竞的介入名、实际判定日志含 `【缓释】`。技能机制未改。

### F-003 同 id 重复定义导致文本遮蔽（P3，已修复）

以下技能 id 被多个武将重复定义，且描述不同；`getSkillDefById` 只取第一个命中：

- `lvbu_wushuang`：吕布、界吕布。
- `ganning_qixi`：甘宁、界甘宁、甘宁-竞。
- `zhaoyun_longdan`：赵云-竞、SP 赵云。

#### 处理（2026-11-15）

作者确认这三组变体“文本和实现没有区别”，差异只是措辞（例如“你可将” vs “你可以将一张”），实现共用同一段代码。因此不拆 id，按 `getSkillDefById` 的“取第一个定义”语义统一文本：

1. `lvbu_wushuang`：吕布为首定义，界吕布改用吕布文本（[generals.ts:3537](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L3537)）。
2. `ganning_qixi`：甘宁为首定义，甘宁-竞改用甘宁文本（[generals.ts:3582](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L3582)）；界甘宁原本已一致。
3. `zhaoyun_longdan`：赵云-竞为首定义，SP 赵云改用赵云-竞文本（[generals.ts:2421](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L2421)）。

实现代码、技能 id、归一规则均未改。新增 6 条断言：三组同名变体的 `{name, description, type, trigger}` 完全一致，且 `getSkillDefById` 返回首定义文本。`npm run audit:inventory` 的同 id 重复定义冲突从 3 组降为 0。

### F-004 变体实现核对队列（尚不是 bug）

首轮盘点列出 23 个“没有字面实现引用、只靠基 id 或武将 id 分支”的变体，文聘修复后剩 22 个，已在 [findings.md](file:///C:/Users/ASUS/MyProjects/SGSOffline/docs/audit/findings.md) 第 2 节逐条列出变体文本与基 id 文本。

反例说明为什么必须逐条确认：界张飞【咆哮】② 虽然搜不到 `zhangfei_jie` 分支，但实际由 `paoxiaoBonus` 实现（[game-actions.ts:23212](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L23212)），不是 bug。

### F-005 镇卫光环未校验攻击者阵营（P3，已修复）

[game-state.ts:569](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-state.ts#L569) 只校验“光环拥有者与目标同阵营”，没有校验攻击者是否为目标/光环拥有者的敌方。技能文本是“对方角色计算与其他己方角色的距离时”，同阵营角色互相计算距离时不应 +1。

#### 处理（2026-11-15）

距离管线补 `attacker.faction !== target.faction`（[game-state.ts:570](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-state.ts#L570)）。新增断言：同阵营距离无“镇卫”、跨阵营仍有 +1。

### 第二批（F-006 ~ F-011，已修复）

#### F-006 孙乾【说盟】文本写错（P1，已修复）

- 作者确认正确逻辑：赢 → 视为使用【无中生有】并按全场人数摸 2/3 张，触发谦雅；没赢 → 视为其对你使用【过河拆桥】，触发谦雅。对方无手牌不能作为拼点对象。
- 代码原本已按上述逻辑实现（[game-actions.ts:21223](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L21223) 起），错的是基础孙乾文本 [generals.ts:857](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L857)。
- 原“对方无手牌自动视为赢”的分支也删除：改为在消耗孙乾拼点牌前校验目标，目标无手牌/已阵亡则取消说盟并继续回合，避免白弃一张牌。

#### F-007 庞德【鞬出】（基础版）封锁【闪】的条件写错（P1，已修复）

- 文本与作者口径：弃到的牌“不为基本牌”即封锁【闪】。
- 基础庞德原本用 `category === EQUIPMENT`，现与界版统一为 `!== BASIC`（[game-actions.ts:20821](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L20821)）；界版仍额外获得【杀】次数上限 +1。
- 询问文案统一改为“若此牌不为基本牌则其不能出闪”（[game-actions.ts:6933](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L6933)）。
- 新增断言覆盖基础庞德弃非基本牌封锁 / 弃基本牌不封锁并交还【杀】。

#### F-008 凌统【旋风】缺少失去装备与一次失去多张的触发（P1，已修复）

- 基础文本：弃牌阶段弃置至少两张，**或失去装备区的牌后**；界文本：失去装备区的牌后，**或一次性失去至少两张牌后**。
- 原实现只在弃牌阶段触发，且没有 `lingtong_jie` 分支。
- 处理：
  1. 新增 `triggerXuanfeng`（[game-actions.ts:1663](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L1663)）统一发起询问，弃牌阶段与失去牌检测共用。
  2. `syncCardState` 增加 `syncXuanfengLosses` 差集检测（[game-actions.ts:2465](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L2465)）：装备区任意牌离开即触发；界凌统额外支持一次失去 ≥2 张（手牌 + 装备）。
  3. 弃牌阶段走原有入口，触发后推进旋风基线，避免同一次弃牌被差集重复询问。
- 作者确认“可重复选同一角色”是正确规则，选目标循环未改。
- 新增断言：基础失去装备触发、基础非弃牌阶段失去两张手牌不触发、界一次失去两张触发。

#### F-009 界夏侯渊【神速】三项偏差（P1，已修复）

文本见 [generals.ts:2149](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L2149)，实现见 [game-actions.ts:12538](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L12538)：

1. ② 成本校验：询问时若无装备区牌且无手牌装备，不再提供任何含②的选项（[turn-manager.ts:1103](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L1103)）；结算时通过 `removeCardFromHandOrEquip` 弃置，装备区离场会走 `clearEquipSlot`、白银狮子回复、枭姬等联动，手牌装备也可作为成本。
2. 每项视为的【杀】改为逐张弹出 `SKILL_SHENSU_TARGET` 让玩家选目标（[game-actions.ts:21652](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L21652)），不再自动选体力最低的敌人。
3. 作者确认 ③ 翻面后**仍要执行弃牌阶段**，因此不补 `skipDiscardPhase`；修正技能文本为“3.翻面”，选项文案同步（[generals.ts:2149](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L2149)）。
4. 未选①只选②时，出牌阶段跳过标记原会随后续【杀】的响应丢失；改为暂存 `shensuSkipActionPending`，由 `beginActionPhase` 入口消费并直接进入弃牌阶段。
- 新增断言：无装备不提供②、手牌装备可作为②成本、只选②仍跳过出牌阶段、③只翻面、逐张选杀目标、文本不再写跳过弃牌阶段。

#### F-010 基础程普【醇醪】只能用一次（P2，已修复）

- 文本要求“若你的武将牌上没有‘醇’”才能放置；原实现用永久布尔 `chunlaoPlaced`，首次放置后不再询问。
- 删除该标记，改为 `(general.generalPile?.length ?? 0) === 0`（[turn-manager.ts:3390](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L3390)），并从 `shared` 的 `GeneralInstance` 移除 `chunlaoPlaced`。
- 新增断言：武将牌上无“醇”时询问、已有“醇”时不询问。

#### F-011 界程普【醇醪】用疠火 id 识别界形态（P3，已修复）

- 原在 [game-state.ts:721](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-state.ts#L721)、[game-actions.ts:20954](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L20954)、[turn-manager.ts:3391](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L3391) 用 `chengpu_jie_lihuo` 判断界/基础醇醪。
- 统一改为 `chengpu_jie_chunlao`；失去【疠火】不再影响醇醪形态。
- 新增断言：界程普失去疠火后不进入基础版结束阶段放置，且弃置【杀】仍按界版收集“醇”。

#### F-012 诸葛瑾【缓释】误加同阵营限制（P2，已修复）

[turn-manager.ts:2338](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L2338) 原限定 `g.faction === judgingGeneral.faction`，但基础与竞版文本均为「一名角色的判定牌生效前」，作者确认可对任何角色发动。已删除阵营限制，保留「只能用手牌」。
- 新增断言：可介入其他阵营角色的判定。

作者随后补充：基础与竞版缓释均可选择**装备区**的牌。处理（2026-11-15）：
- 两次改判统一改用 `removeCardFromHandOrEquip`（[game-actions.ts:21153](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L21153)），装备离场走 `clearEquipSlot` 及枭姬等联动；`findJudgeIntervenor` 的候选条件本就允许装备区有牌。
- 文本补「你的手牌和装备区」（[generals.ts:62](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L62)、[generals.ts:2957](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L2957)），询问文案同步。
- AI 候选池与界面选牌池加入装备区（[local-ai.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts)、[GamePage.tsx](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx)）。
- 顺带修正：缓释交出的红牌属于「出牌阶段外失去红色牌」，现在会触发基础诸葛瑾【明哲】（锁定技）摸牌；旧实现手牌分支直接 `splice`，漏掉了该联动。
- 新增断言：装备区有牌时仍可介入、装备区的牌可作为替换牌并从装备区移除、缓释后明哲触发。

### F-013 夏侯惇-竞【刚烈】重复询问（P2，已修复）

[game-actions.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts) 的伤害结算会同时命中基础刚烈与竞版刚烈两个分支（基础分支查询基 id 时被归一命中），实测排队 `["xiahoudun_jing_ganglie","xiahoudun_ganglie"]`；濒死救回后的 `triggerDamagePassiveSkills` 又只补基础刚烈。

处理（2026-11-15，作者确认「其他按你说的来」）：新增 `queueGangliePrompts`（[game-actions.ts:5144](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L5144)），`dealDamage` 与 `triggerDamagePassiveSkills` 共用：
- 竞版优先：拥有 `xiahoudun_jing_ganglie` 时只排队竞版询问（不要求伤害来源）。
- 基础版需实际拥有 `xiahoudun_ganglie` 且存在伤害来源才排队，避免对无此技能的角色误弹询问。
- 每受 1 点伤害排队一次。
- 新增断言：竞版仅一条竞版询问且不叠基础版、基础版仅一条基础询问。

### F-014 界姜维【挑衅】目标【杀】未计入【无双】（P2，已修复）

界姜维挑衅令目标出的【杀】固定 `requiredDodges: 1`，未计入目标【无双】（乱武分支已计入）。

处理（2026-11-15）：改为 `hasSkill(targetGeneral, 'lvbu_wushuang') ? 2 : 1`（[game-actions.ts:21863](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L21863)）。
- 新增断言：无双目标出杀后，姜维侧【闪】要求为 2。
- 后续（P2）已把该【杀】接入完整用牌管线，详见「第七批（P2）」。乱武分支仍保持简化结算。

### F-015 预算基准从未真正测到搜索决策（P3，已修复）

`npm run bench:budget` 的输出里每一行都是 `search=null`，也就是说这个标定脚本从来没测到过
宏动作搜索：它取 `playable.slice(-6)`，拿到的是每局末尾那几步残局快照，候选不足以凑出两条
宏线，`reps.length < 2` 直接跳过搜索。脚本本身不报错，只是所有耗时数字都没有意义。

处理（2026-11-18）：

- 采集阶段记录每个快照的规则候选数；测量阶段优先取候选 ≥3 的快照，再按等距抽样覆盖整局，
  不再只测末尾。
- 未进入搜索的决策计入「跳过」并打印，不再静默丢失。
- 覆盖四条路径并报告 p50 / p95 / max：`normal`（抬满血避开斩杀窗口）、`critical`
  （敌方压到 1 血强制斩杀窗口）、`top-k`（`macro_rep_topk`）、`deep`
  （`macro_pimc_deep` + `opponent_expectimax`，用响应节点的节点上限收口）。
- 每条路径分别报告简单 / 复杂决策的 p50、p95、max 与超时次数，并核对深档节点数 ≤ 5400。

验证（2026-11-18，`node scripts/run-engine-checks.mjs checks/engine/_budget-bench.ts --runs=2 --picks=3`）：

| 路径 | 搜索次数 | 档位 | 决策 p50 | p95 | max | 超时 |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| normal | 3 | 简单 | 150ms | 177ms | 177ms | 0 |
| critical | 3 | 复杂 | 2200ms | 4077ms | 4077ms | 0 |
| top-k | 3 | 简单 | 275ms | 301ms | 301ms | 0 |
| deep | 1 | 复杂 | 4939ms | 4939ms | 4939ms | 0 |

深档一次决策实测节点 5280，未越过 `DECISION_NODE_CAP.complex = 5400`。

### F-016 爬塔战斗停在第 2 大回合开头、没有任何按钮（P1，已修复）

#### 依据

爬塔文档把「一轮」定义为我方全员各行动一次（[docs/design/roguelike-mode.md](file:///C:/Users/ASUS/MyProjects/SGSOffline/docs/design/roguelike-mode.md)），
没有主帅 / 前锋的选择环节；界面也按这个口径关掉了「选择行动单元」面板
（[GamePage.tsx:315](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L315) 的 `!rogue`）。

#### 修复前现象

爬塔战斗（普通战斗，我方张飞、敌方赵云-竞）走到 `═══ 第 2 大回合开始 ═══ 先手方：暖色方`
就停住：手牌区只剩「整理手牌」，出牌 / 结束回合 / 放弃响应一个都不显示，敌方也不动。

原因：爬塔建局用的是 `GameMode.CLASSIC`（[roguelike-battle.ts:570](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/modes/Roguelike/roguelike-battle.ts#L570)），
回合轮转走 3v3 的座次流程。`startNewRound` 把 `activeGeneralIndex` 置成 -1 等着「选行动单元」
（[turn-manager.ts:158](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L158)），
轮到先手方是我方时既没有面板可点、`aiAct` 也不会替人类选（`aiChooseUnit` 只认自己那一方），
`runSteps` 拿到 `advanced=false` 就 `reveal(); return`，计时链断掉，整局永久停死。

#### 只读探针输出

`.batch/probe-rogue-turn.ts`（模拟界面驱动：AI 只替敌方，玩家每个出牌阶段直接结束回合）：

```text
大回合=1 step=5 firstMover=warm active=2(zhaoyun_jing) 行动方=cool phase=action pending=0
大回合=2 step=0 firstMover=warm active=-1(-) 行动方=warm phase=turn_start pending=0
>>> 停在「无人行动」
═══ 第 2 大回合开始 ═══ 先手方：暖色方
```

#### 改动位置

- [roguelike-battle.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/modes/Roguelike/roguelike-battle.ts)：新增 `autoPickRogueUnit`，
  在交互局的 `session.beforeAct()` 里先替我方把 step 0/2/4/5 的单元选掉（第一单元主帅先动，剩余半轮给边锋并按座次排顺序）。
  敌方那半轮仍由规则 AI 自己选。界面侧不改：爬塔继续不画这块面板，只把注释改成说明「由模式层自动排定」。
- [checks/modes/Roguelike/_checks-roguelike.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/checks/modes/Roguelike/_checks-roguelike.ts)：新增「大回合轮转」一节，
  按界面的驱动方式跑一场最小战斗，锁住「大回合边界不需要人类选行动单元」「第 2 大回合我方角色能正常开始回合」。

#### 验证

```bash
node scripts/run-engine-checks.mjs checks/modes/Roguelike/_checks-roguelike.ts
```

修复前：`FAIL 大回合切换后我方不需要手动选行动单元 —— 大回合 2 step 0 行动方 warm 停在「无人行动」`；
修复后：`ok 大回合切换后我方不需要手动选行动单元`、`ok 第 2 大回合我方角色能正常开始回合`。

### F-017 弃牌阶段手牌只能选一张（P1，已修复）

#### 修复前现象

- 弃牌阶段手牌数超过上限，界面提示「需弃 N 张 · 已选 M 张」，但点第二张手牌时没有任何反应。
- 原因：[GamePage.tsx](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx) 的 `handSelectionLimit`
  只在 `isActionPhase` 分支里放开多选；`isDiscardPhase` 落到文末的 `return 1`，
  `handleCardClick` 的 `selectedCardIds.length >= handSelectionLimit` 直接把第二张拦掉。
  `discardNeed` 已经按 `getHandLimit` 算好，只是没接到选择上限上。

#### 改动位置

- [GamePage.tsx:462](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L462)：`isDiscardPhase && isMyTurn && !activeSkillId`
  时返回 `Math.max(1, discardNeed)`，与「弃置所选」按钮的 `discardNeed` 校验同一口径。

#### 验证

- 界面无法在引擎检查里断言（没有 React 测试夹具），改后 `npx esbuild src/pages/GamePage.tsx` 语法通过；
  手动路径：进入弃牌阶段 → 连续点选多张 → 「弃置所选」一次提交，引擎按整批弃牌。

### F-018 拖拽落到范围外目标仍按扫过的目标出牌（P1，已修复）

#### 修复前现象

- 拖拽出牌时，拖到攻击范围外的敌人身上松手，牌会打给拖动途中扫过的唯一合法目标（常见是队友）。
- 原因：`processPoint` 只在命中合法目标时 `selectTarget`；扫过之后再经过范围外/不合法武将时
  不会清掉已有目标。`finish` 只要 `readSelection().targets` 非空就 `emit.useCard`，
  于是「拖给够不到的敌人」被解释成「拖给路径上唯一合法的人」。

#### 改动位置

- [GamePage.tsx:1260](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L1260)：单目标牌扫到不合法武将
  （范围外/不可选）时撤掉已扫目标并重画指示线，拖动过程中就能看到目标脱开。
- [GamePage.tsx:1379](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L1379)：`finish` 用松手点的
  `.general-panel` 取 `dropIdx`，落在 `allowedSet` 之外（含攻击范围外）时记 `droppedOnIllegalGeneral`。
- [GamePage.tsx:1415](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L1415)：该情况按取消处理
  （清选中、牌飞回手牌位），不再沿用扫选目标。

#### 验证

- 手动路径：装备距离外目标 → 拖【杀】穿过队友落到该敌人身上松手 → 不出牌、不误伤队友；
  落回攻击范围内的敌人则正常出牌。

### F-019 火攻优先打满血郭嘉（卖血有收益）（P2，已修复）

#### 修复前现象

- AI 手里有【火攻】时，即使满血郭嘉不是集火目标，也会因为「明牌花色刚好齐、命中率 1.0」
  被排到第一个目标；其他普通目标命中率 0.875 反而排在后面。
- 原因：[local-ai-play-candidates.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai-play-candidates.ts)
  的 `severity` 在 `useDamageAppetite` 关闭时直接写死 14，既不算 `damageBackfire`
  （郭嘉遗计 +10），也不像【杀】那样叠加集火加权。

#### 只读探针输出

`.batch/probe-fire-attack.ts`（暖方张飞持火攻+两张黑桃闪；冷方郭嘉一张已知方块、马超三张未知）：

```text
修复前：LOG: 【张飞】对【郭嘉】使用♦Q【火攻】 | 询问无懈可击...（火攻 → 郭嘉）
修复后：LOG: 【张飞】对【马超】使用♦Q【火攻】 | 询问无懈可击...（火攻 → 马超）
```

#### 改动位置

- [local-ai-play-candidates.ts:326](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai-play-candidates.ts#L326)：排序改为
  `chance × severity + focusBias(index)`，与【杀】的目标排序同一口径。
- [local-ai-play-candidates.ts:342](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai-play-candidates.ts#L342)：非斩杀目标的
  `severity` 在实验关闭时按 `14 - damageBackfire(g)` 计算；斩杀目标仍按 14 计。
- [local-ai-play-candidates.ts:348](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai-play-candidates.ts#L348)：排序前先剔除
  `chance < 0.5` 的候选，避免集火加权把低命中目标顶到第一后整张火攻白扔。

#### 验证

- 新增断言：[checks/engine/_checks-ai.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/checks/engine/_checks-ai.ts)
  「火攻不优先打满血郭嘉（卖血有收益），先打普通目标」；修复前失败，修复后通过。

### F-020 乱斗池第八批接入（7 名武将 / 14 个技能）（已实现）

#### 文本依据

「乱斗池武将调整 · 增加」设计稿：SP诸葛亮【并驱】【燔心】、谋周瑜【醉锋】【顾曲】、
界左慈【役魂】【新生】、SP甘宁【奇袭】【奋威】、星丁奉【荡尘】【翦羽】、
星诸葛瑾【尊谏】【弘雅】、势赵云【武翊】【振翼】。

#### 改动位置

- [brawl28-skills.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/brawl28-skills.ts)：14 个技能的结算与响应注册（新建）。
- [generals.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts)：7 名武将定义、`BRAWL_POOL_IDS` 登记、
  `MODE_GRANTED_SKILL_DEFS` 增补【狂暴】【无谋】。
- 接线：`setup` / `local-match` / `turn-start-phase` / `turn-action-phase` / `turn-end-phase` /
  `dying` / `card-use` / `respond` / `damage-triggers` / `base` / `legal-actions` / `game-actions/index`。
- [skill-packages.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/skill-packages.ts)：`brawl28-skills`
  登记进 `SKILL_PACKAGES`，依赖由 `registerSkillPackages` 统一注入（入口不再自己拼回调对象）。
- 配套：[general.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/shared/src/types/general.ts) 标记字段、
  [skill-buttons.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/game/skill-buttons.ts) 主动技按钮、
  [skill-state.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/skill-state.ts) 次数耗尽判定、
  [local-ai-play.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai-play.ts) 主动技报价、
  [local-ai.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts) 技能价值分、
  [general-archetypes.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/general-archetypes.ts) 流派、
  [position-roles.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/position-roles.ts) 定位、
  `docs/武将标签/generals-tags.xlsx` 十维标签（7 行）。

#### 已记录的口径偏差

- 并驱：双方声明后，各自「半数手牌」由引擎取价值最低的 ceil(手牌/2) 张作为代价；需目标的锦囊由使用者选目标。
- 弘雅：改为询问式，详见 F-160。
- 新生：授予到的技能「仅能发动一次」，详见 F-160。
- 武翊第 4 条「手牌数始终为 4」按「手牌上限恒为 4」实现（`handLimitOverride = 4`）。
- 醉锋的「其可以将此牌当【酒】对你使用」实现为目标弃置该展示牌并获得【酒】效果（`wineDrunk = true`）。
- 荡尘「额外结算一次」：判定点数为 X 的倍数时，【杀】再走一次 `useVirtualSlash`，普通锦囊再走一次
  `executeVirtualTrick`（同牌名 / 花色 / 点数、单目标）。
- 无谋在引擎层是「使用前拦截」（没有“暴怒”则报错「此牌无效」），不走否定链路。

#### 验证

- 新增断言：[checks/engine/_checks-brawl28.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/checks/engine/_checks-brawl28.ts)
  （池子登记、授予链、醉锋唯一花色、奇袭额度、尊谏弃花色、弘雅代选、役魂、武翊四档、振翼、无谋、AI 评分），
  已在 `checks-manifest.json` 登记。
- `npm run check -- brawl28` 全部通过；`npx tsc -b` 通过。

### F-160 弘雅改为询问式、新生补一次性限制（P2，已实现）

#### 文本依据

- 星诸葛瑾【弘雅】：成为其他角色使用牌的目标时，你可以重铸一张点数大于此牌的手牌，令此牌对你无效。
- 界左慈【新生】：你可从“未登场武将”获得一个技能，该技能仅能发动一次。

#### 修复前现状

- 弘雅在 [card-use.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/card-use.ts) 的结算链里由引擎
  代选「点数最小且仍大于来牌」的手牌，玩家既不能拒绝也不能挑牌，等于强行发动。
- 新生只记录进 `xinshengGranted`，发动后技能仍留在 `acquiredSkills` 里，可以反复使用。

#### 改动位置

- [brawl28-skills.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/brawl28-skills.ts)：
  `maybeHongya` 换成挂起式 `maybeHongyaDefer` + `askNextHongya` / `nextHongyaOrResume` / `resumeHongyaUse`；
  新增两段响应 `zhugejin_xing_hongya`（确认 / 放弃）与 `zhugejin_xing_hongya_pick`（挑牌，候选为点数更大的手牌）；
  `Brawl28Deps` 增 `resumeCardUse`。
- [card-use.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/card-use.ts)：
  弘雅挂起点移到【求援】之后、无谋 / 顾曲 / 役魂之前（带 `__hongyaResume` 时跳过，避免重复扣标记）；
  逐目标结算前按 `__hongyaInvalid` 剔除被无效的目标，剔除后无目标则整张牌取消。
- [index.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/index.ts)：`SKILL_PACKAGE_DEPS`
  注入 `resumeCardUse`（走 `handleUseCardImpl`，避免 card-use 与 brawl28 互相 import 成环）。
- [skill-use.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/skill-use.ts)：照【评鉴】的写法，
  发动成功后若技能在 `xinshengGranted` 且为主动技 / 主动触发技，则从 `acquiredSkills` 与 `xinshengGranted` 一并移除并打日志。
- AI：`respondSkillActivateConfirm` 对弘雅按「来牌是否敌方」决定（敌方牌才发）；
  `respondSkillPickCard` 对弘雅挑点数最低的候选，只剩一张且价值 ≥ 10 时改为放弃。

#### 口径说明

- 弘雅每位持有者每轮只被问一次（放弃也计入），多名持有者依次询问，全部问完才恢复结算。
- 新生的一次性限制只覆盖 `handleUseSkill` 成功路径（主动技与主动触发技）；锁定技、被动触发技不在该路径，
  与【评鉴】同口径。

#### 验证

- `checks/engine/_checks-brawl28.ts` 弘雅断言改为驱动真实用牌链：挂起询问 → 确认 → 挑牌 → 目标剔除 / 整张取消 → 同轮不再问；
  AOE（南蛮入侵）多目标逐个问也覆盖；新生断言锁「发动一次后失去、之后不能再发动」。
- `npx tsc -b` 通过；`npm run check -- brawl28` 全部通过。

### F-161 探锋 / 嚣翻 目标与额度候选不合法，自对弈无限重试卡死（P1，已修复）

#### 文本依据

- 探锋（族陆景）：出牌阶段限一次，你可以视为使用一张【杀】。
- 嚣翻（彭羕）：出牌阶段，你可以观看牌堆底 X+1 张牌，使用其中一张。

#### 修复前现状

- [skill-resolve.ts:1705](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/skill-resolve.ts#L1705) 的探锋候选只按
  「活着且不是自己」筛，把攻击范围外的角色也发给询问；AI 按「残血敌人」挑人，必然挑到范围外，
  `useVirtualSlash` 报「距离太远」、处理器把 `tanfengPhaseKey` 清空退回，AI 再报价、再问、再拒，无限循环
  （seed 2988 30s 超时；日志里 `lujing_zu_tanfeng_target` 同一询问刷屏，`放弃也被拒绝：当前没有待响应的事件`）。
- [xiaofan-usable.ts:19](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/xiaofan-usable.ts#L19) 判断牌堆底的【杀】能否使用时
  只看距离、不看次数额度，出牌阶段额度已用完仍把该【杀】放进「可使用」选项；AI 选定后
  `handleSlashUse` 报「每回合最多使用 1 张【杀】」，嚣翻重新发起、同一张牌无限重试
  （seed 2970 30s 超时）。

#### 改动位置

- [card-play-tail.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/card-play-tail.ts)：
  新增 `slashTargetsInRange(state, general)`（`virtualSlashTargetIndices` + 攻击范围过滤，认【侻失】无距离）。
- [skill-resolve.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/skill-resolve.ts)：探锋改用 `slashTargetsInRange`，
  没有范围内目标时报「攻击范围内没有可选目标」，不再生成必然被拒的询问。
- [xiaofan-usable.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/xiaofan-usable.ts)：视为【杀】的分支改用
  `slashTargetsInRange` 判距离，并补 `slashIgnoresQuota / slashQuota` 判次数额度——额度用尽时该牌不进可选项。

#### 验证

- 新增断言（`checks/engine/_checks-skills-4b.ts`）：
  - 「探锋：候选只含攻击范围内的角色」（同时要求候选严格少于全部存活其他角色，确保真的过滤掉了人）；
  - 「嚣翻：出杀额度用尽时【杀】不可选」/「嚣翻：额度未用尽时【杀】可选」。
- 复现种子直接复跑：seed 2970、2988 均正常结束（原先各卡满 30s）。
- 自对弈冒烟：种子 2940–2979、2980–3019 各 40 局，卡死 0 / 超时 0 / 崩溃 0；
  2980 段有 1 次拒绝（seed 3005，`use_card` 的【杀】没有目标，阵容含神吕布，与本次两技能无关）。


### F-162 无谋把锦囊当【杀】用时的目标数 / 距离 / 重铸三处口径不一致（P1，已修复）

#### 文本依据

【无谋】（神吕布，锁定技）：你的普通锦囊牌只能当作普通【杀】使用或打出；你以此法使用的【杀】
指定的目标数等同于转化前普通锦囊牌指定的目标数。重铸不是「使用」，无谋管不到。

#### 修复前现状

seed 3005（神吕布把【借刀杀人】当【杀】用，`targets=[2,1]`，即持刀者族荀谌、被杀者界满宠）连续两种被拒：

1. `handleSlashUse` 用 `slashMaxTargets`（无方天/短兵时为 1）判目标数，直接返回「【杀】需要指定一个目标」。
2. 放开目标数后，同一张牌又被【杀】的距离判定拒掉：神吕布攻击范围 1，够不到座次 2 的持刀者。
   这条是引擎的正确口径——错在 [local-ai-play.ts:188](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai-play.ts#L188)
   的借刀报价分支只走 `borrowSwordPairOk`（校验「持刀者范围内」），完全不管无谋会把这张牌变成受距离限制的【杀】。

同时 seed 3002 暴露第三处：`card-use.ts` 的无谋转化在重铸分支之前，神吕布重铸【铁索连环】被当成
空目标的【杀】，同样报「【杀】需要指定一个目标」。

#### 改动位置

- [card-use.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/card-use.ts)：无谋转化分支加
  `!data.extra?.recast` 前置，重铸不再进入【杀】结算；转化出的牌带 `slashMaxTargetsOverride = targets.length`。
- [card-play.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/card-play.ts)：`slashMaxTargets`
  认 `card.slashMaxTargetsOverride`（取 `max(常规上限, 覆盖值)`），其余【杀】上限逻辑不变。
- [shared/src/types/cards.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/shared/src/types/cards.ts)：新增可选字段
  `slashMaxTargetsOverride`（含口径注释）。
- [legal-actions.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/legal-actions.ts)：`borrowSwordPairOk`
  在无谋命中时改口径——「持刀者必须有武器 / 被杀者须在持刀者范围内」都不再适用，改为两名目标都必须是
  【杀】的合法目标（`targetAllowed` + 攻击范围，认虎啸无距离）。

#### 验证

新增断言（`checks/engine/_checks-brawl29.ts`，均「修复前会失败」）：

- 「无谋：借刀杀人当【杀】用可指定两个目标」+「两个目标各自进入【闪】响应」；
- 「无谋：够不着持刀者时借刀不能报价」/「够得着时借刀的两个目标都可报价」；
- 「无谋：铁索连环重铸不受无谋拦截」+「重铸后摸到牌且不进入【闪】响应」。

复跑：seed 3005 `rejected=0`、seed 3002 `rejected=0`；`_checks-brawl29.ts` 全部通过；`npx tsc -b` EXIT=0；
自对弈冒烟 2940–2979、3020–3059 各 40 局 0 拒绝，2980–3019 40 局仅余 seed 2998 的
「【无前】：防具牌失效，无法使用八卦阵」2 次拒绝（属同批第九批「无前」改造的 AI 报价侧，未在本次处理）。


### F-180 武将改名后的 id / 原画挂接（P2，已实现）

#### 文本依据

作者口径：`诸葛瑾-竞` → **诸葛瑾**、`黄权-竞` → **黄权**、`张翼-竞` → **SP张翼**，
并明确「id 也要动、原画重新挂接」。

#### 修复前现状

- 三名武将的 id 仍带 `_jing` 后缀（`zhugejin_jing` / `huangquan_jing` / `zhangyi_jing`），
  但 `public/generals` 里已经是新名的图（`zhugejin.webp` / `huangquan.webp` / `zhangyi_sp.webp`），
  `GENERAL_IMAGE` 还指向已被删掉的 `*_jing.webp` —— 三名武将会裂图。
- 将池 / 流派 / 定位 / AI 权重 / 爬塔敌将 / 竞技场羁绊等 20 个文件仍写着旧 id。

#### 改动位置

- `client/src/engine/generals.ts`：三名武将的 `id` 改为 `zhugejin` / `huangquan` / `zhangyi_sp`（显示名上一轮已改）。
- 全仓 id 字符串按「完整 id 边界」替换（`*_jing_<技能>` 的技能 id 不动，理由见下）：
  `client/src`（generals / generalImages / general-meta / general-archetypes / position-roles /
  position-score / local-ai / ai-taunt / skill-buttons / Roguelike 敌将表）、`client/checks`（流派 / 武将 /
  引擎规则 / 奇数题 / 技能文本）、`docs/design`。生成物 `general-tags.ts` 由 `npm run tags:gen` 重出。
- `client/src/data/generalImages.ts`：三条映射改指新图（`/generals/zhugejin.webp`、`huangquan.webp`、`zhangyi_sp.webp`）。
- `docs/武将标签/generals-tags.xlsx`：`武将名` 列改为新名（`sheet1.xml` 原位替换，公式与缓存列不动）。
- 技能 id 保持原样（`zhugejin_jing_huanshi` 等、`zhangyi_jing_dianjun` 等）：
  `zhugejin_huanshi` / `zhugejin_hongyuan` / `zhugejin_mingzhe` 已被界诸葛瑾占用（两者文本不同、
  不能共享 id），`zhangyi_jing_*` 已在 `_variant-check.ts` 的 `VARIANT_ONLY_SKILL_IDS` 登记为独有技能。
- `client/checks/engine/_archetypes-check.ts`：主分类指纹因 id 变化从 `ac509dcb` 变为 `0b5e83c2`（386 条顺位与分类未动）。
- 原画补齐：作者新放进来的 `xunshi_zu.png`（族荀谌，文件名与 id 不符）转成 `xunchen_zu.webp`（旧图备份在
  `.batch/art-src/xunchen_zu.old.webp`），`huangquan_mou.png`（谋黄权，武将尚未实装）转成 `huangquan_mou.webp`
  并登记进 `_images-check.ts` 的 `PENDING_GENERAL_ART`；两个 PNG 源文件归档到 `.batch/art-src`。

#### 验证

- `npx tsc -b` EXIT=0。
- `_images-check.ts`（原画资源）全部通过：映射 381 条、目录 382 个文件，`*_jing.webp` 的失效指向已清零。
- `_skill-id-check.ts`、`_variant-check.ts`、`_archetypes-check.ts` 全部通过。
- `npm run check` 全量通过；`npm run tags:gen` 输出 332 名武将（既有告警「统率暖边先动（暖 B）」仍为表内缓存列漂移，未处理）。


### F-020 貂蝉有合适目标时不发动离间（P1，已修复）

#### 文本依据

【离间】：出牌阶段限一次，弃置一张牌，选择两名男性角色，视为后者对前者使用一张【决斗】。

#### 修复前现象

- 对面有两名以上男性角色、手里也有牌，貂蝉整个出牌阶段都不报【离间】。
- 原因：代价牌用 `keepValue(c) <= 70` 过滤，而 `keepValue` 是带情境加成的绝对值：
  拆桥≈76、杀≈80、闪≈90、桃≈100，实战手牌几乎全部落在门槛外，只剩酒和廉价装备
  能当“废牌”。没有“废牌”时整条候选直接不报价。
- 口径错了：离间换来的是一张【决斗】，收益应按决斗估值（`BASE_SCORE.duel` + 期望伤害 +
  目标价值），远高于任意一张手牌的保留值；不该反过来让手牌价值一票否决。

#### 只读探针输出

`.batch/probe-lijian.ts`（貂蝉手里只有【桃】【闪】，对面曹操/马超/郭嘉各一张手牌）：

```text
修复前（同构局、手牌=拆桥+闪+杀）：keys: dismantle ——整回合没有 skill:lijian
修复后（手牌只剩桃+闪）：keys: skill:lijian
        scores: skill:lijian:97
        LOG: 【曹操】【离间】视为对【马超】使用一张【决斗】
```

（旧口径下桃+闪更极端：连一张 ≤70 的牌都没有，候选直接为空。）

#### 改动位置

- [local-ai-play.ts:784](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai-play.ts#L784)：代价牌取保留值最低的一张，
  不再按 `keepValue <= 70` 卡门槛；唯一例外是残血时手里只剩最后一张【桃】。
- [local-ai-play.ts:791](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai-play.ts#L791)：报价改成决斗口径——
  `predictDuel(t2 → t1)` 的期望伤害 + `terms(t1)` 目标价值，分数落在 90+，不会被拆桥/留牌挤掉。

#### 验证

- 断言「貂蝉有合适目标时发动离间（手牌再值钱也换）」：手牌只有桃+闪，修复前不发动，修复后发动；
- 探针复算：离间 97 分 > 拆桥 86 分，先手打出离间。

### F-021 装备区不显示花色点数（P2，已修复）

#### 修复前现象

- 武将卡右侧的装备条只显示「类型图标 + 双字简称」，花色点数只在悬停气泡里。
  顺手牵羊、拆装备前的花色判断要逐个悬停，读不出信息。
- [display-parts.tsx](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/game/display-parts.tsx)
  的装备条只渲染 `icon + equipShortName(card.name)`。

#### 改动位置

- [display-parts.tsx:273](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/game/display-parts.tsx#L273)：拆成两行，
  第一行名称，第二行 `suitSymbol(card.suit) + valueName(card.value)`（如 `♠5`、`♥K`）。
- [GamePage.css:607](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.css#L607)：装备格改竖排两行，
  新增 `.equip-name`，`.equip-meta` 收紧字号与行高，窄屏 38px 条宽下也不截断。

#### 验证

- `npx esbuild src/pages/game/display-parts.tsx` 通过；装备条逐项显示「图标简称 + 花色点数」，
  悬停气泡与 `title` 不变。

### F-022 塔防难度选了不生效（P1，已修复）

#### 依据

设计稿 §5：难度 0–5 累积生效（0 战后回 1 点体力；1 敌人初始手牌 +1；2 再 +1 摸牌；3 再 +1 体力上限；
4 精英 / 首领追加一条随机敌方战法；5 首领战封印我方一个技能）。

#### 修复前现象

- 开局页选完难度，`createTdRun` 把数字记进 `run.difficulty`，但 `beginRingField` 调 `createField`
  时没有把它带下去，`tdDifficultyModifiers()` 全仓无人调用——选 0 和选 5 打出来完全一样。
- `_selfplay-td.ts` 的批量基线因此在难度 0–5 上得到同一组数字，P6 校准没有可比较的轴。

#### 改动位置

- [td-battle.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/modes/TowerDefense/td-battle.ts)：`TdFieldState.difficulty`，
  `createField` 收 `opts.difficulty`；`applyFloorResult` 在难度 0 时给存活我方回 1 点体力。
- [td-run.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/modes/TowerDefense/td-run.ts)：`beginRingField` 把 `run.difficulty` 带进战场。
- [td-layer-runner.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/modes/TowerDefense/td-layer-runner.ts)：
  `beginTdLayerBattle` 按难度映射 `enemyExtraHand / enemyExtraDraw / enemyExtraMaxHp / enemyTactics`；
  难度 4 只给精英与首领，战法从有真实结算效果的条目里按种子确定性抽；难度 5 首领战封印我方一个技能
  （技能最多者优先，写入战斗简报）。顺带把塔防的层战法按 key→label 接进 `tacticEffects`，战法不再是空表。
- [TowerDefensePage.tsx](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/modes/TowerDefense/TowerDefensePage.tsx)：
  难度下拉带累积说明，默认 0；顶栏显示难度；`startFloorBattle` 传 `difficulty / kind / tactics`。
- [GamePage.tsx](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx)：单层战斗信息条加「难度 n」。
- 检查：`_checks-td-data.ts` 的 `[难度修正表]` 7 条；`_checks-td-battle-play.ts` 的 `[难度修正：敌人侧]` 9 条 +
  `[难度 0：战后回复]` 2 条；`_checks-td-battle.ts` 信息条难度 1 条。

#### 验证

- `npm run check -- _checks-td-data` / `_checks-td-battle-play` / `_checks-td-battle` 全过；
  难度 1 敌人初始手牌比难度 0 多 1，难度 3 全体体力上限 +1，难度 4 精英层多一条战法且普通层没有，
  难度 5 首领战 `acquiredSkills` 比难度 4 少 1。

### F-023 塔防环内相持卡死到轮数上限（P1，已修复）

#### 依据

设计稿 §2.2「战斗阶段」：一层打到回合上限仍未分胜负算一次相持，同一层连续 2 场相持后本层敌人无视牵制强行上行一层。

#### 修复前现象

- 难度 0、40 局批量里有 7 个环被 `runRing` 的轮数上限（`waves.length + 30`）截断：同一层每轮开一场对局，
  双方都打不死，环既不"清空"也不"失守"，只能一直拖到 34 轮，`stoppedByRoundCap` 计数非 0。
- 补上相持破阵后剩 4 个（seed 1009 / 1011 / 1018 / 1037）。对局结束后的现场快照显示敌人停在某一层、
  该层没有守军、也没有战斗，但它就是不上行——成因是程序玩家每轮对这只敌人用【退驻】（下移一层），
  敌人在 raid 阶段被 `recheckResident` 推上上层、部署阶段又被推回中层，两层之间来回横跳，既不开战也不上行。
  这不是规则漏洞（玩家手里有同样手段），是自对弈策略的退化。

#### 改动位置

- [td-tables.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/modes/TowerDefense/td-tables.ts)：`STALEMATE_LIMIT = 2`。
- [td-battle.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/modes/TowerDefense/td-battle.ts)：
  `TdFieldState.stalemate` 按层计数，`applyFloorResult` 比对战斗前后的存活人数（任一方减员即归零），
  达到上限调 `breakthrough()` 让该层每个存活敌人无视牵制上行一层（到顶层再上行即触发 `hitFlag`）。
- [_selfplay-td.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/checks/modes/TowerDefense/_selfplay-td.ts)：
  退驻（`{type:'move', direction:'down'}`）只在"推下去那一层有守军"时才用；`RingRecord.stall` 记录未清空
  时的现场（层/单位/疑兵剩余轮），便于下次直接定位。

#### 断言与验证

- `_checks-td-battle.ts` 的 `[相持破阵]` 5 条：1★ 被 C=4 牵制 → 第 1 场计数 +1 → 第 2 场破阵上行 →
  计数清零 → 清空后归零。修复前"破阵上行"一条不成立。
- 批量复现：`npm run selfplay:tower-defense -- --from=1000 --count=40 --difficulty=0`
  （`.batch/p6-d0-v2`）与 `--seeds=1009,1011,1018,1037`（`.batch/p6-debug4`）截断环均为 **0**；
  `npm run check -- TowerDefense` 11 片全过（193.9 秒）。

### F-024 爬塔战斗敌方行未镜像，二号位画到了左上（P1，已修复）

#### 依据

- 座次表按逆时针排列，`逆时针 = generals 下标递增`（[rogue-turn.ts:11](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/modes/Roguelike/rogue-turn.ts#L11)、[td-turn.ts:11](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/modes/TowerDefense/td-turn.ts#L11)）。
- 同一套环形规则在斗地主里已经写过注释：`斗地主：地主在下方时，首先行动的二号位农民应在右上方`。

#### 修复前现象

- `GamePage` 的敌将行只在斗地主时反转（[GamePage.tsx:288](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L288)），
  爬塔走 `myFaction === WARM ? oppRaw : 反转`，于是下标最小的敌人画在**最左**。
- 例：`generals = [貂蝉, 吕布, 李肃]`，画面上是貂蝉（下）/ 吕布（左上）/ 李肃（右上），
  实际轮转是 貂蝉 → 吕布 → 李肃，看上去"先动的人坐在三号位"，与环形座次相反。
- 三人以上时同样错位：我方行是 `座位 1、2、3` 从左到右，敌方行却还是 `4、5、6` 从左到右，
  相邻座次（3 与 4）被画到了对角。

#### 改动位置

- 新增 [board-rows.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/game/board-rows.ts)：
  `shouldMirrorOppRow(mode, roomId, myFaction)` = 我方在下方且（斗地主 或 `roomId === 'roguelike'`）时镜像，
  冷色方仍按原规则整体反转；`oppRowOrder` 按此取绘制顺序。
- [GamePage.tsx](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx) 改用它，删掉原先只认 `isDdz` 的分支。

#### 断言与验证

- `_checks-roguelike.ts` 新增 `[座次与绘制顺序]` 5 条：爬塔两名敌将时最右是二号位、三名敌将时最右仍是二号位、
  斗地主不变、统率三军不镜像、冷色方仍镜像。修复前第 1、2 条不成立。
- `node scripts/run-engine-checks.mjs checks/modes/Roguelike/_checks-roguelike.ts` 全过；
  `npx tsc --noEmit` 无报错。

### 附：F-004 核对结果（已确认无需修改的变体）

界孙乾谦雅、界陈宫明策/智迟、界黄月英集智/奇才、界贾诩完杀/帷幕、界貂蝉闭月、界诸葛亮观星、界王异秘计、界庞德鞬出（+1 次数部分）、界大乔流离、界华佗青囊、界张飞咆哮②（`paoxiaoBonus`）。

第三批核对（2026-11-15）确认无需修改：界姜维【挑衅】【志继】、界孙权【制衡】、界曹操【奸雄】、界张辽【突袭】、界大乔【国色】、界孙坚【英魂】、界孙策【魂姿】、界周瑜【英姿】【反间】、司马懿-竞【鬼才】、界郭嘉【遗计】【天妒】。

#### 待确认线索（尚未改动）

1. 张虎乐綝【袭爵】触发【突袭】的询问文案写“代替摸牌”（[turn-manager.ts:1379](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L1379)），但结算按张虎乐綝自身【突袭】的“少摸”口径补摸 `2 - 目标数`（[game-actions.ts:17048](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L17048)）。机制与技能文本一致，仅提示文案不准确，待作者决定是否改文案。
2. 界姜维【挑衅】目标出的【杀】不进入常规用牌管线（F-014 已对齐【无双】，武器/用牌类技能是否接入待定）。

### 第五批（P0，已修复）

作者确认「先P0」后处理，五项均按 `generals.ts` 文本实现，未新增武将/模式。

#### 界沮授【渐营】②（P0）

- 文本：主动用法“将一张牌当任意基本牌使用”，花色视为与本阶段上一张牌相同，出牌阶段限一次。
- 问题：`jushou_jie_jianying` 归一后折叠为被动基础技 `jushou_jianying`，主动用法走不到 `switch`，实际不可用。
- 处理：在 id 归一之后、`switch` 之前用原始 `requestedSkillId` 提前分派（[game-actions.ts:11673](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L11673)，实现见 [game-actions.ts:9935](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L9935)）。视为【杀】时先按“移除代价牌后的攻击范围”筛目标；结算后调用 `triggerJianying` 并沿用上一张牌花色。
- 断言（8 条）：询问、选目标、代价牌进弃牌堆、计入【杀】次数、继承花色、触发渐营①、阶段限一次。

#### 界甘宁【奋威】目标范围与无效对象（P0）

- 文本：“一张锦囊牌指定至少两个目标后，你可以令此牌对其中任意名目标角色无效。”
- 问题：① 只统计显式 `targets`，桃园结义/五谷丰登（目标由引擎展开）不触发；② 只允许令己方目标无效。
- 处理（[game-actions.ts:7820](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L7820)）：与甘宁-竞共用“按牌名展开 AOE 目标”的接收者列表；去掉阵营过滤；逐目标选择、可令任意名（含敌方）目标无效；为 `PEACH_GARDEN_HEAL` / `HARVEST_PICK` 补 `sourceCardId` 以便移除被选中目标的效果。
- 断言（5 条）：桃园触发、提示、可选敌方、仅取消所选目标、限定技消耗。

#### 虞翻【直言】装备替换（P0）

- 文本：摸牌后若为装备牌，须“使用此牌”。
- 问题：直接写入装备区，旧装备未进弃牌堆，也不触发枭姬/逆首。
- 处理（[game-actions.ts:19241](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L19241)）：按正常装备替换流程结算（`clearEquipSlot` → `pushReplacedEquip` → `triggerXiaoji` → `triggerNishou`），再回血。
- 断言（4 条）：结束阶段询问、新装备进入装备区、旧装备进弃牌堆、使用装备后回血。

#### 伏完-竞【谋溃】只对【杀】触发（P0）

- 文本：“每当你使用牌指定一名其他角色为目标后……”——任意牌，不只【杀】。
- 处理：
  - 新增 `triggerMoukuiJingOnUse` / `moukuiJingUseTargets`（[game-actions.ts:14131](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L14131)），在 `handleTrickCard` 末尾按牌名展开 AOE 目标后逐目标询问；同一张牌重复结算（和衷/舍宴恢复）按目标去重。
  - 普通锦囊用 `pushMoukuiJingSettle`（[game-actions.ts:14191](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L14191)）在队列尾部压入自动检查帧；延时锦囊在判定结算后（`continueDelayedTrickJudge` / `continueJudgePhase`）检查。
  - `didDamage` 依赖伤害牌 id：火攻此前传 `undefined`，已补传火攻牌 id，否则谋溃会把造成伤害的火攻误判为未伤害。
  - 询问与牌结算之间目标可能已无牌（如先被过河拆桥拆光），强制技能降级为“摸一张”而不是放弃。
- 断言（16 条）：普通锦囊询问/摸牌/结算检查/未伤害自罚/清标记、决斗造成伤害后不自罚、延时锦囊判定后自罚、群体锦囊按展开目标逐名询问、只指定自己的牌不询问。

#### 验证

`npx tsc -b`、`npm run check --workspace=client` 全部通过；`_checks.ts` 全绿；40 局 selfplay 0 失败、0 拒绝操作。

### 第六批（P1，已修复）

作者确认「然后P1」后处理；文本仍以 `generals.ts` 为准，未新增武将/模式。

#### 界黄月英【奇才】②形态与「弃置」限定（P1）

- 文本：②当其他角色弃置你装备区里的防具牌时，取消之。
- 问题：拆/顺/寒冰剑三处只查基础 id，标黄月英也被保护；且顺手牵羊（获得）同样被取消，超出“弃置”范围。
- 处理（[game-actions.ts:21054](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L21054)）：统一 `armorCancel = trickType === 'dismantle' && generalId === 'huangyueying_jie' && hasSkill(...)`，装备分支复用同一判定；寒冰剑补形态判断（[game-actions.ts:22759](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L22759)）。
- 断言（3 条）：界黄月英防具不可被弃、标黄月英无保护、顺手牵羊可取走界黄月英防具。

#### 界许劭【评鉴】可授予技能范围（P1）

- 文本：“发动‘访客’的一个锁定技或无类型标签技能”。
- 问题：过滤条件用 `SkillType.LOCKED || trigger === ACTIVE`，把主动技当成“无类型标签”，真正的被动/触发技反而拿不到。
- 处理（[game-actions.ts:3948](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L3948)）：改为 `SkillType.LOCKED || SkillType.PASSIVE`。
- 断言（2 条）：不提供主动技、提供被动技（曹操【奸雄】）。

#### 孙乾【谦雅】触发范围与界版摸牌（P1）

- 文本：“当你成为锦囊牌的目标后，你可以将任意张手牌交给一名其他角色。”
- 问题：① 只对“唯一且非自己”的即时锦囊触发，无中生有（自己）、延时锦囊、南蛮/万箭/五谷/桃园均不触发；② 界孙乾的额外摸牌是自动执行，“可以摸一张牌”没有询问；③ 单目标锦囊延迟结算时，谦雅被效果询问挤到队尾。
- 处理：
  - 即时锦囊改为遍历全部 `targets`（含自己），四个展开目标的群体锦囊在各自分支内按名义目标（帷幕过滤后、藤甲/智迟之前）逐名询问（[game-actions.ts:7615](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L7615)、[game-actions.ts:7661](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L7661)、[game-actions.ts:8155](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L8155)、[game-actions.ts:8221](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L8221)）；延时锦囊放置前触发（[game-actions.ts:7807](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L7807)）。
  - 界版额外摸牌改为可选询问 `sunqian_jie_qianya_draw`（[game-actions.ts:18299](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L18299)），确认后才写 `qianyaDrawPhase`，AI 在有牌堆时确认（[local-ai.ts:1495](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L1495)）。
  - 无懈窗口结算后把已入队的谦雅提回队首（[game-actions.ts:643](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L643)）。
- 断言（9 条）：无中生有指定自己、延时锦囊、南蛮逐目标、桃园逐目标、决斗触发、交光手牌后询问、确认摸牌、拒绝不摸牌。

#### 洛神判定介入文案（P1）

- 问题：缓释可用装备区的牌，提示写“一张手牌”。
- 处理：`turn-manager.ts` 提示改为“一张牌（手牌或装备区）”（[turn-manager.ts:933](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L933)）。
- 断言（1 条）：拦截日志包含该文案。

#### 界张飞【咆哮】②形态判断（P1）

- 文本：②【杀】被【闪】抵消后，本回合下一次【杀】伤害+1。
- 问题：条件误写成“拥有基础咆哮 + 替身”，界张飞失去替身后②失效；标张飞若临时获得替身反而会误触发。
- 处理：改为 `hasSkill(attacker, 'zhangfei_jie_paoxiao')`（[game-actions.ts:23611](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L23611)）。
- 断言（2 条）：界张飞失去替身后【杀】被闪仍记加成、下一次【杀】伤害+1。

#### 界黄盖【苦肉】形态判断（P1）

- 问题：界版分支用“拥有诈降”识别，失去诈降后掉进基础版（不弃牌、摸 2 张）；标黄盖若获得诈降会被误判。
- 处理：引擎改用 `hasSkill(general, 'huanggai_jie_kurou')`（[game-actions.ts:9351](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L9351)），AI 同步（[local-ai.ts:4773](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L4773)）。
- 断言（2 条）：失去诈降后仍须弃牌、且不再摸牌。

#### 上游核对：确认无需修改

- 界张角【鬼道】：无名杀 `guidao` / `xinguidao` 的牌源为 `"hes"`（手牌+装备+特殊区）；本项目“手牌或装备区”一致，不改。
- 界姜维【志继】：无名杀 `ol_jiangwei` 的 `olzhiji` 授予 `reguanxing`，观星数为 5/3 且回合结束阶段可再次观看；与项目现有实现一致，不改。

#### 验证

`npx tsc -b`、`npm run check --workspace=client` 全部通过；`_checks.ts` 全绿（P1 新增 18 条断言）；40 局 selfplay 0 失败、0 拒绝操作。

### 第七批（P2，已修复）

作者确认「然后P2」后处理；文本仍以 `generals.ts` 为准，未新增武将/模式。上一轮 12 条清单中的 P2 第 11、12 条（洛神文案、咆哮②/苦肉识别）已在 P1 批次落地，本批只剩 F-014 的后半段。

#### 界姜维【挑衅】目标出的【杀】接入完整管线（P2）

- 问题：目标响应挑衅出的【杀】走手写简化结算，只补了【无双】的【闪】数，武器（雌雄双股剑、青釭剑、仁王盾等）与铁骑/烈弓/龙吟/贞烈等用牌类技能都不触发。
- 处理：
  - `handleSlashUse` 新增可选参数 `{ skipAttackLimit }`（[game-actions.ts:6451](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L6451)）：回合外响应出的【杀】不受出牌阶段次数限制，也不增加 `attackUsedThisTurn`。
  - 挑衅响应直接调用 `handleSlashUse`（[game-actions.ts:22166](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L22166)），【杀】离手、进弃牌堆、距离/防具/【闪】/伤害与后续技能全部复用常规结算；管线返回错误时恢复挑衅的待响应项，允许目标改选放弃。
  - 乱武与借刀杀人仍使用原有简化结算，不在本批范围。
- 断言：无双仍需两张【闪】、回合外【杀】不受次数限制且不计入次数、【杀】进弃牌堆、界黄忠响应时触发【烈弓】。

#### 验证

`npx tsc -b`、`npm run check --workspace=client` 全部通过；`_checks.ts` 全绿（本批新增/改写 4 条挑衅断言）；40 局 selfplay 0 失败、0 拒绝操作。

### 第八批（P1，已修复）：装备离场联动

#### 问题

【枭姬】与【泥首】都以“装备区的牌离开装备区”为触发点，但引擎里装备离场分散在 40 余处，只有一部分显式调用了联动：

- 直接写 `general.equip[slot] = undefined` 或 `delete`，绕过 `clearEquipSlot`（白银狮子回复也不会触发）。
- 装备替换只把旧牌推进弃牌堆，不触发【枭姬】/【泥首】（替换同样属于失去装备）。
- 【强袭】既在 `detachCardFromHandOrEquip` 里触发一次【枭姬】，又在外层补了一次，弃置装备时摸四张。
- 【宴诛】一次失去多张装备只询问一次【枭姬】；上游 `xiaoji` 的 `getIndex` 返回 `evt.es.length`，应按张触发。
- 弃置类路径（狞恶、飞军、麒麟弓、寒冰剑、谋溃、拆/顺、神速、英魂、借刀、倾袭、追击、雄乱、解烦、献州、定州、自固、途绝、涅槃等）漏掉【泥首】；替换类路径（巧变、尊嫡、直谏、结姻、动虚、据守、慷忾、窃听、安国、箜声等）旧装备未进弃牌堆或未触发联动。

#### 处理（2026-11-15）

统一为四个可复用入口（[game-actions.ts:1637](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L1637)、[game-actions.ts:1713](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L1713)、[game-actions.ts:2786](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L2786)、[game-actions.ts:2809](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L2809)）：

- `clearEquipSlot`：只清槽位并处理白银狮子，不负责触发类技能。
- `pushReplacedEquip`：标记 `replacedEquipTurn` 后进弃牌堆，避免【俭衣】把替换误判为“因弃置”。
- `triggerXiaoji` / `triggerNishou`：按持有者技能形态发起询问；【泥首】要求牌已进入弃牌堆。

逐点修正：

- 弃置类：牌进弃牌堆后补【枭姬】与【泥首】。
- 替换类：旧装备走 `clearEquipSlot → pushReplacedEquip → 枭姬 → 泥首`，再放入新装备；移动装备（巧变、尊嫡、动虚、`autoMoveEquip`）的源与目标两侧分别处理。
- 废除装备区、交给他人的路径（雄乱、献州、借刀、武继、独锋、骁果等）按“失去装备”处理；交给手牌/武将牌的路径不触发【泥首】。
- 【强袭】删除重复的【枭姬】调用，只保留 `detachCardFromHandOrEquip` 内的一次。
- 【宴诛】把【枭姬】移入每张装备的循环。
- 已确认死亡清场无需触发：`target.alive = false` 先于清牌，两个触发函数都会对死亡角色提前返回。

#### 断言

新增 `[装备离场联动]` 段（[game-actions.ts:9041](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L9041)），6 条：

- 狞恶弃装备触发枭姬询问
- 狞恶弃装备触发泥首询问
- 直谏替换的旧装备进入弃牌堆
- 直谏替换装备后询问泥首
- 强袭弃武器只触发一次枭姬
- 雄乱废除装备区时每张装备各触发一次枭姬

#### 验证

`npx tsc -b`、`npm run check --workspace=client` 全部通过；`_checks.ts` 全绿；40 局 selfplay `failures=0 rejected=0`。

### 第九批（P1，已修复）：伤害恢复重复结算

#### 问题

`dealDamage` 在遇到需要询问的技能时会先 `return`，玩家响应后再从函数开头重新调用。原实现只靠 `skipXxx` 标记阻止同一个技能再次询问，但**询问点之前的静态伤害修正**会在每次恢复时重新执行：

- 骄恣 / 链祸 / 公清 / 战神② / 潜袭等只要条件仍成立就再次 +1；
- 例如小乔有♥时放弃【天香】：第一次已按骄恣把 1 点加到 2 点，恢复时又加到 3 点；
- 【恪守】放弃同理：询问前已结算的公清会再加一次；
- 天香的两处恢复还直接丢弃了 `opts`，导致恢复后的伤害失去 `nature` / `fromSlash`，【悲歌】等“受到【杀】伤害后”的技能不再触发；
- 【竭缘】选牌结算后没有把 `jieyuanResumeOpts` 传回，除失去上述字段外，还可能重复触发已放弃的询问。

#### 处理（2026-11-15）

- `DamageOpts` 新增 `staticApplied: string[]`（[damage-opts.ts:40](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/damage-opts.ts#L40)）。`dealDamage` 内维护 `staticDone`，每个静态修正用唯一键标记一次；所有恢复入口统一通过 `resumeOpts()` 把已结算集合带回（[game-actions.ts:4061](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L4061)）。
- 已加键的修正：`qianxi`、`gongqing`、`zhanshen2`、`lianhuo`、`jiaozi_atk`、`jiaozi_def`。
- 天香询问时保存 `tianxiangResumeOpts`（放弃路径）并保留原始 `opts` 的 `nature` / `fromSlash` / `chainTransmit` 等字段；确认结算与放弃结算共用同一份恢复参数（[game-actions.ts:4389](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L4389)、[game-actions.ts:15365](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L15365)、[game-actions.ts:17595](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L17595)）。
- 【竭缘】选牌结算补回 `jieyuanResumeOpts + skipJieyuan`（[game-actions.ts:26025](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L26025)）。
- 同时发现防御半段 `lingju_jieyuan_def` 的确认/选牌询问没有登记任何响应处理器，界面上根本无法完成结算；已把攻防两半提取为共用的 confirm / pick 处理器并分别登记。
- `pending-context.ts` 的 `zhimanResumeOpts` 改为复用 `DamageOpts`，并新增 `tianxiangResumeOpts`，避免字段形状继续手写漂移。

#### 断言

新增 `[伤害恢复不重复结算]` 段（[game-actions.ts:9290](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L9290)），8 条：

- 天香放弃前已询问
- 天香放弃后骄恣只结算一次（1+1=2，而非 3）
- 天香放弃后仍按【杀】触发悲歌（`fromSlash` 未丢失）
- 恪守放弃前已询问
- 恪守放弃后公清只结算一次
- 竭缘受伤时提供发动窗口
- 竭缘选牌后伤害-1
- 竭缘结算后仍按【杀】触发悲歌

#### 验证

`npx tsc -b`、`npm run check --workspace=client` 全部通过；`_checks.ts` 全绿；200 局 selfplay `failures=0 rejected=0`。

#### 备注

`_checks.ts` 的「弘援：不拆空手空城的队友」在多次运行中偶发失败（`hand=0`，AI 选择发动），20 次连续复跑未再出现；暂未定位到随机源，先记录，后续单独排查。

### 第十批（P1，已修复）：技能询问缺少响应处理

#### 问题

用“询问产生点 × 响应注册表”做静态对照，并按 `askChooseTarget` / `askPickCard` / `askSkill` 的实际响应类型复核，发现四处询问没有对应处理器：

- 集智②（界黄月英）：询问没有 `options`，走不到 `SKILL_OPTION_HANDLERS`；确认后只落到通用分支记一条“发动了集智”日志，摸到的基本牌不会弃置，手牌上限也不增加。
- 天命（刘协）：自己结算后给体力最高的另一名角色压入 `liuxie_tianming_other` 确认，但该 skillId 没有确认处理器，也缺少后续选牌处理器；对方点确认后直接跳过，无法弃牌摸牌。
- 毅谋（鲍信）：交牌目标选定后压入 `SKILL_PICK_CARD|baoxin_yimou_give`，但选牌分支只落入 `respondSkillPickCard` 的通用“弃牌”尾部；牌被弃掉而不是交给目标，也不摸牌。
- 拾昔（族陆郁生）：目标选择用的是 `askChooseTarget`（产生 `SKILL_CHOOSE_TARGET`），处理器却登记在 `SKILL_ACTIVATE_CONFIRM` 下；选择目标后得到“未知技能”，AI 兜底放弃，技能白丢。

#### 处理（2026-11-15）

- 集智②：在确认响应表登记 `SKILL_ACTIVATE_CONFIRM|huangyueying_jizhi`，直接执行“弃置 jizhiCardId、手牌上限+1”（[game-actions.ts:26817](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L26817)）。
- 天命：抽取 `handleLiuxieTianmingPick`，同时登记 `SKILL_PICK_CARD|liuxie_tianming` 与 `SKILL_PICK_CARD|liuxie_tianming_other`；新增 `SKILL_ACTIVATE_CONFIRM|liuxie_tianming_other`，确认后压入选牌询问（[game-actions.ts:26025](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L26025)、[game-actions.ts:26832](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L26832)）。
- 毅谋：新增 `SKILL_PICK_CARD|baoxin_yimou_give`，把手牌交给 `yimouToIndex` 指定的角色，然后摸一张（[game-actions.ts:26314](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L26314)）。
- 拾昔：登记键改为 `SKILL_CHOOSE_TARGET|luyusheng_zu_shixi_target`（[game-actions.ts:30975](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L30975)）。

#### 断言

新增 `[技能询问缺少响应处理]` 段（[_checks.ts:9355](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L9355)），13 条：

- 集智②确认前已询问
- 集智②确认后弃置基本牌并+1手牌上限
- 天命先询问刘协
- 刘协天命选牌窗口存在
- 天命随后询问体力最高的角色
- 天命另一角色也出现选牌窗口
- 天命另一角色弃两张后摸两张
- 毅谋受到伤害后询问
- 毅谋选择交牌对象
- 毅谋交出手牌并摸一张
- 拾昔选择记录牌
- 拾昔选择使用目标
- 拾昔弃置同花色牌并结算

#### 验证

`npx tsc -b`、`npm run check --workspace=client` 全部通过；`_checks.ts` 全绿；200 局 selfplay `failures=0 rejected=0`。

### 第一批修改状态

- [x] F-001：改名分离基 id（`wenpin_jing_zhenwei`）+ 8 条断言。
- [x] F-002：缓释日志分支 + 3 条断言。
- [x] F-003：确认无双/奇袭/龙胆三组同机制，统一同 id 文本 + 6 条断言。
- [x] F-005：镇卫光环补攻击者阵营校验 + 2 条断言。
- [x] F-006：基础孙乾说盟文本改为界版口径；目标无手牌时取消且不弃拼点牌 + 2 条断言。
- [x] F-007：基础庞德鞬出改为“非基本牌封锁” + 5 条断言（含界版【杀】次数上限+1）。
- [x] F-008：旋风补失去装备/界版一次失去多张触发，弃牌阶段共用入口 + 3 条断言。
- [x] F-009：界夏侯渊神速补成本校验、手牌装备、逐张选目标、只选②跳阶段；③ 只翻面，修正文本 + 7 条断言。
- [x] F-010：基础程普醇醪改为按“醇”是否为空判断 + 2 条断言。
- [x] F-011：界程普醇醪改用 `chengpu_jie_chunlao` 识别形态 + 2 条断言。
- [x] F-012：缓释取消同阵营限制、支持装备区选牌（含明哲联动）+ 5 条断言。
- [x] F-013：刚烈统一排队入口，竞版优先、基础版校验技能归属 + 2 条断言。
- [x] F-014：挑衅目标的【杀】按【无双】要求两张【闪】，并接入完整用牌管线 + 4 条断言。
- [ ] 许可：作者选择暂缓切换 GPL-3.0。

### 第十一批（P1，已修复）：卑势文本 / 毅谋自伤 / 恃才装备 / 引兵误报

#### 1. 族荀谌【卑势】文本与实现口径

**文本**（[generals.ts:4122](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L4122)）：改为「锁定技，当你第一次发动“三恇”选择的角色失去最后的手牌后，你回复 1 点体力。」

**修复前**：`maybeBeishi` 用 `beishiRound` 按轮校验，触发一次后立即清空 `beishiChosenIndex`（一次性）；记录条件用 `sankuangFirst`（本大回合第一种类别的三恇），与「第一次发动」不符。

**上游依据**：QSanguosha `olclan.lua` 的 `ny_sankuang` 用 `ny_beishi_used` 只挡后续点名（1367-1372 行），被点名者永久带 `ny_beishi_from` 标记；`ny_beishi` 每次该角色失去最后手牌都触发回血（1396-1402 行）。Noname `clanbeishi` 同构。

**修复**：`shared` 用 `beishiDesignated` 取代 `beishiRound`；`resolveSankuang` 首次三恇时永久点名（[game-actions.ts:3645](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L3645)）；`maybeBeishi` 触发后不清除点名，跨轮持续观测，目标阵亡只停止观测、不重新点名（[game-actions.ts:3621](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L3621)）。

#### 2. 鲍信【毅谋】自己受伤不询问

**修复前**：`triggerYimou` 用 `owner === damaged` 跳过自己。文本为「一名角色受到伤害后」，无「其他角色」；Noname 手杀版 filter 为 `get.distance(event.player, player) <= 1`，自己距离 0 也包含。

**修复**：删除自身排除，保留距离 ≤1（[game-actions.ts:27636](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L27636)）。

#### 3. 许攸【恃才】装备牌不询问

**修复前**：`dispatchCardUse` 用 `card.category !== CardCategory.EQUIPMENT` 跳过装备；即使询问，确认分支也只在弃牌堆找牌，而装备牌此时已在装备区。

**修复**：去掉装备排除（[game-actions.ts:6108](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L6108)）；确认时依次从弃牌堆、手牌/装备区取牌，装备区经 `detachCardFromHandOrEquip` 卸下后置于牌堆顶，再摸一张（[game-actions.ts:16869](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L16869)）。

#### 4. 祖茂【引兵】0 张仍显示可发动

**结论**：出牌阶段结束的引擎入口本身只在非基本牌 >0 时询问（[turn-manager.ts:2617](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L2617)），问题来自三处外围：

- 主动技按钮无条件渲染，没有非基本牌时仍可点击，随后才被引擎拒绝（[GamePage.tsx:2559](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L2559)）；
- 主动发动后只记 `zumao_yinbing`，阶段结束检查只看 `zumao_yinbing_asked`，若手里还有非基本牌会再次询问；
- AI 确认只看手牌，漏算装备区（[local-ai.ts:1874](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L1874)）。

**修复**：无手牌/装备区非基本牌时禁用按钮并提示；阶段结束检查同时排除已主动发动的 `zumao_yinbing`；AI 候选同时包含手牌与装备区。

**备注**：`a48` 的具体触发点需要对局日志（浏览器 `localStorage` 的 `sgsoffline.matchLogs.v1`）最终确认；上述三种来源已全部覆盖。

#### 断言

新增/调整 8 条：

- 卑势：三恇目标失去最后手牌后回复体力（改为校验 `beishiDesignated`，[_checks.ts:7800](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L7800)）
- 卑势：点名跨轮永久保留并再次回复（[_checks.ts:7834](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L7834)）
- 卑势：后续三恇仍会询问目标（[_checks.ts:7847](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L7847)）
- 卑势：点名角色保持首次选择（[_checks.ts:7849](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L7849)）
- 恃才：首次使用装备牌后询问（[_checks.ts:7865](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L7865)）
- 恃才：装备牌置于牌堆顶并摸一张（[_checks.ts:7870](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L7870)）
- 毅谋：自己受到伤害后也询问（[_checks.ts:9488](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L9488)）
- 主动引兵后阶段结束不再二次询问（[_checks.ts:4742](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L4742)）

#### 验证

`npx tsc -b` 0 错误；`npm run check --workspace=client` 全部通过；20 局 selfplay `failures=0 rejected=0`；`npm run audit:inventory` 正常输出（`zeroImpl=0`）。

### 第十二批（P1，已修复）：虚拟属性杀 / 基本牌原始牌名 / 善刀 / 峻攻 / 尊嫡·巧变

#### 1. 虚拟属性【杀】伤害恒为普通

**修复前**：`slashDamageOpts` 只认 `fanFire`（裸衣/烈弓等加成）与牌名，忽略 `attackCard.nature`。`useVirtualSlash(..., { nature: 'fire' | 'thunder' })` 生成的虚拟杀因此造成普通伤害：界沮授【渐营】②、族王凌【驳龙】以及本批【执义】的视为火杀/雷杀全部失效。

**修复**：`slashDamageOpts` 依次读取 `attackCard.nature` 与火杀/雷杀牌名（[game-actions.ts:3291](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L3291)）。

#### 2. 基本牌只记录范式名，火杀/雷杀被并入【杀】

**修复前**：`markBasicUsed` 只记录 `attack`，【克己】在【杀】已用过后响应火杀仍会误判“本回合未使用过【杀】”；【执义】也永远看不到火杀/雷杀。

**修复**：新增 `basicUsedActualThisTurn`（[shared/src/index.ts:73](file:///C:/Users/ASUS/MyProjects/SGSOffline/shared/src/index.ts#L73) 附近），`markBasicUsed` 同时写范式名与原始牌名（[game-actions.ts:25503](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L25503)）；回合开始一并清空（[turn-manager.ts:501](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L501)）。

#### 3. 【执义】选项与目标口径

- 选项改读原始牌名并去重：只使用过火杀时不再冒出普通【杀】（[turn-manager.ts:3072](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L3072)）。
- 【酒】在已饮酒或本回合已用过【酒】时不再提供（【酒池】不受限）。
- 视为【杀】的目标改用 `virtualSlashTargetIndices` 再筛攻击范围，排除空城/智迟（[game-actions.ts:30104](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L30104)）。
- 目标阵亡或视为使用失败时改为摸一张牌，不再静默丢失收益。

#### 4. 【峻攻】不允许混合支付

**修复前**：X=2 时可弃 1 张牌再失去 1 点体力，等于少付代价。

**修复**：弃牌分支必须恰好交 X 张手牌/装备牌，否则报错；只接受全弃牌或全失去体力（[game-actions.ts:29779](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L29779)）。没有合法【杀】目标时直接拒绝发动，避免先付代价后空放。

#### 5. 【善刀】改为逐目标明确选牌

**修复前**：引擎自动取每名目标“价值最低”的一张牌，玩家无法选择；且判定区的牌被当作角色牌。

**修复**：每个目标出现一次 `tianchou_shandao_pick` 询问：装备区按具体牌、手牌随机一张；目标资格与来源都只认手牌/装备区，判定区不算（[game-actions.ts:29630](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L29630)）。随后按座次翻五谷、对剩余角色发万箭（排除藤甲/智迟）。失去装备触发枭姬、失去牌触发屯田/连营。

#### 6. 【尊嫡】/【巧变】移动场上一张牌

**修复前**：来源只列装备区；未让玩家选具体牌（自动取第一个槽位）；目标同槽有装备时直接替换并走弃置结算。

**修复**：来源包含装备区与判定区；新增 `cuiyan_zundi_move_card` / `zhanghe_qiaobian_move_card` 选牌步骤；目标过滤按 `noReplace` 语义——装备只能进空槽、判定区不能已有同名延时锦囊；移动不触发被替换装备的弃置结算，但来源失去装备仍触发枭姬、失去牌触发屯田（[game-actions.ts:29849](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L29849)）。AI 会优先搬走价值最高的装备。

#### 断言

新增/调整 12 条：

- 善刀：逐目标选牌、无装备时只能取手牌（[_checks.ts:5760](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L5760)）
- 善刀：只有判定区有牌的角色不能作为目标（[_checks.ts:5800](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L5800)）
- 善刀：可以选择装备区的具体牌（[_checks.ts:5809](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L5809)）
- 峻攻：不允许弃牌与失去体力混合支付（[_checks.ts:5864](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L5864)）
- 尊嫡：获得者确定后选择具体牌（[_checks.ts:6024](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L6024)）
- 尊嫡：判定区的牌可以移动（[_checks.ts:6033](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L6033)）
- 尊嫡：同槽装备已占用的角色不能作为获得者；不覆盖原装备（[_checks.ts:6058](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L6058)）
- 执义：火杀作为独立选项（[_checks.ts:6128](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L6128)）
- 执义：已饮酒时不再提供【酒】选项（[_checks.ts:6134](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L6134)）
- 执义：视为使用的火杀对藤甲造成 2 点伤害（[_checks.ts:6138](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L6138)）
- 巧变：判定区的牌移动到目标判定区（[_checks.ts:6156](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L6156)）

#### 验证

`npx tsc -b` 0 错误；`npm run check --workspace=client` 全部通过；200 局 selfplay `failures=0 rejected=0`。

### 第十三批（P1，已修复）：崔琰【雅俊】/ 谋溃弃牌自选 / 斗地主座次 / 补牌·过牌

本批来自作者按随机种子 `2262895278`（`mmwhv948l-11f9p66.l16`）反馈，四项均已处理。

#### 1. 崔琰【雅俊】改为“摸牌阶段多摸一张 + 出牌阶段拼点”

【雅俊】②原先要求“本回合获得过牌”才能发动，且拼点只能用本回合获得的牌，与文本不符。现改为：出牌阶段开始时，只要手牌不为空且存在有手牌的其他角色即可询问（[turn-manager.ts:1754](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L1754)）；拼点选牌放开为全部手牌，删除 `validatePindianPick`（[game-actions.ts:30314](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L30314)）。胜/负结算不变：赢可把一张拼点牌置于牌堆顶，没赢本回合手牌上限 -1。文本见 [generals.ts:3665](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L3665)。

#### 2. 谋溃的弃置牌由玩家自己选择

- 经典伏完：两项都选且【杀】被【闪】抵消时，目标须弃置伏完一张牌。原实现按保留价值自动弃；现压 `TRICK_TARGET_CARD_PICK`（`label: '谋溃'`），由目标选择手牌区（随机一张，隐藏信息）或装备区的具体牌（[game-actions.ts:23754](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L23754)）。
- 伏完-竞：摸一 / 两项都选且此牌未造成伤害时，须弃置自己一张牌。现压 `SKILL_PICK_CARD`（`fuwan_jing_moukui`，`mode: 'discard'`，候选为全部手牌 + 装备），由伏完选择（[game-actions.ts:14458](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L14458)）。

#### 3. 斗地主地主位于下方时的农民座次

对手行原先统一反转，导致首先行动的一号位农民出现在左上方。现地主视角改为 `[二号位农民, 一号位农民]`，一号位农民在右上方（[GamePage.tsx:962](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L962)）。

#### 4. 赛后统计拆分“补牌 / 过牌”

- 补牌：交给队友的牌（同阵营手牌/装备转移），或当前回合的队友技能令其从牌堆获得的牌。
- 过牌：自身因技能从牌堆获得的牌。摸牌阶段保底 2 张（`base`）与无中生有/五谷丰登等牌本身效果获得的牌（`cause: 'card'`）不计入。
- 实现：`drawCards` 记牌 id，`noteGainedHandCards` 用牌区差集结算归属；当前回合角色与获得者同阵营且不是本人时计补牌，否则计过牌（[game-actions.ts:2426](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L2426)、[combat-stats.ts:159](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/combat-stats.ts#L159)）。旧存档 `draws` 字段读入时迁移为 0。

#### 断言

新增/调整 11 条：

- 谋溃-竞：延时锦囊自罚先询问弃哪张牌（[_checks.ts:6559](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L6559)）
- 谋溃（伏完）：使用【杀】后询问、都选先弃目标牌（[_checks.ts:6425](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L6425)）
- 谋溃（伏完）：被抵消后由目标选择弃伏完的牌（[_checks.ts:6434](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L6434)）
- 摸牌阶段保底 2 张不计入过牌（[_checks.ts:8986](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L8986)）
- 牌效果摸到的牌不计入过牌、队友摸牌计补牌且不计入自己的过牌（[_checks.ts:8994](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L8994)）
- 交给队友的牌计补牌、从敌方获得的牌两项都不计（[_checks.ts:9010](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L9010)）

#### 验证

`npx tsc -b` 0 错误；`npm run check --workspace=client` 全部通过。

### 第十四批（P1，已修复）：AI 李肃【巧言】免伤 / 行动单元选择面板无按钮

本批来自作者按随机种子 `3727365513`（`mmwhwhvgs-1pn6dmx.a25` / `.a56`）反馈。未改动技能实现与 `generals.ts` 文本。

#### 1. AI 李肃面对南蛮应放弃出【杀】，利用【巧言】免伤

【巧言】在回合外且武将牌上没有“珠”时防止受到的伤害，仅获得 1 个“珠”。AI 的【杀】/【闪】响应分支原先只要手里有牌就交，白白消耗一张【杀】，也浪费了回合内【献珠】所需的虚拟【杀】。

现新增判定 `qiaoyanWillPrevent`（[local-ai.ts:82](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L82)）：目标拥有【巧言】、当前不是其回合、`generalPile` 为空时，在闪避分支（[local-ai.ts:1169](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L1169)）与【杀】响应分支（[local-ai.ts:1291](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L1291)）直接记 84 分选择放弃。有“珠”时不走此分支：此时受伤会把珠交给伤害来源，交【杀】抵挡仍然值得。

#### 2. “选择本回合先行动的武将”对话框无按钮可点

`needChooseUnit` 为真时，`GamePage` 在 `.game-center.ask-overlay` 内渲染 `.action-unit-choice`。该浮层带 `transform`，因此成为内部包含块；面板自身的 `position: fixed`（窄屏为 `absolute`）使其脱离文档流、不贡献高度，浮层高度按内容算得 0，`overflow-y: auto` 随后把面板裁成不可见，只留下行动栏里常驻的引导文字“选择本回合先行动的武将”，看起来像卡死。

现让面板在浮层内回到文档流：`position: static`、清除 `transform` 与百分比 `max-height`（[GamePage.css:2433](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.css#L2433)）。浮层恢复真实高度后按钮正常显示。

#### 断言与验证

- 新增 2 条 AI 断言（[`_checks.ts:1357`](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L1357)）：回合外无珠时南蛮不交【杀】（体力不变、获得 1 珠）；有珠时交【杀】抵挡（【杀】离开手牌、珠保留）。
- `npx tsc -b` 0 错误；`npm run check --workspace=client` 全部通过。
- 浏览器中确认 `button "主帅先动"` 出现在面板内，触发后日志输出“冷色方选择主帅先行动”并进入该武将的出牌阶段。内嵌浏览器视口为 0×0，仅做了 DOM 结构验证，未做像素级截图确认。

### 第十五批（P0，已修复）：对照 text / 无名杀 的规则偏差

作者确认「先修 P0 六项」；同时确认四项待核对项：凌操【独锋】应为“至少一项”、鲁芝【清忠】最少者唯一时自动选/多名时可选、张松【强识】应由发动者选择展示牌、李通【推锋】应按每 1 点结算。

#### 1. 连营（界陆逊）：只给自己摸一张牌

- 文本：当你失去最后的手牌后，你可以令至多 X 名角色各摸一张牌（X 为你此次失去的手牌数）。
- 问题：触发只压一个“摸一张”的询问，结算固定给发动者本人。
- 处理：`triggerLianying` 增加 `lostCount` 参数并给出 `targetSelectOnActivate` 候选；弃牌阶段分支（turn-manager）同样带上 `lianyingMax` 与候选；确认结算按 `data.targetIndices` 为每名所选角色各摸一张。镇骨（一次弃置 `need` 张）改为传入张数。

#### 2. 品第（陈群）：横置错对象 / 摸弃不询问 / 忽略选牌

- 文本：……令其摸 X 张牌或令其弃置 X 张牌……若其已受伤，**你**横置。
- 问题：`chainGeneral` 作用在目标身上；摸/弃按目标手牌数自动二选一，不询问发动者；弃置固定取 `lowValueCard(general)`，`cardIds` 完全未使用。
- 处理：`useCaseChenqunPindi` 改为按玩家选牌弃置（支持手牌与装备区），横置自己；新增选项处理器 `chenqun_pindi_effect`（摸 X / 弃 X 由玩家选择），弃置时逐张取目标最低价值牌。

#### 3. 断发（周鲂）：上限取体力值

- 文本：本阶段以此法弃置的牌的总数至多为你的**体力上限**。
- 处理：`dfLeft` 改用 `maxHp`；`local-ai.ts` 同处同步修正（AI 判断与引擎口径一致）。

#### 4. 移荣（族吴苋）：计数整局不清零

- 文本：出牌阶段限两次。
- 问题：`yirongUsesPhase` 只自增，全仓无复位点，第 3 次起永久失效。
- 处理：`runTurnStart` 的回合级复位块中加 `general.yirongUsesPhase = 0`。

#### 5. 审时（蒯良蒯越）：转换技只有阳面，且状态永久锁死

- 文本：阳——出牌阶段限一次，将一张牌交给除你外手牌最多的角色，对其造成 1 点伤害；若其因此死亡，你可令一名角色将手牌摸至四张。阴——受到其他角色伤害后，观看其手牌并交给其一张牌，当前回合结束时若该牌仍在其区域，你将手牌摸至四张。
- 问题：`shenshiYin` 置 true 后无任何复位，阴面未实现；阳面目标未校验“手牌最多”；“令一名角色摸至四张”由引擎自动选人。
- 处理：阳面校验目标必须是除自己外手牌最多的角色、按玩家选牌交牌并记录；死亡时推送 `SKILL_CHOOSE_TARGET`（`kuailiang_shenshi_draw4`）由玩家选人。新增阴面：`dealDamage` 的受伤后时机入队 `kuailiang_shenshi_yin`（附带对方下标与自己的手牌候选），确认后交牌、记录 `shenshiGiftCardId/ReceiverIndex/Turn` 并把转换面切回阳；`runEndPhaseSkills` 统一检查交出的牌是否仍在接收者手牌/装备区，若在则摸至四张。

#### 6. 拒战（严颜，阳）：禁用目标的标记写反

- 文本：阳——与其各摸一张牌，然后**其**本回合不能再对你使用牌。
- 问题：`forbiddenTargetIndex/Turn` 写在严颜自己身上，且 `forbiddenTargetTurn` 用了严颜的下标；校验读取的是“当前行动者”的同名字段，因此限制常态无效，反过来还会在严颜自己回合误禁其对来源用牌。
- 处理：改写到来源身上（`index=严颜`、`turn=来源下标`），与界严颜的实现保持一致。

#### 7. 密诏（刘协）：拼点没赢时没有结算

- 文本：赢的角色视为对没赢的角色使用一张普通【杀】。
- 问题：`won` 为假时只写一行日志，没有出杀。
- 处理：对手赢时由对手对其使用无距离限制的【杀】。

#### 断言与验证

- `client/checks/engine/_checks.ts` 新增「第十五批」小节 19 条断言：连营的目标选择与 X、品第的选牌/横置/摸弃询问、断发的体力上限口径、移荣的回合复位、审时的目标校验与阳阴转换及记录、拒战阳的限制落点与后续用牌被拒、密诏拼点没赢的出杀。
- `npx tsc -b` 0 错误；`npm run check`（含上下文键读写一致性 583 键）全部通过；`npm run check:regression` 通过；`npm run check:selfplay:fast` 20 局 0 失败、0 拒绝操作。

### 第十六批（P1，已修复）：延时锦囊转换与 AI 非法动作

批量自对弈（`npm run batch:bug -- --pool=brawl`，40 局 × 2 轮种子）没有卡死/异常/超时，但把「AI 以为能打、引擎不认」的拒绝动作压出来 12 类，逐条查到以下真实缺陷。

#### 1. 界陆逊【谦逊】对延时锦囊不触发（P1）

- 太阳神文本（`lang/zh_CN/Package/StandardGeneralPackage.lua` 的 `:qianxun`）：当**延时锦囊牌**或其他角色使用的非延时锦囊牌生效时，若你是此牌的唯一目标，可将所有手牌扣置于武将牌旁。
- 现状：`maybeQianxun` 只在普通锦囊分支被调用，`handleTrickCard` 的延时锦囊放置分支（`【兵粮寸断】/【乐不思蜀】/【闪电】`）完全没有询问，谦逊只在「非延时」路径生效。
- 处理：延时分支放置前同样调用 `maybeQianxun`（与谦雅的处理口径一致：延时锦囊也算「成为锦囊牌的目标」）。

#### 2. SP蔡文姬【默识】把延时锦囊记成可用牌名（P1）

- 文本：结束阶段，可将一张手牌当本回合出牌阶段内使用过的第一/第二张**基本牌或普通锦囊牌**使用。
- 现状：记录条件只判 `category === TRICK`，把【乐不思蜀】【兵粮寸断】【闪电】一并记进 `moshiCards`；结束阶段再把它改成手牌的牌名时，`trickType` 仍是被当作素材的那张普通手牌的 `undefined`，于是 `handleTrickCard` 落到 default，报「尚未实现该锦囊：overindulgence」（seed 9113 复现）。
- 处理：记录时排除 `trickType === DELAYED`；转写牌名时显式设置 `trickType`（基本牌 → 无，普通锦囊 → `INSTANT`），并记下 `originalTrickType`。

#### 3. 转换牌离开判定区后丢失延时锦囊类型（P1）

- 国色/立牧/默识这类「把一张牌当某张牌」的转换只保存 `originalName / originalCategory`，还原时（`TRICK_TARGET_CARD_PICK` 的取判定区牌、定州）会把 `trickType` 删掉。
- 素材本身是【乐不思蜀】时（立牧允许「将一张牌当【乐不思蜀】」，手里就有乐不思蜀是合法的），还原后得到一张名为乐不思蜀、却没有 `trickType` 的坏牌：再打出就是「尚未实现该锦囊」。
- 处理：`Card` 新增 `originalTrickType`，四处转换点（界大乔国色、大乔国色、立牧 `putDelayedTrickAs`、默识）一并记录；新增 `restoreOriginalCard()` 统一还原 name/category/trickType，`TRICK_TARGET_CARD_PICK` 与 `expDingzhouTake` 都改用它。

#### 4. 【默识】视为使用自指牌/群体锦囊时强制选目标（P2）

- 【桃】【酒】【无中生有】与【南蛮入侵】【万箭齐发】【桃园结义】【五谷丰登】【铁索连环】的目标由引擎自行展开，原实现在选完牌后一律弹「为该牌选择目标（其他角色）」，导致这些牌名只能空过或被拒。
- 处理：新增 `moshiNeedsNoTarget()`，命中后直接结算并询问第二段；第二段询问抽成 `pushNextMoshiStage()` 两处共用。

#### 5. 界华佗【青囊】目标名单跨回合未清零（P1）

- 引擎在「弃牌、回复体力」之后才判断 `qingnangTurn !== turnSerial` 并清空 `qingnangTargets`，而「本阶段已受到过【青囊】」的校验在那之前，于是**上一回合**被青囊过的角色，在本回合第一次青囊时仍被判为「本阶段已经加过」（seed 9106/9110 稳定复现）。
- 处理：把「换回合则清空名单」的步骤提到校验之前；AI 侧 `pickQingnangPlan` 同步排除本回合已治疗的目标。

#### 6. 界孙尚香【结姻】始终按基础版结算（P0）

- `handleUseSkillImpl` 会把 `sunshangxiang_jie_jieyin` 归一成基础 id `sunshangxiang_jieyin`（基础版技能存在时统一按基础 id 分派），但 `useCaseSunshangxiangJieyin` 里没有界版分支 —— 界孙尚香整局都在用「弃 2 张手牌」的基础结姻，界版「弃 1 张牌 / 置入装备」永远执行不到。
- 处理：基础分支按 `general.generalId === 'sunshangxiang_jie'` 转交 `useCaseSunshangxiangJieJieyin`。
- AI 侧同步修正：`knowsSkill` 按基础 id 匹配，界孙尚香也会命中经典【结姻】分支，两个分支都出价就会拿两张牌撞界版的单牌校验，现在经典分支排除界版。

#### 6b. 界大乔【国色】缺少「摸一张牌」与限一次（P0）

- 同一个归一化问题：`daqiao_jie_guose` 被折成 `daqiao_guose`，基础版结算只把♦牌当【乐不思蜀】，界版的「选择结束后你摸一张牌」和「出牌阶段限一次」都没有生效，界大乔可以无限次放【乐不思蜀】且不摸牌。
- 处理：基础分支在 `hasSkill(general, 'daqiao_jie_guose')` 时转交 `useCaseDaqiaoJieGuose`（拆乐分支 `daqiao_jie_guose_discard` 本来就能命中，未受影响）。

#### 7. 神刘备【龙怒】把自指红牌也当火【杀】（P1）

- 转换条件是 `targets.length > 0`，而 AI/界面给【桃】与装备牌传的是 `[自己]`，于是【桃】被当成火【杀】打自己、装备牌被当成火【杀】并被【杀】次数上限拒绝（seed 9229 两次，`used=1` 仍报「每回合最多使用 1 张【杀】」）。
- 处理：转换要求「目标中存在其他角色」（`targets.some(t => t !== general)`）；`legal-actions.ts` 补上龙怒阳形态的说明：红牌视为火【杀】且仍计次数，次数用完时不能再按原牌名出牌。

#### 8. 限次判断口径不一致（P2）

- 引擎按 `skillBaseId` 记「本回合已发动」（`consumeSkillUse` 用归一后的 `skillKey`），AI 的 `onceUsed` 却按原样 id 比对，界/竞形态的技能（如界周瑜【反间】、界孙尚香【结姻】）会被重复报价。
- 处理：`onceUsed` 改用 `skillBaseId` 比对。

#### 8b. 龙怒阴形态（锦囊→雷【杀】）未进入出牌合法性查询（P2）

- 阴形态下神刘备的所有锦囊牌都视为雷【杀】，但 `legal-actions.ts` 只按原牌名判断：【铁索连环】仍按多目标锦囊推荐、远距离【过河拆桥】仍算合法，实际到引擎里变成单目标【雷杀】，于是报「【杀】需要指定一个目标」「距离太远」（seed 9302 10 次、9323 3 次）。
- 处理：`cardUseInfo` 增加龙怒阴分支——锦囊牌一律按【杀】给出「攻击范围内的单一其他角色」候选，范围外与多目标锦囊自然被排除。

#### 8c. AI 的基础版【国色】分支也命中界大乔（P2）

- 同「knowsSkill 按基础 id 匹配」的老问题：`knowsSkill(active,'daqiao_guose')` 对界大乔同样成立，基础分支没有 `onceUsed`，于是界大乔国色用完后仍被反复报价，撞上界版的「本回合已使用过此技能」（seed 9326）。
- 处理：基础版分支加上 `!knowsSkill(active, 'daqiao_jie_guose')`。

#### 8d. 智迟免疫未进入目标候选（P2）

- 【智迟】（陈宫）生效期间【杀】与普通锦囊牌对其无效，`legal-actions.targetAllowed` 没有这一条，AI 仍会拿【决斗】指过去（seed 9502，balance_ext）。
- 处理：`legal-actions` 抽出 `zhichiImmuneNow()` 并接进 `targetAllowed`（杀类与普通锦囊）；同样地，判定区已废除（雄乱）的角色不再出现在延时锦囊候选里；AI 的【借刀杀人】选人（持刀者与被杀者）也跳过智迟角色（seed 9600/9738）。

#### 8e. 伏骑 / 惴恐的响应与目标限制未进 AI 候选（P2）

- 【伏骑】（麹义）令距离 1 的其他角色不能打出【无懈可击】，AI 的 `negateOptions` 没有读 `negateWindow.fuqiBlockedIndices`（seed 9929）；【惴恐】/【龙临】要求本回合只能指定自己，引擎对群体锦囊会整张拒绝，而 AI 仍会出牌（seed 9959）。
- 处理：`negateOptions` 过滤伏骑名单；`legal-actions.useBlockReason` 在「只能指定自己」时禁掉群体锦囊（南蛮/万箭/桃园/五谷/铁索）。

#### 8f. 玄注（陆凯）没有可用牌时仍被报价（P2）

- 阳形态可视为【杀/桃/酒】，阴形态为单目标锦囊：满血、已饮酒、次数用完或没有合法目标时，引擎会直接拒绝「没有可以视为使用的牌」，而 AI 只看「手里有 2 张牌、场上有敌人」（seed 99512）。
- 处理：引擎把可用性抽成 `lukaiXuanzhuUsable()`（阳/阴两套判定，与结算共用），AI 报价前先查。

#### 9. AI 侧非法动作（P2）

统一到 `legal-actions.ts` 与各技能的相位标记，避免「报价 → 引擎拒绝 → 整阶段空过」：

- 出牌通行判断补上【止息】【屯储】【佐军】与【燃己】的回复限制（此前只有革制/复难/潜袭/雄乱/穆穆/巧说）。
- 【驳龙】按 `bolongPhaseKey`（本阶段）、【捷悟】按 `jiewuTurn`（本回合）、【极奢】按手牌上限 > 0、【品第】按已用类别与已选目标、【青囊】按本回合已治疗名单过滤。

#### 断言与验证

- `client/checks/engine/_checks.ts` 新增：谦逊对延时锦囊触发、默识不记录延时锦囊/仍记录普通锦囊、转换牌还原后保留延时锦囊类型、普通锦囊还原不残留延时标记、界孙尚香结姻（单牌发动 + 体力低者回复）、龙怒阳形态不把自指【桃】当火【杀】、界华佗青囊换回合后不被旧名单拦截、界大乔国色摸一张牌且限一次。
- 复现种子全部转为 0 拒绝：9104/9105/9106/9110/9111/9116/9121/9128/9130/9138（第一批）、9113（默识）、9210/9230（结姻）、9216/9226（青囊）、9229（龙怒阳）、9208（归一 id 限次）、9326（国色重复报价）、9302/9323（龙怒阴）、9502/9600/9738（智迟）、9929（伏骑）、9959（惴恐）、99512（玄注）。
- 最终回归（收尾版本）：`npx tsc -b` 0 错误；`npm run check` 13 个套件全绿；`check:regression`、`check:selfplay:fast`（20 局）、`check:selfplay-pair`（20 局）、`check:selfplay-ddz`（20 局）、`check:audit` 全部通过。
- 批量自对弈（`--profile=bug`，搜索关闭，单局 30s）：brawl 40+30+30+30+30+30+40+30 局（seed 30000/30200/30300/30400/30500/30600/30900/30800 起）、balance_ext 30+20+20 局（seed 30100/30350/30960 起）、classic2013 20 局（seed 31000 起），卡死/异常/超时/崩溃/协议错误均为 0，**拒绝动作为 0**，各批退出码均为 0（中途出现的 30517/30529/30904/30911/30930 拒绝见 1d、1e，修复后重跑均为 0）。
### 第十七批（2026-11-17）：对照太阳神 / 无名杀复核族·谋·神系列

复核方式：逐将读 `client/src/engine/generals.ts` 的描述，与太阳神 `lang/zh_CN/Package/*.lua`、无名杀 `apps/core/character/**/skill.js` 的口径比对，再回到引擎实现核对时机、目标、数量、可选项与状态重置。批量自对弈（`--profile=bug`，brawl/classic2013 各 60 局）本轮**没有**拒绝动作，问题全部属于「规则口径」而非非法动作。

#### 1. 已修复

| 技能 | 问题 | 处理 |
| --- | --- | --- |
| 修备（族陆康） | 修备的「没赢获得同色基本牌与装备牌各一张」写在 `resolvePindian` 的孤城分支之后，而孤城每次「没赢」都直接 `return` —— 陆康自己的孤城拼点里修备永不结算 | 把修备结算移到孤城分支之前，每次拼点都判定 |
| 绝围（族陆景） | `jueweiTurn` 在发出询问前就写入，**放弃发动也算用掉本回合一次** | 改为在确认弃置装备牌时才计次 |
| 探锋（族陆景） | 「否则其可以视为对你使用一张【杀】」被写成无条件反杀 | 改为对该目标发起 `lujing_zu_tanfeng_miss` 询问，由目标自行决定 |
| 见机（族王广） | 两项效果合成一个 confirm，玩家不能只做一项也不能放弃；且「各摸一张」发给了所有相邻角色（应为【王广】与回合角色）；「视为使用【杀】」固定打回合角色，目标不在攻击范围时效果白给但限定技已计次 | 改为 `draw / slash / both` 三个选项，摸牌对象改为王广与回合角色；【杀】改由 `wangguang_zu_jianji_slash` 选目标（候选只含攻击范围内角色，放弃不计次，无可选目标时不给该选项） |
| 耀武（界华雄） | 只从实体牌里取伤害牌，转化/虚拟牌取不到 → 判成黑色，由华雄自己摸牌 | 补 `virtualCardRegistry` 回退，按虚拟牌花色判色 |
| 陈情（SP蔡文姬） | `owner === dying` 直接跳过，蔡文姬自己濒死时无法自救 | 去掉该排除，只要求还存在另一名其他角色 |
| 复斗（谋曹爽） | 无花色的虚拟牌被当成「黑色」，走错分支 | 只认红/黑桃梅四色，无色牌不触发 |
| 死谏（势田丰） | 背水 X 从「1」起算，第一次背水就失去 1 点体力 | X 改为此前发动次数（首次为 0） |
| 坚转（谋曹爽） | 删除选项的判据是 `used.length < 4`，删过 1 项后永远凑不满 4 项 → 返势再也无法觉醒 | 改为「本阶段选遍当前剩余的全部选项」，删到只剩 1 项时停止 |
| 挟术（族钟会） | ①`if (lost <= 0) return` 让满血时不能发动；②弃牌只从手牌取、且由引擎自动挑最低价值 | 满血仍可发动（摸 0 张）；改为 `askPickCard` 由玩家在手牌+装备区中自行选牌，再横置结算 |
| 龙临（闪赵云） | `owner.hand.length === 0` 直接不询问，装备区的牌不能作为「弃置一张牌」的代价 | 手牌或装备区有牌即可发动，选牌候选同时列出两个区域 |
| 伪溃（SP曹仁） | 目标没有【闪】时，引擎把「手牌+装备」合并后自动弃第一张 | 改为由曹仁从**该角色手牌**中选一张弃置（新增 `caoren_weikui_pick` 选牌询问） |
| 高视（族杨修） | 结束阶段强制结算、没有「可以亮出」的询问；`Math.min(5, jiewuCount)` 私自给 X 封顶 5；「使用其中任意张」未实现（亮出牌直接入手） | 改为先询问再结算，X 按捷悟次数原值；亮出牌存入 `gaoshiPendingIds`，逐张发 `yangxiu_zu_gaoshi_use` 询问（能用的只有桃/无中生有/装备），按 `gaoshiUsedCount` 判定“全部使用”后才摸两张 |
| 迂志（族钟会） | 展示哪张手牌由引擎按「牌名字数最大」自动挑，与「你展示一张手牌」不符 | 改为 `zhonghui_zu_yuzhi_reveal` 选牌询问，选定后再标记并按字数摸牌；AI 优先挑字数最多的牌 |
| 刚鲠（势田丰） | 目标手牌数不为全场最多时，弃置范围只有手牌+装备，判定区的牌不能拆 | 判定区有牌时同样发起 `dismantle` 询问（参考实现是 `"hej"`） |
| 过河拆桥（基础牌） | `case 'dismantle'` 只统计手牌+装备，目标判定区只有一张【乐不思蜀】时整张牌白打 | 统计与候选都包含判定区（顺手牵羊仍不含判定区） |
| 节钺（谋于禁） | 询问挂在「出牌阶段结束时」（弃牌阶段之前），规则是结束阶段开始时 | 移到 `finishTurn` 开头；结算完继续结束阶段而不是回到弃牌阶段（处理器改为 `finishTurn(state)`） |
| 伏骑（麹义） | 只在【杀】的逐目标结算里生效，普通锦囊牌的目标仍能响应，与「【杀】或普通锦囊牌」不符 | 抽出 `fuqiBlocksResponse()`：见 1g |
| 连破（神司马懿） | 击杀后直接开启额外回合，没有「可以执行一个额外的回合」的询问 | `advanceAfterTurn` 改为压入确认询问，新增响应处理器（确认给额外回合 / 放弃接回收尾推进），见 1f |
| 逐日（谋姜维） | 用阶段首末的手牌数**净变化**判断「手牌数变化过」，同阶段内又摸又弃回到原值时永远不触发 | 阶段快照同时记录手牌 id 集合（`zhuriPhaseIds`），数量相同但牌换过也算变化 |
| 中流（族王凌） | 判据写成 `!card.virtual`，与「此牌不为同族角色的手牌」无关 | 在 `dispatchCardUse` 入口按实体牌 id 是否还在同族角色手牌里算出 `usedFromClanHand`，传进 `noteExpansionCardUsed`：只有未消耗同族手牌（驳龙视为使用等）才重置技能 |
| 修备（族陆康） | 拼点核心只支持手牌，锁定技要求的「装备区有牌时须用装备区的牌拼点」无处体现 | `pindianStart` / `autoPindian` 在参与者含陆康时置 `xiubei` 标记，`pindianPoolOf` 按标记把候选换成装备区的牌（手牌为空也能拼点）；两条选牌处理器改用 `findCardInHandOrEquip` + `detachCardFromHandOrEquip`，不合规则的选牌直接拒绝；AI 的候选池同时含手牌与装备区 |
| 绝围②（族陆景） | 只处理基本牌，且目标取「攻击范围内第一个敌人」；锦囊类伤害牌不重复、也不能选原目标 | 询问时记录原目标下标（`jueweiTargetIndices`），结算后按原目标存活列表发 `lujing_zu_juewei_target`：只有一名候选时直接结算，多于一名的由玩家选；新增 `resolveJueweiRepeat`，【杀】按原属性视为使用，【决斗】/【火攻】用虚拟副本重新结算（副本不入弃牌堆），群体锦囊只会命中全员，不参与「其中一个目标」 |
| 节钺（谋于禁）·交牌 | 给完护甲后由引擎自动取走目标价值最低的一张手牌 | 改为给完护甲后向目标开 `yujin_mou_jieyue_give` 询问，选项列出其每张手牌与「不交牌」，由该角色自己决定；结算完才 `finishTurn` |
| 魄袭（神甘宁） | 弃哪些花色由引擎自动决定 | 发动后开 `ganning_shen_poxi_pick` 选牌询问（双方手牌合并作候选），处理器校验至多四张且花色各不相同，再按其中自己的牌数（0/1/3/4）结算 |
| 镇胆（闪赵云）·打出 | 只有出牌阶段主动使用，不能当【闪】响应【杀】/【万箭】、当【杀】响应【决斗】/【南蛮】 | 新增 `applyZhendanRespond`，在 DODGE / AOE_DODGE / ATTACK_DUEL / AOE_ATTACK 四条响应里接受 `action: 'zhendan'` + 非基本手牌：校验本轮未用过该牌名，打出后计入 `basicUsedThisRound`，与主动使用共用同一份限制 |

#### 1b. 误报更正

- 放逐（神司马懿·极略）曾被记为「`Math.max(1, …)` 让满血也摸 1 张」。放逐的时机是「当你受到伤害后」，结算时体力必然已经减少，已损失体力至少为 1，`max(1, …)` 只是把这一点写明，不是缺陷。已恢复原实现。

#### 1c. 阶段键：给「出牌阶段」加实例序号（系统性修复）

`state.turnPhase` 在一回合的多个出牌阶段里取值相同（殿军、贵相、观微、整兵都会 `beginActionPhase`），凡按 `${turnSerial}:${turnPhase}` 记「本阶段限一次」的技能，在额外出牌阶段一律失效。改法：

- `GameState.actionPhaseSerial`（新增）：`beginActionPhase()` 进入时自增；`currentPhaseKey()` 只在出牌阶段拼上该序号，其他阶段保持原格式。
- 把 15 处手写的 `` `${state.turnSerial}:${state.turnPhase}` ``（`game-actions/index.ts` 11 处、`responses/slash.ts` 2 处、`damage.ts` / `responses/card-advantage.ts` 各 1 处、`local-ai.ts` 3 处）统一改为 `currentPhaseKey(state)`，避免写键与读键口径分叉。
- 移荣（族吴苋）：`beginActionPhase()` 里清零 `yirongUsesPhase`，「每阶段限两次」在新出牌阶段重新计数。
- 离论（族王广）：`skillsUsedThisTurn` 换成 `lilunPhaseKey`（本阶段键），「每种牌名每回合限一次」仍按回合；AI 同步改用 `lilunPhaseKey !== currentPhaseKey(state)`。
- 受益者还包括渐营、崇信、博龙、探锋、孤城、佚典、缚地等所有以阶段键记次数的技能。

#### 1d. 阶段键统一后的残留：AI 侧 5 处手写旧键（P1）

把引擎里的阶段键统一到 `currentPhaseKey()` 时，`local-ai.ts` 里还有 5 处写成 `${state.turnSerial ?? 0}:${state.turnPhase}`（多了 `?? 0`，批量替换没命中）：刚鲠（`ganggengPhaseKey`）、崇信（`chongxinPhaseKey`）、夙仇（`scKey`）、秉纪（`bjKey`）、独守（`dsKey`）。引擎写新键、AI 读旧键，两边永远不相等 —— AI 以为本阶段还没发动过，于是重复报价，被引擎以「本阶段已发动过【技能】」拒绝。

- 复现：brawl seed 30517 / 30529，均为 `use_skill` 被拒：`本阶段已发动过♥花色的【秉纪】`。
- 处理：5 处全部改为 `currentPhaseKey(state)`；两个种子重跑 `rejected=0`。
- 防回归：`_import-guard-check.ts` 新增规则 C「阶段键统一由 currentPhaseKey 生成」，扫描 `src/**` 里手写 `${…turnSerial…}:${…turnPhase…}` 的文件（`base.ts` 自身除外），一旦再出现直接失败。

#### 1e. AI 在「锦囊视为【杀】」形态下按锦囊的方式选目标（P2）

`local-ai.ts` 的 `use()` 只用 `info.targets.some(...)` 校验目标——目标数组为空时 `some` 恒为 false，等于放行；计划层 `applyPlayAction` 更是直接派发。真正的触发点是**龙怒（神刘备）阴形态**：普通锦囊视为雷【杀】，只能指定一名攻击范围内的角色，而 AI 仍按【铁索连环】的规则选了 `[1,0]` 两个目标，引擎转成【杀】后目标数不合法，回「【杀】需要指定一个目标」。

- 复现：brawl seed 30911（`rejected=3`）、30904 / 30930（各 1~2 次）。
- 处理：`use()` 与 `applyPlayAction()` 增加三条前置校验——①需要目标的牌（【杀】/伤害锦囊）目标为空直接不报价；②`info.targets` 非空时目标必须全在其中；③`active.longnuThunderPhase` 下的普通锦囊必须恰好一个目标。重铸（`extra.recast`）不是「使用」，三条校验都放行——否则【铁索连环】在无属性伤害时的重铸会被误拦。
- 结果：三个种子重跑均 `rejected=0`。

#### 1f. 连破的「放弃」分支必须自己接回收尾（P2）

`advanceAfterTurn` 是被 `finishTurn` 同步调用的，把连破改成询问后它只能 `return`，回合就停在 `TURN_END`。改动只做了一半时（询问已加、响应处理器没加），确认会落到通用确认分支（未知技能 → 什么都不做），只有 `resumeStalledTurn` 的兜底会把回合推走 —— 表现是「连破问了、也确认了，但没有额外回合」。

- 处理：`turn-manager.ts` 把连破之后的收尾拆成导出的 `resumeAdvanceAfterTurn(state)`；`responses/special.ts` 新增 `SKILL_ACTIVATE_CONFIRM|simayi_shen_lianpo`：确认 → `activeGeneralIndex` 指向神司马懿并 `runTurnStart`，否则 `resumeAdvanceAfterTurn`。
- 断言：`_checks-skills-2.ts` 三条（询问而不自动执行 / 确认后由神司马懿持有额外回合 / 放弃后标记清空且回合继续推进）。

#### 1g. 伏骑只挡住【杀】，普通锦囊牌的目标照常响应（P2）

伏骑的实现只挂在【杀】的逐目标结算（`fuqiSlash` → `DODGE.unavoidable`）与无懈窗口上，【决斗】【南蛮入侵】【万箭齐发】的目标仍被正常询问出牌。

- 处理：新增 `fuqiBlocksResponse(state, sourceIndex, targetIndex)`（同场存活、非自己、拥有 `quyi_fuqi`、攻击范围距离 = 1）。
  - 决斗：`executeDeferredTrickEffect` 的 `duel` 分支直接造成 1 点伤害，不再压 `ATTACK_DUEL`。
  - 南蛮 / 万箭：AOE 询问带上 `fuqiNoRespond`；`processAutoExecutePending` 在「无懈窗口已关闭」后直接结算 1 点伤害（与桃园结义同一时机口径），既保住逐目标的无懈询问，也不给目标一个无法提交的出牌提示。
- 【借刀杀人】不在此列：其目标「使用【杀】」是使用而非响应，无名杀的 `directHit` 同样只封响应。
- 断言：`_checks-skills-2.ts` 新增「伏骑令距离1的目标不能响应【决斗】，直接受到1点伤害」「伏骑给距离1的【南蛮入侵】目标标记不可响应」「无懈窗口关闭后直接受到1点伤害」。

#### 1h. 爬塔模块遗留的未定义调用（编译失败）

`modes/Roguelike/roguelike-battle.ts`（新增未提交目录）里 `settleStep` 调用了不存在的 `applyTurnStartRules`，`npx tsc -b` 直接报 TS2304；同文件还有 `onBeforeAct` 里 `settleStep` 被调用两次、以及一条注释与 `reviveResting` 的函数声明粘在同一行（上一轮并发编辑合并留下的）。删掉未实现的调用，`onBeforeAct` 改为「先记录阵亡 → 再结算轮次规则」，注释换行。

#### 2. 待修复（已定位，尚未动手）

- 无。金烬（谋戏志才）的口径差异已按「转化使用」改造：`use_skill` 一次动作即可声明牌名（`extra.jinjinName`）、支付本回合弃牌堆中花色互异的牌（`cardIds`）并直接给出目标（`targetIndices`），由 `applyJinjinCards` → `promptVirtualTrickTargets` 的直结算分支完成结算；界面与规则 AI 仍走原有的分步询问，两条路径并存。

#### 3. 断言与验证

- `checks/engine/_checks-skills-3.ts` 的见机用例改为新口径：询问必须给出 `draw,slash,both` 三个选项；执行 `both` 后王广与回合角色各摸一张（旧实现是王广 +2、相邻角色 +1），且【杀】经选目标询问落在选定目标；另补「只选摸牌」「放弃不消耗限定技」「候选全在攻击范围内」三条。
- 新增 `checks/engine/_pending-coverage-check.ts`（已接入 `npm run check`）：把 `src` 里 405 个 `skillId:` 询问与响应表 / 注册表 / 选项表 / `case` / `skillId ===` 五类处理器做差集，防止新增询问漏接线后静默失效；机制 id 与子阶段后缀的登记表抽到 `checks/engine/_skill-id-data.ts`，与 `_skill-id-check` 共用。
- 新增阶段键用例：`_checks-skills-3.ts` 断言「离论同一出牌阶段内不能重复发动、额外出牌阶段可以再发动」「移荣进入新的出牌阶段后次数清零且阶段序号递增」；`_checks-skills-2.ts` 的泥首用例改用 `currentPhaseKey(state)`，不再手写阶段键。
- 选项类技能处理器迁移（拆分 `index.ts`）：`SKILL_OPTION_HANDLERS` 的 68 条全部迁到 `game-actions/options.ts`（约 2,000 行），`index.ts` 从 33,394 行降到 31,633 行。迁出的模块不反向 import index，改由 `createOptionHandlers(deps)` 注入 28 个结算函数——依赖方向守卫（`_import-guard-check`）要求新增模块不得引用 `game-actions` 桶文件，因此没有把 options.ts 加进存量白名单。迁移前先做依赖评估：27 条只用到 base / damage / turn-manager / game-state 已导出的函数，直接 import；其余 28 条依赖 index 私有结算，走注入。同时把 `pushReplacedEquip` 下沉到 `base.ts`、`SUIT_SYMBOL` 下沉到 `card-utils.ts`，避免这两项也进注入面。
- `npx tsc -b` 0 错误；`npm run check`（含询问覆盖检查、依赖方向检查）、`check:regression`、`check:selfplay:fast`、`check:selfplay-pair`、`check:selfplay-ddz`、`check:audit`、`check:selfplay-roguelike` 全部通过。
- 本批新增用例：连破 3 条、伏骑 3 条（决斗 / 南蛮标记 / 无懈结束后自动伤害）、逐日 2 条（牌换过仍询问、无变化不询问）。
- 高视 5 条（先询问是否发动 / 逐张询问使用 / 全部使用后摸两张 / 可以使用亮出牌 / 只用部分不摸牌）、中流 2 条（同族手牌不重置、虚拟牌使用后重置）在 `_checks-skills-3.ts`。
- 修备 5 条（孤城先问目标 / 只能用装备区牌拼点 / 拼点牌离场进弃牌堆 / 没赢获得同色基本牌与装备牌 / 孤城照常摸 X 张）。
- 绝围 3 条（对原目标再次使用且保留火属性 / 再次使用的【杀】照常结算伤害 / 群体锦囊不能只对单一目标重复）。
- 拆解 `index.ts`：新建 `game-actions/pindian.ts`（559 行），先下沉两处纯工具 `tianbianValue`（天辩点数）与 `pindianPoolOf`（修备候选池），再把**整个拼点主流程**迁入：`pindianStart` / `pushPindianPick` / `pushPindianInitiatorPick` / `askJibianIfNeeded` / `respondJibian` / `continuePindianStart` / `resolvePindian` / `autoPindian`。`index.ts` 32054 → 31655 行（含后续 `chainGeneral` 下沉与 `initPindian` 注入的增补）。迁出的模块不反向 import `index`，只 import `./base`、`./damage`、`./responses/shared`、`../game-state` 等具体子模块；8 个结算依赖（`applyXiubeiGain` / `calcKillDamage` / `dropSlashDodgePrompts` / `gainRandomCardFrom` / `handAndEquipOf` / `slashDamageOpts` / `useVirtualSlash`）由 `index.ts` 在模块末尾用 `initPindian(deps)` 注入，保持 index → pindian 单向。
- 同时把 `chainGeneral`（横置 + 结营加值 + 法恩询问）从 `index.ts` 下沉到 `damage.ts`（它只依赖 `hasSkill` / `getGeneralName` / `indexOfGeneral` 与 `damage.ts` 本地的 `askSkill`），`index.ts` 改为 import 并 `export { chainGeneral }` 保持桶 API；`pindian.ts` 与 `modes/Roguelike/roguelike-battle.ts` 都改为从 `game-actions/damage` 直接导入，后者原先引用了 `game-actions` 桶文件（依赖方向检查拦下）。
- 验证：`npx tsc -b . --force` 0 错误；`npm run check` 23 套件全绿（含依赖方向检查、询问覆盖检查）；`check:selfplay:fast` 20 局 `failures=0 rejected=0 maxSteps=1188`。
- 第二批拆解（**已完成，逐局哈希验证等价**）：`triggerDamagePassiveSkills`（受伤后的被动技触发：酒诗 / 刚烈 / 遗计 / 反馈 / 奸雄 / 潜龙 / 潜心 / 精舟，110 行，零本文件私有依赖）下沉到 `damage.ts`；`index.ts` 改为 import + `export { … }` 保持桶 API，并删掉末尾 `export { … }` 列表里的同名条目（否则报 TS2300 重复标识符）；`responses/card-advantage.ts` 的引用从 `../index` 改为 `../damage`，又还掉一处响应表回指。`index.ts` 31558 行、`damage.ts` 2975 行。
- 等价性判据换成**逐局终局哈希**：原先用 `check:selfplay:fast` 的 `warmWins` 分布判断，实测不可靠——同一份代码先后出现 8/12、11/9、12/8 三种分布、`maxSteps` 在 691/726/1188 之间跳；单局 `npm run repro -- --seed=N --fast` 则是确定的（连跑三次一致）。新增 `checks/engine/_state-hash.ts` 的 `stateHash`（与 `_batch-game.ts` 共用），`_selfplay.ts` 每局输出 `hash=`、summary 输出 `hashAgg=`。同代码连跑两次逐局哈希完全一致（`hashAgg=40c21c81884af71b`），下沉前后也完全一致，据此判定搬迁等价。
- 第三刀（**已完成，哈希验证等价**）：把 `expDrawTo` / `expEquipCount` 从 `responses/shared.ts` 下沉——`expDrawTo` 进 `damage.ts`（用那里的 `drawForGeneral`）、`expEquipCount` 进 `base.ts`（纯装备计数）；`shared.ts` 改为 import 后 `export { expDrawTo, expEquipCount }`，同时移除已无用的 `drawForGeneral` 导入。`responses/shared.ts` 206 → 198 行、`base.ts` 495 行、`damage.ts` 2982 行。逐局哈希与 `hashAgg=40c21c81884af71b` 与下沉前完全一致。
- 第四刀（**已完成，哈希与同一时刻基线一致**）：把 `noteExpansionCardUsed` / `maybeJianbai` / `maybeJianbaiEnd` / `maybeJiewu` / `maybeJiejian` / `maybeShixiRecord` / `markDaili`（279 行）整体抽到新文件 `game-actions/expansion-cards.ts`（298 行）。新模块只 import `./base`、`./damage`、`../game-state`、`../card-utils`、`../card-name-length`、`../generals`、`../rng`、`../ai-memory`，不反向引用 `index`；`index.ts` 31558 → 31265 行，只保留 `import` 与桶重导出。7 个函数体与搬迁前逐字节一致（脚本比对全部 OK）。抽取前后 `check:selfplay:fast` 的 20 局逐局哈希与 `hashAgg=7a7e3e32bdc09233` 完全相同，判定等价。
- 第五刀（**已完成，哈希与同一时刻基线一致**）：`handleDuelResponse`（191 行，决斗双方轮流出【杀】、放弃即结算伤害）从 `index.ts` 抽到新文件 `game-actions/duel-response.ts`（225 行）。新模块只 import `../game-state`、`../deck`、`../generals`、`../pending-context`、`./base`、`./damage`、`./expansion-cards`，不反向引用 `index`；8 个仍留在 index 的私有结算函数（`applyZhendanRespond` / `applyXuanzhuResponse` / `startXiaofanResponse` / `triggerWujingDuelResolved` / `markPlayedBasic` / `triggerChongzhen` / `blockedByQianxi` / `isCardUsableAsAttack`）由 `index.ts` 用 `initDuelResponse()` 注入，与 `initPindian` 同一模式。`index.ts` 31265 → 31080 行。`npx tsc -b . --force` 0 错误，`npm run check` 23 套件全绿，20 局逐局哈希与 `hashAgg=7a7e3e32bdc09233` 与搬迁前完全一致。
- 第六刀（**已完成，哈希与同一时刻基线一致**）：判定流程整组下沉到新文件 `game-actions/judge.ts`（579 行）：`performSkillJudge`（判定发起＋鬼才/缓释介入窗口）、`resolveSkillJudge`（369 行的判定结果分支）、`resolveLuoshenJudge`、`checkTiandu`、`maybeTriggerLeiji`、`maybeJieLeijiAfterJudge`。5 个 index 私有结算函数（`calcKillDamage` / `checkZhuwei` / `flipGeneral` / `handleDodgeSucceededAfterRemoval` / `slashDamageOpts`）由 `initJudge()` 注入；`index.ts` 保留 `performSkillJudge` / `resolveLuoshenJudge` 的桶重导出（`checks/engine/_checks-*.ts`、`turn-manager.ts`、`responses/support.ts` 仍从桶导入，无需改动）。`index.ts` 31080 → 30541 行。`npx tsc -b . --force` 0 错误，`npm run check` 23 套件全绿，20 局逐局哈希与 `hashAgg=7a7e3e32bdc09233` 与搬迁前完全一致。
- 第七刀（**已完成，哈希与同一时刻基线一致**）：闪/杀响应整组下沉到新文件 `game-actions/dodge-response.ts`（478 行）：`handleDodgeResponse`、`handleDodgeSucceeded`、`handleDodgeFailed`，以及 5 个闪响应专用工具（`hasBaguaArmor` / `isCardUsableAsDodge` / `dodgeDeclineWeight` / `jianECannotNegate` / `markJianENegate`）。12 个 index 私有结算函数（`applyXuanzhuResponse` / `applyZhendanRespond` / `blockedByQianxi` / `discardRandomHandCardOf` / `handleDodgeSucceededAfterRemoval` / `markPlayedBasic` / `maybeZhongyong` / `noteSlashTargetResolved` / `queueXuanhuoResume` / `slashDamageOpts` / `startXiaofanResponse` / `triggerChongzhen`）由 `initDodgeResponse()` 注入；`handleDodgeSucceeded` 等仍从新模块 import 回 index（10 处调用点无需改动）。`index.ts` 30541 → 30113 行。`npx tsc -b . --force` 0 错误，`npm run check` 23 套件全绿，20 局逐局哈希与 `hashAgg=7a7e3e32bdc09233` 与搬迁前完全一致。
- 第八刀（**已完成，哈希与同一时刻基线一致**）：`AUTO_EXECUTE_HANDLERS`（209 行）+ `AUTO_EXECUTE_HANDLERS_BATCH2`（9 行）及合并循环下沉到新文件 `game-actions/auto-execute.ts`（273 行）；17 个 index 私有结算函数由 `initAutoExecute()` 注入；原来写在第 26068 行的零散赋值 `AUTO_EXECUTE_HANDLERS['lukai_xuanzhu_settle']` 改为 `registerAutoExecute(...)`，避免表被外部改写。一处必须特殊处理：`respondSunshaoBizhengTarget` 是 `const`（声明在文件后段），直接放进注入对象会命中 TDZ（`tsc` 报 TS2448/TS2454），已改为惰性转发箭头函数。`index.ts` 30113 → 29893 行。`npx tsc -b . --force` 0 错误，`npm run check` 23 套件全绿，20 局逐局哈希与 `hashAgg=7a7e3e32bdc09233` 与搬迁前完全一致。
- 第九刀（**已完成，哈希与同一时刻基线一致**）：用牌入口 `handleUseCardImpl`（371 行）下沉到新文件 `game-actions/card-use.ts`（415 行）：前置合法性校验（禁手牌 / 止息 / 屯储 / 复发难 / 潜袭 / 拒战 / 惴恐）、技能转化渠道分流（武圣 / 龙怒 / 朱雀羽扇 / asSkill）与下游分发。13 个 index 私有函数由 `initCardUse()` 注入，注入接口用 `(...args: any[]) => any`（与 `auto-execute.ts` 同做法，避免逐个核对签名）；`handleUseCardImpl` 保留桶重导出（`responses/defense.ts`、`responses/slash.ts` 仍从 `../index` 导入），同时从第 25628 行的大 `export { … }` 列表里删掉同名项以避开 TS2300。`index.ts` 29893 → 29533 行。`npm run check` 23 套件全绿，20 局逐局哈希与 `hashAgg=7a7e3e32bdc09233` 与搬迁前完全一致；`tsc` 仅剩外部改动引起的 `src/modes/Roguelike/roguelike-run.ts(654,7)`（`SpecialCampaignId` 记录表缺 29 个条目），与本次拆解无关。
- `local-ai.ts` 拆分第一批（**已完成，哈希一致**）：选将评分整组（`draftScore` / `scoreGeneral` / `scoreGeneralForRole` / `predictRivalPick` / `coreScoreOf` / `decidePickYield` / `aiDraftRaw` / `aiDraft`，305 行）抽到 `ai-draft.ts`；手牌保留价值整组（`KeepContext` / `buildKeepContext` / `applyKeepContext` / `keepValue` / `contextualKeepValue` / `staticKeepValue` / `discardKeepDelta`，220 行）抽到 `ai-keep-context.ts`。两块都是纯评分函数，`local-ai.ts` 用 `export { … } from` 保持对外导出不变。`trace` 组（`lastPlayTrace` / `lastSkillTrace` / `lastRespondTrace` / `lastDiscardTrace` / `draftTraces`）**没有拆**：它们是模块级可变状态，`aiAct` 里 save/restore、`takeXxxTrace` 里读取，ESM 导入绑定只读，搬出去必须把全部读写改成函数，改动面大于收益。`local-ai.ts` 9914 → 9528 行。过程中 `_import-guard-check` 抓到一次「新模块复制了 `from './game-actions'` 桶引用」——两个新模块其实都没用到桶里的符号，删掉即可。
- `local-ai.ts` 拆分第二批（**已完成，哈希与同一时刻基线一致**）：前瞻推演整组（`respondKeyOf` 起，经 `applyRespondPatches` / `stealSlotOf` / `finishRespond` / `aiChooseUnit` / `distanceTo` / `pickDirection` / `spareDraws`，直到 `clonePlain` / `cloneGameState` / `evaluateRollout` / `advanceRollout` / `applyPlayAction` / `timedClone` / `sampleWorld` / `withSampledWorld` / `rolloutAction` / `rolloutRespond` / `rolloutNegate` / `opponentResponseWindow` / `responseNodeValue` / `expectimaxRollout` / `advanceToOwnDecision` / `deepMacroChoices` / `ismctsSearch`，共 30 个函数 735 行）抽到 `ai-mcts.ts`（810 行）。推演必须回调真实 AI（`aiAct` / `aiRespond` / `aiPlayOne`）与引擎响应入口（`handleRespond` / `handleNegateRespond` / `handleUseCard` / `handleUseSkill` / `processAutoExecutePending` / `checkAndOpenNegateWindow` / `negateWindowTimeout` / `setRejectedActionsMuted`），这些与新模块的 `isEnemy` / `equippedCards` / `equipCardValue` / `keepValue` / `pickDodge` 一起由 `initAiMcts()` 注入；trace 快照、候选收集（`collectedPlayOptions` 的 reset/take）与五个推演计数器（`rolloutDepth` / `rolloutSteps` / `rolloutCloneMs` / `rolloutCloneCount` / `respondBranchCount`）也走注入，**模块不反向 import `local-ai`**。推演预算常量（`ROLLOUT_*` / `VALUE_*`）随模块走并在 `local-ai` 反向 import 值（`const` 只读，无 TDZ 风险）。`PlayAction` / `CollectedPlayOption` / `GeneralView` 三个类型一并搬到新模块，`local-ai` 改 `import type`；`cloneGameState` 仍从 `local-ai` 重导出（`checks/engine/_clone-bench.ts` 从这里取）。`local-ai.ts` 9528 → 8889 行（此后并行会话又增加了 62 行涅槃相关改动）。验证：`npx tsc -b . --force` 0 错误；20 局逐局哈希 `hashAgg=7a7e3e32bdc09233` 与搬迁前完全一致。
- `local-ai.ts` 拆分第三批（**已完成，哈希与同一时刻基线一致**）：响应期候选构造整组（`synergyBonus` 起，含抓将协同 / 拆对 / 阵容缺口 / 克制修正四个抓将评分，`enemyTargetScore` / `slashTargetValue` / `rankEnemies` / `cardRiches`，`immuneToCardsView` / `blockedByWeimu` / `blockedByKongcheng` / `blockedByQianxiView` 四个目标过滤，`pickDodge` / `pickSlash` / `pickYiliePair` / `pickYijiReceiverByNeed` / `pickZhenshanPartner` / `canWeijing` / `firstFilledSlot` / `firstHandEquipCard` / `otherAliveIndex`，存桃方案 `bestSaveMethod` / `planPeachSave`，无懈候选 `negateOptions`，拿牌 `pickHarvestCard` / `isKongchengEmpty` / `pickDimengPair`，红元 `hongyuanPicks` / `hongyuanDrawWorth`，AOE 支援 `aoeSourceCard` / `takeAoeDamageByChoice` / `holdsLastHandForAoe`，以及 `DRAFT_POSITIONS` 等 6 个常量与 `GeneralView` / `SaveMethod` / `SaveOption` 三个类型，共 44 个导出、约 570 行）抽到 `ai-respond-helpers.ts`（638 行）。9 个引擎判定（`isSlash` / `isDodge` / `isPeach` / `isRedCard` / `isEnemy` / `aliveEnemies` / `equippedCards` / `isDelayedTrickInJudgeZone` / `lowestValueCardsWithEquip`）仍留在 `local-ai.ts`，由 `initAiRespondHelpers(deps)` 注入，模块不反向 import `local-ai`；`ai-draft.ts` 改为直接从新模块取 4 个常量与 4 个抓将评分函数，`local-ai.ts` 不再回导。`local-ai.ts` → `ai-respond-helpers.ts` 单向依赖，`tsc` 0 错误。验证：20 局逐局哈希与 `hashAgg=7a7e3e32bdc09233` 与搬迁前完全一致（`failures=0 rejected=0`）。
- `local-ai.ts` 拆分第四批（**已完成，哈希与同一时刻基线一致**）：技能选项评分整组（`pickSkillOption` / `safeSkillFallback` / `pickSkillOptionRaw`，848 行，其中 `pickSkillOptionRaw` 是 815 行的 action 分支链）抽到 `ai-skill-option.ts`（921 行）。依赖用注入而非回引：`equipCardValue` / `equippedCards` / `isDodge` / `isEnemy` / `isPeach` / `isRedCard` / `isSlash` 七个本地判定评分函数、`virtualSlashTargetIndices`（定义在 `game-actions/index.ts`，新模块不能引桶），以及 `noteSkillTrace` 回调（把 `lastSkillTrace` 的写入留在 `local-ai.ts`，避免搬模块级可变状态）由 `initAiSkillOption(deps)` 注入；`kingdomOf` 改为从 `game-actions/base` 直接导入。`local-ai.ts` 8422 → 7583 行。验证：`npx tsc -b . --force` 0 错误；20 局逐局哈希与 `hashAgg=7a7e3e32bdc09233` 完全一致（`failures=0 rejected=0`）；依赖方向检查、`_checks-ai`、`_checks-core` 通过。
- `local-ai.ts` 拆分第五批（**已完成，哈希与同一时刻基线一致**）：`aiRespond` 里最大的两个 `case` 分支体整块搬到 `ai-respond-branches.ts`（2229 行）——`SKILL_ACTIVATE_CONFIRM`（1074 行，内部是 108 条 skillId 的二次 `switch`）与 `SKILL_CHOOSE_TARGET`（1076 行）。做法是「分支 → 函数」而非整函数搬迁：先用 AST 取 case 块，把**直接属于该 case 块**的 `break` 逐条改成 `return`（`SKILL_ACTIVATE_CONFIRM` 40 条、`SKILL_CHOOSE_TARGET` 102 条），嵌套 `switch`/循环内的 `break` 原样保留（前者 115 条、后者 1 条），再整体降一级缩进。两个分支的自由变量只有 `state` / `playerId` / `ctx` / `targetIndex` / `payload` 五个，且都不写 `traceCandidates` / `traceMeta` / `lastRespondSearch`，所以签名就是这五个参数，`payload` 仍为 `any`，与原分支共享同一对象引用。8 个引擎判定（`aliveEnemies` / `myGenerals` / `equippedCards` / `isDodge` / `isEnemy` / `isPeach` / `isSlash` / `lowestValueCardsWithEquip`）由 `initAiRespondBranches(deps)` 注入，模块不反向 import `local-ai`；其余依赖（`pickSkillOption` / `keepValue` / `knowsSkill` / `getAttackRange` / `getHandLimit` / `getGeneralById` / `isWeak` / `currentPhaseKey` / `hongyuanPicks` / `hongyuanDrawWorth`）全部直接 import 具体模块。`local-ai.ts` 7591 → 5446 行。验证：`npx tsc -b . --force` 0 错误；搬迁前后函数体逐行比对 0 差异（行数 1074/1074、1076/1076，唯一允许的差异是 `break`→`return`）；20 局逐局哈希与 `hashAgg=7a7e3e32bdc09233` 完全一致（`failures=0 rejected=0 maxSteps=751`）；依赖方向检查、询问覆盖检查、`_checks-ai`、`_checks-core` 通过。
- `local-ai.ts` 拆分第六批（**已完成，哈希与同一时刻基线一致**）：`aiRespond` 剩下的最大分支 `SKILL_PICK_CARD`（470 行）整块搬到 `ai-respond-branches.ts`，成为 `respondSkillPickCard(state, playerId, ctx, targetIndex, payload)`。同样用 AST 取 case 块：**直接属于该块**的 `break` 59 条逐条改 `return`，嵌套 `switch`/循环内的 3 条原样保留，整体降一级缩进。自由变量仍是 `state` / `playerId` / `ctx` / `targetIndex` / `payload` 五个，外加 3 个模块级依赖：`lowestValueCards` 与 `equipCardValue` 由 `initAiRespondBranches(deps)` 新增注入（模块不反向 import `local-ai`），`cardNameLength` 直接 import `./card-name-length`。`local-ai.ts` 5451 → 4985 行，`ai-respond-branches.ts` 2228 → 2716 行。验证：`npx tsc -b . --force` 0 错误；20 局逐局哈希 `hashAgg=7a7e3e32bdc09233` 与拆分前同一时刻基线完全一致（`failures=0 rejected=0 maxSteps=751`）。
- `local-ai.ts` 拆分第七批（**已完成，哈希与同一时刻基线一致**）：`aiRespond` 的三个响应块整块搬到 `ai-respond-branches.ts`——闪响应（`DODGE` / `AOE_DODGE`，177 行）、杀响应（决斗 / 南蛮 / 万箭，58 行）、求桃（`PEACH_SAVE_ASK`，42 行），成为 `respondDodgeOrAoe` / `respondSlashOrAoe` / `respondPeachSave`。与技能类分支不同，这三块会**写 trace**：前两个往 `traceCandidates` / `traceMeta` 里记候选与元数据，求桃还要写 `traceChosenKey`，所以签名比前几刀多两个 trace 参数，求桃改成返回 `string | undefined` 由调用点回填 `traceChosenKey`。直接 import 的依赖：`canWeijing` / `holdsLastHandForAoe` / `pickDodge` / `pickSlash` / `pickYiliePair` / `pickZhenshanPartner` / `planPeachSave` / `takeAoeDamageByChoice`（均来自 `ai-respond-helpers`）、`dodgeHoldValue`（`ai-forecast`）；新增注入 3 个：`qiaoyanWillPrevent`（local-ai 私有）、`xiaofanResponseCandidates`（定义在 `game-actions/index.ts`，新模块不能引桶）、`xiaofanResponseWorth`（local-ai 私有）。`local-ai.ts` 4985 → 4724 行，`ai-respond-branches.ts` 2716 → 3058 行。`aiRespond` 的 `switch` 至此只剩技能交互类分支（每块几十行）。验证：`npx tsc -b . --force` 0 错误；20 局逐局哈希 `hashAgg=7a7e3e32bdc09233` 与拆分前完全一致（`failures=0 rejected=0 maxSteps=751`）。
- `local-ai.ts` 拆分第八批（**已完成，哈希与同一时刻基线一致**）：`aiRespond` 剩下的**全部 47 个技能交互 case**（选牌 / 交牌 / 排序 / 拆装 / 改判等，581→1329 行，约 749 行）整段搬到 `ai-respond-branches.ts`，成为 `respondSkillInteractions`。这一刀的做法与前面不同：整段在新函数里仍是**一个 switch**，所以 `break` 语义不变、一条都不用改，只是外包一层 `switch (pending.type)`、末尾返回 `traceChosenKey`。`aiRespond` 的 `switch` 至此只剩 4 个分支（闪 / 杀 / 求桃 / 技能确认），其余全部由 `default` 转发。新增注入 2 个：`guanxingDrawValue`（local-ai 私有评分）与 `getRolloutDepth`（`rolloutDepth` 是 local-ai 的模块级 `let`，用 getter 注入，块内两处 `rolloutDepth === 0` 改成 `getRolloutDepth() === 0`）；`isRedCard` / `isDelayedTrickInJudgeZone` 复用既有注入（首次 tsc 漏注入报了 TS2304，补上即可）。`local-ai.ts` 4724 → 3980 行，`ai-respond-branches.ts` 3058 → 3846 行。验证：`npx tsc -b . --force` 0 错误；20 局逐局哈希 `hashAgg=7a7e3e32bdc09233` 与拆分前完全一致（`failures=0 rejected=0 maxSteps=751`）。
- `turn-manager.ts` 拆分第一刀（**已完成，哈希与同一时刻基线一致**）：结束阶段技能结算整组搬出——`runEndPhaseSkills`（870 行的 if 链，逐个询问结束阶段技能）与它专用的 `isHandMinOverall` 一起进新文件 `turn-end-phase.ts`（962 行）。这段与回合推进主干没有共享状态（AST 自由变量扫描确认：只用到 3 个本文件符号），但结算函数大多定义在 `game-actions/index.ts`，新模块不能引桶，因此 16 个触发函数（`maybePingjian` / `triggerBifa` / `triggerDaili` / `triggerFanshiAwaken` / `triggerGoude` / `triggerJieliEnd` / `triggerKuanshi` / `triggerLizhan` / `triggerMoshi` / `triggerNishou` / `triggerPitian` / `triggerQiluan` / `triggerShefu` / `triggerShuliang` / `triggerXiaoji` / `virtualSlashTargetIndices`）与本文件的 `triggerLiangyinIn` 由 `initTurnEndPhase(deps)` 注入；能直接 import 的走具体子模块：`chainGeneral`（`game-actions/damage`）、`clearEquipSlot` / `pushReplacedEquip`（`game-actions/base`）。`getGeneralName` 原是本文件私有定义，与 `generals.ts:5137` 的同名导出逐字等价，新模块直接用后者的。搬迁前后两个函数体逐字节一致（AST 切片比对）。`turn-manager.ts` 4954 → 4088 行。验证：`npx tsc -b . --force` 0 错误；回滚实验（恢复拆分前 `turn-manager.ts`、移走新模块）与恢复后各跑一次 20 局，`hashAgg=b1645ad7cfd3972f` 完全相同——该值与早前记录的 `7a7e3e32bdc09233` 不同，是这段时间工作区其它改动造成的基线漂移（`maxSteps` 也从 751 变成 1713），不是本刀引入。
- `turn-manager.ts` 拆分第二刀（**已完成，哈希与同一时刻基线一致**）：判定阶段整组搬到新文件 `turn-judge-phase.ts`（441 行）——`startJudgePhase` / `runJudgePhase` / `processNextJudge` / `continueDelayedTrickJudge` / `nextJudgeReceiver` / `resolveJudge` / `hasBlackCard` / `judgeInterveneSkillName` / `findJudgeIntervenor` / `continueJudgePhase` / `checkTiandu` / `maybeChigang` / `maybeQinxue` / `maybeGuixiang`（连同它专用的模块级 `guixiangBusy`）。这一组内部互调，所以整组一起搬；与回合推进主干只有两个交接点（`beginActionPhase` / `finishJudgePhaseAndContinue`）留在 `turn-manager.ts`，连同 3 个只能注入的结算原语（`askLuoying` / `checkZhuwei` / `resolveMoukuiJingAfter`）一起由 `initTurnJudgePhase(deps)` 注入；`dealDamage` 从 `game-actions/damage` 直接 import。`startJudgePhase` / `continueDelayedTrickJudge` / `judgeInterveneSkillName` / `findJudgeIntervenor` / `continueJudgePhase` 仍被 `game-actions/index.ts`、`game-actions/judge.ts` 与 checks 引用，`turn-manager.ts` 用 `export { … } from './turn-judge-phase'` 保持对外路径不变。`turn-manager.ts` 4087 → 3705 行。验证：`npx tsc -b . --force` 0 错误；20 局 `hashAgg=b1645ad7cfd3972f` 与拆分前同一时刻基线一致（`failures=0 rejected=0 maxSteps=1713`）。
- `turn-manager.ts` 拆分第三刀（**已完成，哈希与同一时刻基线一致**）：弃牌阶段整块搬到新文件 `turn-discard-phase.ts`（607 行）——`maybeSkipDiscardPhase` / `enterDiscardPhaseOrSkip` / `continueAfterYanyu` / `continueAfterZhouxuan` / `proceedAfterShuomeng` / `enterDiscardPhase` / `handleDiscard` / `finishDiscardPhaseTail`，以及它们用到的 `maybeQiaobian` / `resolveNishouSwaps` / `swapQingzhongHands` / `isEquipMaxOverall` / `equipCountOf`。与回合推进主干只有一个交接点（`finishTurn`），连同 19 个只能注入的结算原语由 `initTurnDiscardPhase(deps)` 注入；`maybeGuixiang` 从上一刀的 `turn-judge-phase` 直接 import。8 个原本对外导出的函数（`enterDiscardPhaseOrSkip` / `continueAfterYanyu` / `continueAfterZhouxuan` / `proceedAfterShuomeng` / `enterDiscardPhase` / `handleDiscard` / `finishDiscardPhaseTail` / `swapQingzhongHands`）由 `turn-manager.ts` 用 `export { … } from` 保持路径不变——`game-actions/index.ts`、`game-actions/auto-execute.ts`、`ai-draft.ts`、`local-ai.ts` 都从这里取。首轮 tsc 报出三处遗漏：`cardKeepValue` 的签名是 `(card: Card) => number` 而不是 `(state, …)`、`resolveNishouSwaps` 用到 `resolveNishouPendingSwap`（来自 game-actions 桶，需注入）、`isEquipMaxOverall` 依赖 `equipCountOf`（需一起搬）；补齐后 0 错误。`turn-manager.ts` 3705 → 3214 行。验证：`npx tsc -b . --force` 0 错误；20 局 `hashAgg=b1645ad7cfd3972f` 与拆分前同一时刻基线一致（`failures=0 rejected=0 maxSteps=1713`）。
- `turn-manager.ts` 拆分第四刀（**已完成，哈希与同一时刻基线一致**）：出牌阶段入口搬到新文件 `turn-action-phase.ts`（443 行）——`beginActionPhase`（370 行：进入出牌阶段时的主动技询问）与它专用的 `isHpMaxOverall`；`DUFENG_SLOTS` 常量一并挪到新模块并 `export`，`turn-manager.ts` 改为 import（`resolveDufeng` 仍在原地用它，方向保持 turn-manager → 新模块）。13 个只能注入的结算原语（`loseHp` / `maybeBolanActionPhasePrompt` / `maybeMingfangAction` / `maybeShanduanPhase` / `maybeTongxie` / `maybeXiongjinActionStart` / `maybeZhuri` / `triggerMeibu` / `triggerMumu` / `triggerQingzheng` / `triggerShanjia` / `triggerXiashu` / `triggerZhendu`）由 `initTurnActionPhase(deps)` 注入；另从 `turn-judge-phase` / `turn-discard-phase` 直接 import 已有的 `maybeGuixiang` / `enterDiscardPhaseOrSkip` / `maybeQiaobian` / `resolveNishouSwaps`。`beginActionPhase` 被 `game-actions/index.ts`、`game-actions/auto-execute.ts` 与 6 个 checks 引用，`turn-manager.ts` 用 `export { beginActionPhase } from './turn-action-phase'` 保持导出（首次 tsc 因漏这行报了 8 处 TS2459，补上后 0 错误）。`turn-manager.ts` 3213 → 2860 行。验证：`npx tsc -b . --force` 0 错误；回滚实验与恢复后各跑一次 20 局，`hashAgg=0ec9f22b181eba64` 完全相同——该值与第三刀时的 `b1645ad7cfd3972f` 不同，同样是工作区其它改动造成的基线漂移（`maxSteps` 1713 → 1561），不是本刀引入。
- `turn-manager.ts` 拆分第五刀（**已完成，哈希与同一时刻基线一致**）：判定阶段之后的阶段衔接搬到新文件 `turn-phase-flow.ts`（382 行）——`finishJudgePhaseAndContinue`（285 行：判定结束后按「摸牌跳过 / 出牌跳过」分流）、`drawForTurn`（摸牌张数与突袭/英姿的取舍）、`notifyDrawPhaseSkipped`、`hasYingziSkill`、`isHandMaxOverall`。注入面只有 5 个（`finishTurn` 与 4 个只能注入的结算原语 `maybeHongyuan` / `maybeShanduanPhase` / `maybeZhuri` / `triggerTunchu`）；`beginActionPhase` / `enterDiscardPhase` / `maybeQiaobian` / `maybeSkipDiscardPhase` / `resolveNishouSwaps` / `maybeGuixiang` 从前面几刀拆出的模块直接 import。`finishJudgePhaseAndContinue` 与 `notifyDrawPhaseSkipped` 仍被 `game-actions/index.ts` 等引用，由 `turn-manager.ts` re-export。首轮 tsc 报了 3 处漏 import（`applyDrawPhaseHooks` / `drawCards` / `noteDeckDraws`），补齐后 0 错误。`turn-manager.ts` 2860 → 2534 行。验证：`npx tsc -b . --force` 0 错误；回滚实验与恢复后各跑一次 20 局，`hashAgg=61c99b41ec4b19ce` 完全相同（与第四刀时的 `0ec9f22b181eba64` 不同，仍是工作区其它改动带来的漂移）。
- `turn-manager.ts` 拆分第六刀（**已完成，哈希与同一时刻基线一致**）：回合开始（准备）阶段搬到新文件 `turn-start-phase.ts`（922 行）——`runTurnStart`（810 行的技能询问 if 链：观星 / 洛神 / 突袭 / 明芳 / 思论 / 贤膺 / 隐兵 / 遣伏 / 庸略 / 奋嗣 / 慕音 / 缄默 / 洛神改判等）与只被它使用的 `triggerFrontFlipSkills`。与 `turn-end-phase` 同构：与主干只有两个交接点（`advanceAfterTurn` 与准备阶段的收尾判断），连同 16 个只能注入的结算原语（`askLuoying` / `expireTongxieMarks` / `grantJilue` / `maybeMingfangTurnStart` / `maybeSilunPrep` / `maybeSunquanShenDianli` / `maybeXianyingPrep` / `refillYingmenVisitors` / `resolveLuoshenJudge` / `triggerBifaTurnStart` / `triggerFensi` / `triggerMuyinTurnStart` / `triggerXianfuChoose` / `triggerYonglueQueue`）以及仍在原地的 `maybeFeiyang` / `triggerXingbuPrepDiscard` / `triggerZhiming` / `triggerLiangyinIn` 一起由 `initTurnStartPhase(deps)` 注入（共 19 个）。`runTurnStart` 仍被 `game-actions/index.ts` 与 checks 引用，由 `turn-manager.ts` re-export。`turn-manager.ts` 2534 → 1725 行。验证：`npx tsc -b . --force` 0 错误（这一刀一次通过，没有漏 import）；20 局 `hashAgg=61c99b41ec4b19ce` 与拆分前同一时刻基线一致（`failures=0 rejected=0 maxSteps=1561`）。
- `turn-manager.ts` 拆分第七刀（**已完成，哈希与同一时刻基线一致**）：行动单元推进与回合间续接搬到新文件 `turn-advance.ts`（445 行）——`executeCurrentStep` / `advanceStep` / `takeSpecialAction` / `restoreAfterSpecialAction` / `specialExcludedSeats` / `getUnitCandidates`（行动单元的执行与特殊插入行动）、`advanceAfterTurn` / `resumeAdvanceAfterTurn` / `resumeStalledTurn` / `expireYuheng`（回合切换与停滞续接）、`advanceLandlordTurn` / `advancePairTurn`（斗地主 / 欢乐成双的座位推进）、`triggerDianjun` / `triggerTuweiReturn` / `maybeTianfengGanggengEnd`。注入面只有 6 个：`startNewRound`（保留的公共入口）、`factionName`（本文件工具）、`maybeFeiyang`（被 `handleEndTurn` 与 `turn-start-phase` 共用，故留在原地）、`expirePingjian` / `maybeZhuri` / `syncCardState`；`dealDamage` 从 `game-actions/damage` 直接 import，`bumpLandlordRound` / `nextLandlordSeat` / `bumpPairRound` / `nextPairSeat` 仍从 modes 导入。`advanceAfterTurn` / `resumeStalledTurn` / `resumeAdvanceAfterTurn` 由 `turn-manager.ts` re-export（`resumeAdvanceAfterTurn` 被 `game-actions/responses/special.ts` 使用，首次 tsc 报 TS2724 后补上）。`turn-manager.ts` 1725 → 1348 行。验证：`npx tsc -b . --force` 0 错误；20 局 `hashAgg=61c99b41ec4b19ce` 与拆分前同一时刻基线一致（`failures=0 rejected=0 maxSteps=1561`）。
- `turn-manager.ts` 拆分第八刀（**已完成，哈希与同一时刻基线一致**）：回合收尾 `finishTurn`（390 行）搬到新文件 `turn-finish.ts`（465 行）。它负责结束阶段主动技的询问（结束阶段的大块 if 链仍在 `turn-end-phase`）、判定「本回合是否结束」，然后交给 `advanceAfterTurn` 切换行动单元。注入 16 个：`triggerLiangyinIn` / `triggerZhiming`（仍留在 turn-manager 的共用触发）+ 14 个只能注入的结算原语（`expireBolan` / `maybeJianbaiEnd` / `maybeJinjinReturn` / `maybeMingfangEndPindian` / `maybeShijiEnd` / `maybeXianyingEnd` / `maybeZhuri` / `restoreChuanwu` / `triggerChumingTurnEnd` / `triggerGaoshi` / `triggerJianjiTurnEnd` / `triggerKuduDraw` / `triggerLipanTurnEnd` / `triggerZhimeng`）；`advanceAfterTurn` / `triggerDianjun` / `triggerTuweiReturn` / `maybeTianfengGanggengEnd` 从 `turn-advance` import，`runEndPhaseSkills` 从 `turn-end-phase` import。`finishTurn` 由 `turn-manager.ts` re-export（`game-actions/index.ts`、`auto-execute.ts` 等仍从这里取）。`turn-manager.ts` 1348 → 984 行。验证：`npx tsc -b . --force` 0 错误（一次通过）；20 局 `hashAgg=61c99b41ec4b19ce` 与拆分前一致（`failures=0 rejected=0 maxSteps=1561`）。
- `game-actions/index.ts` 拆分第十刀（**已完成，哈希与同一时刻基线一致**）：11 个「简单响应/续接」处理器搬到新文件 `game-actions/respond-simple.ts`（1070 行）——`respondSkillFankuiPick` / `applyQiaobianSkip` / `useCaseSimayiJieJiaozhao` / `respondSkillGuanxingArrange` / `respondFireAttackShow` / `respondSkillTuxiChoose` / `respondJudgeIntervene` / `respondSkillMijiGive` / `respondSkillLuanwuResponse` / `respondSkillShuomengCard` / `respondXuanbeiPick`。选型依据是脚本扫描 index.ts 全部顶层函数的「行数 × 本文件依赖数」：这批单个函数的本文件依赖只有 0～2 个（`handleRespondImpl` 1585 行/34 个、`respondSkillPickCard` 1261/27、`handleSlashUse` 628/28 等大块依赖面太大，暂不动）。搬出后仍有 19 个符号留在主干（`handleSlashUse` / `advanceTurnGuarded` / `dropLuoyingAskFor` / `pushHuiyunOptions` / `tuxiShownCard` / `isCardUsableAsAttack` / `startXiaofanResponse` / `maybeQianya` 与 11 个 turn-manager 入口），由 `initRespondSimple(deps)` 注入——新模块不引桶、不反向依赖 `index.ts`（依赖方向检查通过）。`SkillUseCaseArgs` 是 index.ts 的本地接口，新模块复制了一份等价定义。`game-actions/index.ts` 29940 → 28993 行。验证：`npx tsc -b . --force` 0 错误（首轮漏了 `initRespondSimple` 的 import、`SkillUseCaseArgs` 定义与 `C2S_UseSkill` 类型，逐条补齐）；`_import-guard-check` 通过；20 局 `hashAgg=61c99b41ec4b19ce` 与拆分前同一时刻基线一致（`failures=0 rejected=0 maxSteps=1561`）。
- `game-actions/index.ts` 拆分第十一刀（**已完成，哈希与同一时刻基线一致**）：确认/拒绝与延时锦囊结算组搬到新文件 `game-actions/respond-confirm.ts`（1034 行）——`handleConfirmDecline`（311 行，`confirm` 里的 decline/cancel 分支）、`respondTrickTargetCardPick`（227 行，拆/顺/火攻的选牌）、`respondPeachSaveAsk`（210 行，求桃）、`executeDeferredTrickEffect`（173 行，延时锦囊到点结算）。这四个函数单个的本文件依赖都在 4～6 之间，合起来要注入 26 个（`ZHENLIE_TRICK_NAMES` / `advanceTurnGuarded` / `applyXuanzhuResponse` / `blockedByQianxi` / `calcKillDamage` / `confirmCaseYangzhongJueTuKeep` / `continueYingtuGive` / `drawTwoCount` / `fuqiBlocksResponse` / `markBasicUsed` / `maybeDoubleSwords` / `maybeWenyangQuedi` / `resolveSkillOption` / `slashDamageOpts` / `startXiaofanResponse` / `triggerJianjiang`，以及 `beginActionPhase` / `continueFromPrepPhase` / `continueTurnFromJudge` / `enterDiscardPhaseOrSkip` / `finishDiscardPhaseTail` / `finishDrawPhaseAfterXunxun` / `finishJudgePhaseAndContinue` / `finishTurn` / `proceedAfterShuomeng` / `startJudgePhase` 这 10 个 turn-manager 入口），由 `initRespondConfirm(deps)` 注入。新模块不引桶、不反向依赖 `index.ts`。`game-actions/index.ts` 28993 → 28099 行。验证：`npx tsc -b . --force` 0 错误（一次通过）；`_import-guard-check` 通过；20 局 `hashAgg=61c99b41ec4b19ce` 与拆分前一致（`failures=0 rejected=0 maxSteps=1561`）。
- `game-actions/index.ts` 拆分第十二刀（**已完成，哈希与同一时刻基线一致**）：12 个「无懈响应 / 南蛮万箭 / 防守闪 / 自动执行续接」类处理器搬到新文件 `game-actions/respond-batch.ts`（约 1090 行）——`handleNegateRespondImpl` / `resolveTrickArrows` / `processAutoExecutePendingImpl` / `tryAoeVirtualDodge` / `confirmCaseZhangliaoTuxi` / `useCaseZhuzhiAnguo` / `confirmDengzhiSujian` / `useCaseEquipZhangbaSpear` / `useCaseLiubeiRende` / `confirmCaseDaqiaoLiuli` / `applyZhenshanResponse` / `noteGainedHandCards`，均只在 index.ts 内部使用（不对外导出）。注入 25 个（主干私有：`applyXuanzhuResponse` / `applyZhendanRespond` / `blockedByQianxi` / `cannotUseHandCards` / `consumeWineBonus` / `equippedCount` / `fuqiBlocksResponse` / `gainedHandBaseline` / `getDirectionalTargets` / `isZhichiImmune` / `maybeCongjian` / `maybeDoubleSwords` / `maybeHongyuan` / `maybeQianya` / `maybeWeishuDraw` / `maybeYingtuTrigger` / `ownershipBaseline` / `resolveNegateWindow` / `slashLimitReached` / `triggerJianjiang` / `tuxiPickCap` / `tuxiShownCard` / `zhenshanRequiredBasic`，以及 `continueFromPrepPhase` / `finishTurn` 两个 turn-manager 入口），由 `initRespondBatch(deps)` 注入。新的坑：这批函数用到 index.ts 的三个本地参数接口 `TrickCaseArgs` / `ConfirmCaseArgs` / `SkillUseCaseArgs`，新模块各复制一份等价定义；`resolveTrickArrows` 里 `getDirectionalTargets(...)` 走注入后返回 `any`，导致后续 `.filter(t => …)` 的参数报 implicitly any，改成 `(… as GeneralInstance[])` 断言即可。`game-actions/index.ts` 28099 → 27165 行。验证：`npx tsc -b . --force` 0 错误；`_import-guard-check` 通过；20 局 `hashAgg=61c99b41ec4b19ce` 与拆分前一致（`failures=0 rejected=0 maxSteps=1561`）。
- `damage.ts` 拆分第一刀（**已完成，哈希与同一时刻基线一致**）：伤害结算之后的技能触发群整段搬到新文件 `game-actions/damage-triggers.ts`（837 行，37 个符号）——`triggerExpansionDamageHooks` / `maybeShangshi` / `triggerYimou` / `triggerXianfuDamage` / `triggerLingjuFenxin` / `triggerJiangJieDiscard` / `maybeBingyiDiscard` / `maybeZongxuan` / `triggerJuejing` / `expDrawTo` / `triggerDamagePassiveSkills` / `chainGeneral` / `triggerZhendanDraw` / `checkKuanshiPrevent` / `triggerChenqing` / `maybeShanduanDamage` / `maybeHuaiyuanDeathTransfer` / `maybeWeishuDiscard` / `askLuoying` / `askJiushiAfterDamage` / `askJiushiDyingWine` / `maybeGezhi` / `mingdianAvailableNames` / `mingdianCandidates` / `handleZuDamageHooks` / `handleZhongshiDamageHooks` / `maybeTanfengDamage` / `maybeXieshu` / `markXieshuDisabled` / `maybeHuanghan` / `maybeBaozu` / `maybeSilunDamage` / `tongxieMarkActive` / `pushTongxieDamageAsk` / `maybeTongxieDamage` / `maybeXianyingDamage`，外加接口 `TongxieDamageQueue`。注入 7 个仍留在 `damage.ts` 的辅助（`askChooseTarget` / `askSkill` / `drawForGeneral` / `loseHp` / `queueGangliePrompts` / `queueQianlongPrompt` / `triggerKaigong`，由 `initDamageTriggers(deps)` 注入）；`damage.ts` 反向 import 新模块（单向），并把 16 个原本 `export function` 的符号用 `export … from './damage-triggers'` 保留出口，`index.ts` 桶、`responses/*`、`dodge-response.ts`、`pindian.ts`、`roguelike-battle.ts`、`turn-end-phase.ts` 的 import 路径零改动。`damage.ts` 3096 → 2286 行。踩到的坑：AST 依赖扫描最初把 `ts.isTypeReferenceNode(p) && p.typeName === n` 也算作「声明」，于是 `GameState` / `GeneralInstance` / `Card` 这类纯类型引用被判成局部声明、新模块漏 import（首版 `damage-triggers.ts` 直接 TS2304）；去掉该条件后类型引用正确归到 import 侧。
- `damage.ts` 拆分第二刀（**已完成，哈希与同一时刻基线一致**）：濒死与死亡整组下沉到新文件 `game-actions/dying.ts`（423 行）：`enterDyingState`（165 行：不屈翻「创」→ 陈情 → 还阴 → 完杀筛询问队列 → 逐人求桃 `PEACH_SAVE_ASK` → 酒诗 / 死谏 / 仁心 / 宝族 → 涅槃 / 顽抗按「最后入队=最先询问」）、`resolvePangtongNiepan`、`clearDyingRescuePrompts`、`duanchangSkillOptions`、`handleDeath`（158 行）。注入 4 个留在 `damage.ts` 的辅助（`askChooseTarget` / `askSkill` / `drawForGeneral` / `triggerNishou`，由 `initDying(deps)` 注入）；`triggerChenqing` / `markXieshuDisabled` / `maybeBaozu` / `askJiushiDyingWine` / `triggerLingjuFenxin` / `maybeHuaiyuanDeathTransfer` / `triggerDamagePassiveSkills` 直接从 `./damage-triggers` import（方向 dying → triggers，无需再注入）。`resolvePangtongNiepan` / `duanchangSkillOptions` 用 `export … from './dying'` 保留出口。`damage.ts` 2286 → 1908 行。剩余主体是 `dealDamage`（1137 行）：它是单一顺序流程（前置校验 → 逐目标伤害结算 → 濒死 → 触发群），内部没有天然缝，继续切只能改控制流，收益与风险不成比例，故 `damage.ts` 到此为止。
- **并行会话导致的假失败（本轮已核实，非拆解引入）**：第二刀落地后 `_legal-check` 的「主动技全部可查（37 个）」报缺 `chentai_zu_dongxu`。回滚实验——把 `damage.ts` 恢复成本轮拆分前的原始版本并删掉 `damage-triggers.ts` / `dying.ts` 后重跑——**同样失败**，证明与本轮拆解无关；`git diff` 显示并行会话正在改写动虚实现（`dongxuPierceTurn` 分支改成 `askSkill('chentai_zu_dongxu_damage', …)`、删掉 `dongxuPhaseKey` 阶段位），中途把 `registerSkillHandler('chentai_zu_dongxu', …)` 的注册弄丢。补齐该注册即可恢复。
- 选将三表补登（**已修复，`_checks-ai` 恢复全绿**）：`_checks-ai` 的「定位表 / 梯度表 / 布阵表缺口不扩大」三条同时变红（133>132、140>139、2>1）。缺口来自并行会话新增的两名武将：`chunyuqiong_mou`（谋淳于琼）三表皆缺、`lvmeng_mou`（谋吕蒙）三表皆缺，另有 `xiahoudun` 的布阵定位从未登记。补登：`GENERAL_ROLES` 加 `chunyuqiong_mou: ['tank']`、`lvmeng_mou: ['tank', 'card']`；`GENERAL_TIER_SCORE` 加 `chunyuqiong_mou: 4`、`lvmeng_mou: 4`；`POSITION_ROLE_BY_ID` 加 `chunyuqiong_mou: 'tank'`、`lvmeng_mou: 'tank'`、`xiahoudun: 'tank'`。补后缺口回到 132/139/0，三条检查通过；`check:selfplay:fast` 的 `hashAgg` 不变（自对弈种子池不含这三人）。定位依据：谋淳于琼 5 血、领戍卖血摸牌 + 顽抗濒死反复回血；谋吕蒙 4 血、克己弃牌换护甲并抬高手牌上限。（**后续变更**：`GENERAL_TIER_SCORE` 与 `general-tier.ts` 已于 2026-11-22 整体删除，梯度表与对应两条断言一并移除，见下条。）
- `_checks-skills-1.ts` 的 `[自对弈]` 段拖慢整套检查（**已修**）：该段三次调用 `runSelfPlayGame` 时没有关搜索实验，单局数分钟，`npm run check` 因此从数分钟涨到 30 分钟以上（首次全量跑 34 分钟仍未结束被中止）。回滚实验（恢复拆分前 `local-ai.ts`、移走新模块）同样卡在同一段，证明与拆解无关；`--fast` 下 36 秒即可跑完 1139 步，说明不是死循环而是搜索开销。修法：该段前后用与 `_selfplay.ts --fast` 相同的一组 `experiments`（`macro_pimc` / `play_rollout` / `value_prior` / `respond_rollout` / `negate_rollout` 全关）包一层 `loadPatchBank`，因为这里只验证「同种子对局完全一致」与「能正常结束」，不验证搜索质量。
- `npm run check` 当前仍有 2 项失败，都与本次拆分无关（`tsc` 0 错误、20 局哈希不变）：
  - `捷悟：展示同花色手牌后摸一张`（`_checks-skills-3.ts:250`）。实现位于 `game-actions/expansion-cards.ts`，该文件在第四刀时只有 298 行（7 个函数），现已 357 行并新增了 `maybeJiewu` / `settleJiewuShow` / `settleJiewuTop`，是并行会话正在开发的捷悟②；文件修改时间（08:52）晚于本次拆分的写入时间（08:46），而 20 局哈希不受影响（采样未触发该路径）。
  - `所有技能 id 都能归属到已定义的技能、机制或已登记的子阶段`（`_skill-id-check`）：未归属项是 `luyusheng_zu_jianbai_end_card`（`index.ts:14102` / `15188`），在 `git diff` 里是新增行，属并行会话新增的坚白②交牌子阶段，未在检查器的子阶段登记表里登记。其余 18 个套件单独复跑全部通过。
- 共享类型拆分（**已完成，验证通过**）：`shared/src/index.ts`（2063 行单文件）拆为 9 行 barrel + `shared/src/types/` 四个文件——`cards.ts`（253 行：阵营/阶段/花色/牌名/装备槽枚举 + `Card`/`EquipZone`/`SkillDefinition`/`GeneralDefinition`）、`general.ts`（1128 行：`GeneralInstance`）、`state.ts`（313 行：`Player`/选将布阵/`RoundState`/`GameState`/战绩/`NegateWindow`）、`protocol.ts`（385 行：客户端视图、`ResponseType`、`PendingResponse`、日志与特效、`C2S_*`）。对外导入路径不变（仍是 `sgsoffline-shared`），`shared` 单包 `npx tsc -b . --force` 0 错误，client 全量 `npm run check` 退出码 0、20 局逐局哈希 `hashAgg=7a7e3e32bdc09233` 不变。类型层存在 `state ↔ protocol` 的双向引用（`GameState.pendingResponseQueue` ↔ `GameStateClientView.roundState`），TS 允许，运行期无环（枚举值只来自 `cards.ts`）。**并行协作提示**：`state.ts` / `protocol.ts` 的 import 语句由另一个并行会话补全，本人只改了 `general.ts`，补齐后未再触碰这两个文件。
- `GeneralInstance` 的二级拆分（**已完成，验证通过**）：原计划按「牌区 / 技能状态 / 回合标记 / 战斗标记」四个语义域拆，实际动手时发现 555 个字段里绝大多数是单个武将的临时标记（如 `liangzhuHelped` / `wenkanTurn`），硬套语义域会大量误分类，反而比按批次分更难查。最终改为**按 `client/src/engine/generals.ts` 的结构与顺序**整理（这是第二版，覆盖了先前按扩展批次划分的版本）：映射方式是「字段 JSDoc 里的技能名 → `generals.ts` 中该技能所属武将 → 武将在 `GENERALS` 数组中的下标」，按该下标排序，同一武将的标记相邻，武将切换处空一行。接口按 `generals.ts` 的四个大节划分：`GeneralCoreState`（28 字段，身份 / 体力 / 牌区 / 基础技能）+ `GeneralClassicMarks`（2013 经典版）/ `GeneralBalanceMarks`（平衡版）/ `GeneralBalanceExtMarks`（平衡拓展版）/ `GeneralBrawlMarks`（乱斗版）/ `GeneralCommonMarks`（50 个未绑定到具体武将的通用标记：伤害统计、翻面、护甲、通用禁用等），`export interface GeneralInstance extends` 这六项且自身为空。555 个字段中 477 个归属到具体武将（含 13 个「紧跟同技能后续字段」的继承），脚本在写盘前断言「排序前后字段名多重集逐字相等」，文件 1153 → 1332 行。验证：`shared` 单独 `tsc -b . --force` 0 错误，client 全量 `tsc` 0 错误，`npm run check` 退出码 0（23 套件全绿），20 局逐局哈希 `hashAgg=7a7e3e32bdc09233` 不变。遗留：`GeneralBrawlMarks` 仍有 1022 行（乱斗版 216 名武将），如需继续收敛，可再按 `generals.ts` 的流派注解（辅助 / 牌差 / 菜刀 / 直伤 / 控制 / 防御 / 回复）二次拆分。
- 拆解后首次跑检查出现过 3 条良助用例假失败（选项二记录 / 返乡觉醒 / 失去良助）：孤立复现与带打印复跑均正常，全量重建后连跑两次绿，判定为构建缓存未失效的假阳性，不是逻辑回归。检查前先跑一次 `npx tsc -b . --force` 可避免。
- `hashAgg` 基线会随工作区其它改动漂移：本轮期间 `local-ai.ts` / `ai-*.ts` / `responses/*` 正被外部改动，基线从 `40c21c81884af71b` 变成 `7a7e3e32bdc09233`。比对必须用**同一时刻**的前后两次结果，不能跨时段沿用旧值。
- 询问覆盖检查的盲区（**已修复**）：`_pending-coverage-check` 原先只扫描 `SKILL_OPTION_HANDLERS` / `AUTO_EXECUTE_HANDLERS` 里缩进 4 空格的字符串 key，而 68 条选项处理器迁到 `game-actions/options.ts` 的 `createOptionHandlers()` 返回对象后是**缩进 8 空格**，只在该表里登记的 id 因此被判成「找不到处理分支」（首个命中是 `lvmeng_jie_qinxue ← src/engine/turn-manager.ts:2460`）。修法：`TABLE_MARKERS` 改为 `{ marker, indent }` 数组并补 `{ marker: 'export function createOptionHandlers', indent: 8 }`，扫描时按各自缩进生成 key 正则、用花括号深度界定表块。修复后扫描 105 个文件、415 个询问 id，命中处理器 id 从 739 升到 742，套件通过。
- 询问覆盖检查的第二处盲区（**已修复，属第八刀引入**）：`AUTO_EXECUTE_HANDLERS` 迁到 `game-actions/auto-execute.ts` 后，index 里零散补充的条目改走 `registerAutoExecute('id', …)`，而检查的 `HANDLER_RES` 只认表 key 与 `registerSkill*`，于是绝途新增的 `yangzhong_zu_juetu_resume`（index.ts:26570 经 `registerAutoExecute` 注册）被判成「找不到处理分支」。修法：`HANDLER_RES` 增加 `/registerAutoExecute\(\s*(['"])([a-z0-9_]+)\1/g`；命中处理器 id 从 752 升到 754，套件通过。教训：注册形式每多一种写法，就要同步扩检查器的识别面，否则新写法天然绕开覆盖检查。
- 此前记录的 `tsc` 报错 `src/modes/Roguelike/roguelike-battle.ts` 两处 `lastStandSave` 不存在于 `RogueContext`，已随工作区的其它改动消失；`npx tsc -b . --force` 现为 0 错误。
- 拆解候选的依赖扫描（供下一批挑选）：`handleRespondImpl` 1607 行 / `respondSkillPickCard` 1214 / `respondSkillChooseTarget` 1107 / `handleSlashUse` 631 / `handleTrickCard` 565 / `handleUseSkillImpl` 453 / `handleUseCardImpl` 373 / `resolveSkillJudge` 371（本文件依赖 7 个）/ `handleSkillActivateConfirm` 330（本文件依赖 126 个，是 126 条 `confirmCase*` 的分发器）/ `handleConfirmDecline` 317 / `AUTO_EXECUTE_HANDLERS` 234（14）/ `handleDodgeResponse` 213（16）/ `handleDuelResponse` 197（9）/ `noteExpansionCardUsed` 157（4）/ `guardSkill` 142（67）。`noteExpansionCardUsed` / `handleDuelResponse` / `resolveSkillJudge` 组 / `handleDodgeResponse` 组 / `AUTO_EXECUTE_HANDLERS` 已在第四～八刀完成。`handleUseCardImpl` 已在第九刀完成。剩余 `handleTrickCard`（562 行 / 29 个注入）与 `handleSlashUse`（638 行 / 30 个注入）依赖面过大，不适合整块搬迁；若要继续，应先按「分支 → 函数」二次拆分（如先抽出 `resolveTrick*` 系列与 `handleSlashUse` 的目标校验段），把单个函数的注入面降到 15 以内再下沉。`handleSkillActivateConfirm`（126 个依赖）与 `guardSkill`（67 个）属于分发器，不宜整块搬迁。
- 金烬单动作协议用例与验证：`npx tsc --noEmit -p client` 0 错误，`npm run check` 23 套件全绿（含询问覆盖检查、依赖方向检查），`check:selfplay:fast` 20 局 `failures=0 rejected=0 maxSteps=799`。
- `_checks-core.ts`：节钺补「由目标决定交不交牌」；魄袭改为「弃哪些牌由玩家选择」后回答四张；镇胆补「非基本手牌当【闪】打出」「本轮记录已使用【闪】」。
- 批量自对弈（`--profile=bug`，搜索关闭，单局 30s）：brawl 60 局（seed 40000 起）、classic2013 40 局（40100 起）、balance_ext 40 局（40200 起）、balance 30 局（40300 起），共 170 局；最终收尾再跑 brawl 40 局（41000 起）+ classic2013 20 局（41100 起）。全部批次的卡死/异常/超时/崩溃/协议错误均为 0，**拒绝动作为 0**，退出码均为 0。
- 挟术改为「玩家选牌弃置」后，`_checks-skills-3.ts` 的用例补答 `zhonghui_zu_xieshu_pick`；死谏、见机的旧断言按参考口径改正（见上）。

---

### 第十八批（2026-11-18）：规则电脑决策链路缺陷清单（AI 决策）

> 范围：选将 → 战略目标 → 集火目标 → 技能发动 → 手牌管理 → 出牌顺序。
> 不含技能结算实现本身（那部分见前十七批）。
> 状态：**P0-1 ~ P0-8 已修复并验证**；P0-7 的出牌段 if 链迁移列为后续（见该条末）。
> 本节编号 AI-P0-x 只在本节内引用，不占用 `F-xxx` 台账编号。

#### 1. 决策链路与配置位置

| 环节 | 主要实现 | 数值/名单表 |
|------|----------|-------------|
| 选将/布阵 | `local-ai.ts` 的 `aiDraftRaw`、`draftScore` | `local-ai.ts` 的 `SKILL_SCORE`/`COMMANDER_FIT`；`general-meta.ts` 的 `GENERAL_ROLES`/`synergyWeight`；`position-score.ts` 的 `POSITION_WEIGHTS`/`POSITION_BASE`；`position-roles.ts` 的 `SLOT_OVERRIDE`/`ROLE_SLOT_BIAS` |
| 战略/预测 | `ai-strategy.ts`、`ai-memory.ts`、`ai-taunt.ts` | `ai-taunt.ts` 的 `GENERAL_TAUNT`；`deck-meta.ts` 的 `KEY_CARD_COUNTS` |
| 目标层 | `ai-objective.ts`、`ai-policy.ts` 的 `targetScore` | 目标序列与优先级写在 `ai-objective.ts` |
| 技能 | `local-ai.ts` 出牌段 + `pickSkillOptionRaw` | 分数为分支内常量，无独立表 |
| 手牌 | `local-ai.ts` 的 `keepValue`/`KeepContext`、`ai-keep.ts`、`ai-synergy.ts`、`hand-tendency.ts` | 同上，均为手写常量 |
| 出牌顺序 | `local-ai.ts` 的 `offer`/`ranked`、`ai-policy.ts`、`ai-pimc.ts`、`ai-value.ts` | `BASE_SCORE`/`EQUIP_BASE`/`PASS_SCORE`；`MACRO_MARGIN`；`VALUE_WEIGHTS` |

#### 2. P0

##### AI-P0-1 暖色方选将顺序没有判定（已修复）

- 引擎已支持让先：`shared/src/index.ts` 的 `PICK_SEQUENCE` 是 `1-2-2-…`（16 抓），`local-match.ts` 的 `pickSequenceFor` 在 `yieldedPick` 时冷暖对调。
- 修复前：`local-ai.ts` 的 `aiDraftRaw` 固定 `handlePickYield(state, Faction.WARM, false)`，永远先选。
- 正确口径：池里**只有一个核心**时先选（否则白送）；**两个以上核心**时让先——对手只能拿第 1 抓，己方连拿第 2、3 抓。
- 修复：新增 `coreScoreOf` 与 `decidePickYield`（`local-ai.ts`）：
  - `coreScoreOf = scoreGeneral + 强协同邻居数×4 + Σ协同权重×0.5`（权重 ≥5 记为强协同）；
  - 核心线 = 池内最高分 −12，且最高分需 ≥60；核心数 ≥2 时让先。
- 断言（`_checks-ai.ts`）：唯一核心先选 / 两个以上核心让先 / 让先后序列为 `COOL,WARM,WARM` / 选将入口真的写入 `yieldedPick`（两个方向各一条）。
- 验证：`_checks-ai.ts` 全部通过。

##### AI-P0-2 目标层的 `targetIndex` 不落地（已修复）

- 修复前：`detectObjective` 产出的座位全仓唯一使用点是 `PlayTrace`；`offer` 只用 `sequence` 给 key 加分，战略目标只影响“用哪类牌”，不影响“打谁”。
- 修复：`ai-objective.ts` 新增 `objectiveFocusIndex(plan, enemies)`——保护队友 / 解队友延时这两类打的是自己人，返回 `-1`；座位不在敌方名单里也返回 `-1`。`local-ai.ts` 据此得出 `preferredTarget`，取代原先只看 `strategy.focusIndex` 的口径：
  - `terms()` 的目标评分加 `OBJECTIVE_TARGET_BONUS = 8`（覆盖杀/决斗/火攻/拆/顺等全部带目标动作）；
  - `focusBias()` 的集火加权改为 `preferredTarget`；
  - 目标层失效时自动退回战略层集火目标。
- 断言（`_checks-ai.ts` 的「目标层」块）：威胁更高的敌人被改选为目标 / 该座位成为动作目标 / 解队友延时不算敌方目标 / 座位不在敌方名单时不生效 / 无目标时不加权。
- 验证：`_checks-ai.ts` 全部通过，`tsc --noEmit` 0 错误。

##### AI-P0-3 三套目标公式并存（已修复）

- 修复前：`ai-strategy.focusScore`、`ai-policy.targetScore`（`clamp(-10,28)`）、`ai-taunt.tauntScore` 各排各的；`rankEnemies` 的 `+10`、`slashTargetValue` 的 `+35/+50/+70` 与 `targetScore` 的主帅 100（再乘 0.15）量纲互不相通。
- 修复：新增 `ai-policy.enemyRankScore(g, terms)` 作为“打谁”的唯一排序口径：
  主帅 40、威胁 12×0..3、失血 6/点、`hp≤1` 斩杀窗口 35、空手 4/张、已投入火力 4/次、集火 10、卖血 `backfire` 扣分。
  - `ai-strategy` 的 `focusScore` 改为调用它（传入 `threatLevel`、`damageBackfire`、本回合命中数）；
  - `local-ai` 的 `rankEnemies` 与 `enemyTargetScore` 改为调用它，删掉 `tauntScore*0.25 + identity*0.55` 的独立公式；
  - `ai-taunt.threatLevel` 去掉 identity 分量：身份一律由调用方单独计价，避开“主帅 40 + 威胁里的身份加成”双重计数；
  - `slashTargetValue` 保留杀特有项（必中、斩杀、八卦、铁索传导），基础分改用同一函数。
- 断言（`_checks-ai.ts`「目标层」块）：主帅优先于同条件边锋 / 威胁度拉高排序 / 集火加权只差 10 分 / 卖血将被压低；原有「集火目标优先敌方主帅」「残血目标优先于满血主帅」继续通过。
- 验证：`_checks-ai.ts` 全部通过，`tsc --noEmit` 0 错误。

##### AI-P0-4 排序不筛可达性（已修复）

- 修复前：`enemies = rankEnemies(...)` 含攻击范围外的角色，`inRangeFoes` 直到出杀前才过滤；`focusBias` 对够不着的集火目标照样 `+12`，伤害摊薄在打不到的人身上。
- 修复：新增 `ai-policy.reachableFocus(preferred, inRange)`——首选在可达名单里就用它，否则退到名单首位（调用方已按威胁排序），无可达目标返回 `-1`；`local-ai` 的 `focusBias` 改用该结果。
  拆 / 顺 / 决斗 / 火攻等不吃距离的动作仍走 `terms()`（`preferredTarget`），不受影响。
- 断言（`_checks-ai.ts`）：够得着保持首选 / 够不着退到可达首位 / 无可达目标不加权 / 无首选时用可达首位。
- 验证：`_checks-ai.ts` 全部通过，`tsc --noEmit` 0 错误；同批 `check:regression` 20 局、`check:selfplay:fast` 20 局（`failures=0 maxSteps=799 rejected=0`）通过。

##### AI-P0-5 候选门槛与执行门槛不一致（已修复）

- 修复前：`viable = candidates.filter(score > 0)`，而执行门槛是 `PASS_SCORE = 20`；0~20 分的动作进入 `choosePlan` 与 `turnValueOf` 的 `peers` 参与折算，之后又被 `break` 拦下——用不会执行的动作给别的动作抬分。
- 修复：新增 `ai-policy.viableActions(candidates, threshold)`，执行门槛先于计划评分；`local-ai` 把 `handOverflow` / `slackBias` / `kongchengPressure` / `passScore` 的计算整体前移到过滤之前，`viable` 改为 `viableActions(candidates, passScore)`；`noteThresholdDecision` 改按候选最高即时分判断门槛是否改变结论。
- 断言：低于门槛的动作不参与评分。

##### AI-P0-6 计划评分偏爱“候选多”的线（已修复）

- 修复前：`turnValueOf` 把同计划的全部同伴（含比自己高分的）都当作“后续”折算，两个候选互相把对方当后续，分数一起被抬高；候选多的线因此系统性占优。
- 修复：`turnValueOf` 只累计**比当前动作更低**的同计划同伴（高分同伴是前置，在它自己那一轮计价）；跨计划仍只取最高一项的 0.5。
- 断言：回合总收益只计更低的同计划后续 / 更高分的同伴不当作自己的后续 / 同分同伴不互相抬分。
- 验证：`_checks-ai.ts` 全部通过，`tsc --noEmit` 0 错误。

##### AI-P0-7 技能发动没有四维决策（已修复，选项/目标/时机三维落地）

修复前技能的四个维度是耦合的：

| 维度 | 修复前 |
|------|------|
| 是否发动 | `local-ai.ts` 出牌段每段 `if (knowsSkill(...))` + 固定分（44~66），不进 `estimateAction` |
| 发动目标 | 分支内 `aliveEnemies(...)[0]` / `inRangeFoes[0]` / `males[0..1]`，不调用 `targetScore` |
| 发动时机 | 只靠 `onceUsed`/`limitedUsed`/阶段键，表达不了“等斩杀窗口”“留到对手回合” |
| 技能内选项 | `pickSkillOptionRaw` 的 166 个 `skillId ===` 分支，未命中一律 `safeSkillFallback`（放弃） |

- 修复：新增 `client/src/engine/ai-skill.ts`：
  - `SkillDecision { fire, targets, timing, option, score, reason }` + `SkillTiming = 'now' | 'wait-lethal' | 'hold'`；
  - `SkillRule` 注册表（`SKILL_RULES` / `decideSkill`）：登记技能可直接给出四维结论，例如强袭在体力≤2 且无斩杀窗口时返回 `timing='wait-lethal'` 而不发动；
  - `scoreSkillOption` / `decideUnregisteredSkill`：未命中分支的选项按语义表打分（摸牌/回复/桃/伤害/杀/穿透为正，交给对手/失去体力/沉底为负，体力见底时失去体力再加重），只在判得出正收益时发动——不再一律放弃；
  - `rankSkillTargets` / `skillTarget`：技能目标改走 `ai-policy.enemyRankScore` 排序 + `reachableFocus` 可达过滤，与出牌层同一个“打谁”口径；杰悟、驳龙的目标从 `aliveEnemies(...)[0]`（按座次）改为 `enemies[0]`（按价值）。
- 断言（`_checks-ai.ts` 共 14 条）：未登记技能能摸牌就发动 / 交牌与失去体力不发动 / 体力见底不为摸牌失去体力 / 选项语义伤害>杀>加上限 / 残血敌人排在满血主帅之前 / 己方不进敌方名单 / 可达名单同口径过滤 / 首选够不着退到首位 / 无首选取价值首位 / 无可达目标不指定 / 登记 id 唯一 / 强袭等窗口 / 势斩立刻发动并指定价值最高敌人 / 未登记技能走同一入口。
- 遗留：出牌段 `aiPlayOne` 里仍有 123 处 `knowsSkill(...)` 的 `offer(...)` 直接报价，尚未全部改为经 `decideSkill` 报价；已迁移的是选项层与目标层，这一项继续以 P0-7b 推进。

##### AI-P0-8 抓将/布阵缺少对手建模（已修复）

- 修复前：`counterBonus` 只吃 `rivalPicked`，没有“对手下一抓会拿谁”的前瞻；`positionFit` 的 `matchup` 用对手平均能力向量；部署阶段只按自己的 `positionScore.total` 排序。
- 修复：
  - `predictRivalPick(pool, rivalPicked, myPicked)`：对手视角的一步预测（强度 + 与对手已选的配合 + 拆我方搭档），不跑 336 种布阵枚举，避免抓将阶段成倍变慢；
  - 抓将评分加反事实项：`denialStep = rivalNow.score - rivalAfter.score`（我拿走该候选后对手最佳分下降多少），乘 `RIVAL_STEP_WEIGHT = 0.4` 计入；**对手还没选人时不启用**——否则会把“已有两输出时补辅助”压成抢输出（实测出手）。
  - `PositionContext.matchupModel: 'average' | 'worst'`：`worst` 对对手每项能力取最大值（公式里除己方 offense 外都是减项，最大值就是最不利的一手），部署阶段改用 `worst` 做 minimax。
- 断言（5 条）：预测对手首选＝池内强度最高者 / 预测结果只来自候选池 / 抢走对手搭档后对手下一抓分数下降 / worst 对位不高于平均对位 / worst 对位影响位置总分。
- 实测：郭嘉+华佗+张飞+马超池里预测郭嘉（base 88 最高）；对手已抓郭嘉时，抢走黄月英使其下一抓从 79 降到 75；郭嘉坐冷主帅对吕布+华佗，平均对位 0.30、worst 对位 -0.24。

#### 3. P1

1. ~~`useSkill` 没有 `cardUseInfo` 式预检~~（已修复，见 3.1）
2. ~~弃牌只用 `keepValue + suitAffinity`，不含队友需求、下回合行动顺序与距离~~（已修复，见 3.1）
3. ~~`guessHand` 的留牌权重是手写启发式，未校准；`evidenceFactor` 只覆盖闪/杀/桃~~（证据覆盖已补齐，见 3.1；权重仍为启发式）
4. ~~宏 PIMC 只取 4 条线、每线 2 个动作，`macroScore` 把中位数截到 ±20，`MACRO_MARGIN=8`；叶评估 `leafScore` 与 `valueOf` 是两套量纲~~（量纲已对齐并具名化，见 3.1；搜索宽度未动）
5. ~~`VALUE_WEIGHTS` 中 `commander_hp_diff`/`equip`/`delayed` 近零，`tempo` 为负；训练集为 300 局自对弈，存在自举偏差~~（方向已加守卫断言，见 3.1；权重未重新拟合）
6. ~~`aiRespond` 4681 行 switch，闪/无懈/部分拼点有前瞻与 trace~~（技能类分支的 trace 已统一兜底，濒死救桃补了可选前瞻，见 3.1；switch 未拆分）
7. ~~`analyzeStrategy` 依赖最近 48 条日志的中文正则，日志文案或同名武将会让统计静默失效~~（已改为读结构化事件，见 3.1；写日志侧的座位归属仍待补）
8. ~~数值配置分散在 6+ 文件，无单一来源与 schema 校验~~（已建 `ai-config.ts` 登记表与校验，见 3.1；hand-tendency 与 local-ai 的评分数值未纳入）

#### 3.1 P1 进度

##### P1-1 `useSkill` 补上合法性预检（已修复）

- 修复前：`local-ai.ts` 的 `use()` 有 `cardUseInfo` 双保险，`useSkill()` 直接打到引擎；引擎一次拒绝就让候选整条作废，高价候选被拒还会把出牌阶段拉空。AI 各分支各写一份 `onceUsed`/`limitedUsed`，漏判无从发现。
- 修复：`legal-actions.ts` 新增 `skillUseInfo(state, active, skillId)`，与 `cardUseInfo` 同层同口径，只回答三类：
  - 次数：`skillUseBlocked`（限五次规则，键为 `skillBaseId`）；
  - 限定技：`usedLimitedSkills` 同时比完整 id 与基础 id（引擎写限定技时两种都有）；
  - 失效：`skillBlockedReason`（失去技能 / 势力不符 / 本回合或本阶段失效 / 完杀）。
  形态合成出来的伪 id（`xxx_mod1`）在武将定义里查不到，此时不拦持有性，避免误杀。
- 接线：`aiPlayOne` 的 `useSkill` 先过 `skillUseInfo`，不可用直接 `return false`。
- 断言（9 条）：持有且未失效可用 / 合成伪 id 不被误杀 / 已失去技能不可发动 / 本阶段失效不可发动 / 失效标记清除后重新可用 / 已发动限定技不可再发动 / 限定技标记不牵连其它技能 / 达到回合上限后不可发动 / 未达上限仍可发动。
- 验证：`_checks-ai.ts` 全部通过，`tsc --noEmit` 0 错误。

##### P1-2 弃牌模型补上下回合视角（已修复）

- 修复前：`aiDiscard` 的排序分是 `keepValue + suitAffinity`。`keepValue` 已含 `buildKeepContext` 的残血/斩杀窗口/队伍桃数，但缺三件事：
  - 行动顺序：座次顺序就是行动顺序，我之后先动几个敌人决定该留几张闪；
  - 距离：攻击范围内没人时，【杀】与武器下回合照样出不去；
  - 队友短板：队友空手或残血无桃时，自己手里的桃更该留紧。
- 修复：新增 `discardContext(state, playerId, selfIndex)` → `{ enemyRun, reachable, allyShort }` 与 `discardContextDelta`：
  - 闪：`enemyRun >= 2` 时 +8；
  - 桃：`allyShort > 0` 时 +6；
  - 杀：可达 +6 / 不可达 −10；武器：可达 +4 / 不可达 −6。
  导出 `discardKeepDelta` 供断言；`aiDiscard` 的排序分改为 `keepValue + suitAffinity + discardContextDelta`，弃牌 trace 同步反映新分数。
- 断言（6 条）：够得到人时杀有加成 / 够不到时杀先让路 / 我之后两名以上敌人时闪更该留 / 敌人都在我之前时不额外留闪 / 队友空手无桃时桃更该留 / 队友手牌充足时桃不额外加权。
- 验证：`_checks-ai.ts` 全部通过（首次一条因前一步把 5 号席位改成我方导致 `allyShort` 多算一人，断言里还原阵营后通过），`tsc --noEmit` 0 错误。

##### P1-3 手牌推断的证据覆盖补上无懈（部分修复）

- 修复前：`evidenceFactor` 只认 `dodge` / `slash` / `peach`；无懈窗口的“放弃”是一条完全公开的观察，却从来没进过推断。
- 修复：
  - `public-events.ts` 的 `DeclinedKind` 加 `'negate'`；
  - `handleNegateRespondImpl` 的放弃分支记 `noteDecline(state, passerIndex, 'negate', 0.45)`（取该玩家第一名存活武将）；
  - `ai-memory.ts` 把白名单改成 `EVIDENCE_KINDS`（闪/杀/桃/无懈），读取逻辑不变（同轮内、手牌没变多才生效，摸牌即作废）。
- 断言（2 条）：没打无懈会压低对手无懈估计 / 手牌变多后证据作废。
- 未解决：`hand-tendency.ts` 的留牌权重（1.35 / 1.3 / 1.15 等）仍是手写启发式，没有统计拟合；本次只补了证据覆盖，没有动权重本身——改动它需要可复现的样本集与对比指标，并入 P1-5 的数值校准一起做。
- 验证：`_checks-ai.ts` 全部通过，`tsc --noEmit` 0 错误（首次报 `keyof KEY_CARD_COUNTS` 不可赋给 `DeclinedKind`，收窄后通过）。

##### P1-4 宏搜索的量纲与轴制具名化（已修复，宽度未动）

- 修复前：`ai-pimc.ts` 的 `macroScore` 与 `sequentialStop` 各自写一份 `Math.max(-20, Math.min(20, median / 10))`，`local-ai.ts` 的 `play_rollout` 路径再写一份——三个魔法数没人对得一起。
- 修复：抽出 `MACRO_UNIT = 10`（10 叶分 = 1 规则分）与 `MACRO_CLAMP = 20`（半格），`macroScore` 成为唯一合成入口，`sequentialStop` 与 `play_rollout` 的 `bonusOf` 都改调它；函数注释直接给出“`MACRO_CLAMP × MACRO_UNIT = LEAF_SCALE / 2`”的量纲关系。
- 断言（5 条）：正向微调被钳在半格 / 负向同样钳制 / 未触钳制时按 1:10 折算 / 钳制与叶分同量纲 / 无样本时保持先验。
- 未解决：`pickMacroReps` 仍是 `topK ? 4 : 3` 线、每线最多 2 个动作。改宽会直接抬高单次决策的推演步数，属于行为/性能权衡，必须按 AGENTS.md 用 `check:swing` 做 A/B 再动，不在本次范围内。
- 验证：`_checks-ai.ts` 全部通过，`tsc --noEmit` 0 错误。

##### P1-5 价值先验加方向性守卫（部分修复）

- 问题来源：`VALUE_WEIGHTS` 由 300 局自对弈（31490 样本）拟合，存在自举偏差——`commander_hp_diff` 0.0041、`equip_diff` 0.0073、`delayed_diff` 0.0084 近零，`tempo` 为 −0.0864（行动方反而略不利）。这三类特征的分母（4 / 8 / 4）远大于实际方差，权重被压小是拟合结构问题，不是结论。
- 本次不做：不改权重、不重跑训练。训练集自举与特征归一化需要可复现的留出集与对比指标，属于独立批次；拍脑袋改权重会直接改变所有候选排序。
- 本次做：在 `_checks-ai.ts` 加 5 条方向性守卫，保证训练跑偏时先打红测试而不是静默反过来指导决策：
  - 己方掉人压低胜率 / 敌方掉人抬高胜率 / 己方主帅掉血压低胜率 / 己方手牌优势抬高胜率 / 己方装备优势抬高胜率。
- 遗留：`tempo` 负权重未被守卫（唯一合理的守护方式是在留出集上重训后确认符号）。
- 尾项进展（2026-11-18，校准流程落地）：
  - 新增 `client/checks/engine/_value-calibrate.ts`：自对弈采样 `valueFeatures`（每局最多 40 点、每 8 步取一次）→ 按种子奇偶切 train / holdout → 在 train 上做 logistic 拟合（初值取现权重、轻微 L2）→ 在 holdout 上比较「常数基线 / 现权重 / 拟合权重」的对数损失与准确率。**不自动写回源码**，只输出证据与结论。
  - 实测（`--games 12`，train 135 / holdout 109）：常数基线 log-loss 2.2395；现权重 0.6894（准确率 0.4587）；拟合权重 2.0658（准确率 0.2477）。拟合在留出集上**明显更差**（相对 +199.7%），结论按预设判据输出「保持现值」。
  - 结果本身有价值：现权重显著优于常数基线（0.69 vs 2.24），说明特征确实带信息量；而拟合失败的主因是标签设计——同一局采样 40 个点共享一个「该局最终胜负」，有效样本其实是 12 局而不是 244 条，正负样本被同局内高度相关地重复计入。
- 仍待做：把标签从「单局胜负」换成「从该局面继续自对弈的胜率」，或按局去重/加权后再拟合；在那之前任何改数值都缺乏依据，保持现值。`tempo` 的负号同理，需要可靠重拟合才能定论。
- 验证：`_checks-ai.ts` 全部通过，`tsc --noEmit` 0 错误。

##### P1-6 响应决策的可观测性与救桃前瞻（已修复，switch 未拆）

- 修复前：`aiRespond`（`local-ai.ts:1343` 起，3500 行、54 个 `case`）里只有闪/杀/AOE 与无懈两处会写 `RespondTrace`，其余约 45 个技能交互分支（选目标 / 交牌 / 选牌 / 排序）只产出 `payload`。`traceCandidates.length > 0` 才落 trace，于是这些决策在自对弈统计与 `_mistakes.ts` 里**完全不可见**——不算失误、不进分母、回归定位不到。
- 修复（可观测性）：`aiRespond` 退出前改为无条件落一条 trace：
  - `chosen` 取 `traceChosenKey ?? respondKeyOf(...)`，与引擎实际执行的 `C2S_Respond` 同源；
  - 无候选时 `meta.noCandidates = true`，用来区分「只有一个可行动作」与「压根没记录」；
  - 有候选的分支不写该标记，避免上新排查时误判「这类决策没法比较」。
- 修复（前瞻缺口）：濒死求桃是唯一一个既无候选比较、也无 rollout 的高价值响应。`isCardResponseType` 只覆盖闪/杀/AOE，`maybeRolloutNegate` 只管无懈。新增 `maybeRolloutPeachSave`：
  - 只在当前询问者确实要付款时介入（`cardId` / `cardIds` / 非 decline 的 `action`）；
  - 对「现在付」与「放弃、轮给下一个 asker」各采样 `RESPOND_SEARCH_SAMPLES` 个世界、`RESPOND_SEARCH_PLIES` 层，取中位数比 `RESPOND_ROLLOUT_MARGIN`；
  - 放弃的推演走的是真实引擎路径（`respondPeachSaveAsk` 的跳过分支会 `remainingAskers.shift()` 并重建 pending），所以「我不救也轮得到队友」这笔账被真正走了一遍；
  - 挂在实验开关 `peach_rollout` 下，**默认关闭**：它改变救人结论，必须先过成对 A/B 才能默认开。
- 断言（9 条）：技能类响应能被处理 / 技能类响应也留下 trace / 无候选的 trace 被显式标注 / 兜底 trace 仍记下真实动作（`skill_jinqu_discard:decline`）/ 带候选的响应不标 noCandidates / 救桃前瞻默认关闭 / 补丁可单独开启 / 另一侧不受影响 / 卸载补丁后回到默认关闭。
- 尾项进展（2026-11-18 补齐）：
  - 独锋（失去体力 / 废除装备栏）与忠勇（给闪 / 给杀 / 不交）两个分支补了候选表：互斥动作各自带分数与说明，`traceChosenKey` 与 `payload.action` 同源；
  - 断言 4 条：互斥动作都进候选表 / 体力充裕时选失去体力 / 体力见底时改废除装备栏 / 候选表与最终动作一致。
- 未解决：
  - switch 未拆分。3500 行的单函数确实难读，但拆分是纯结构重构，与行为无关，风险集中在 54 个分支的 `payload` 闭包变量上；要拆应先补全分支级断言，否则拆完无法证明等价。
  - 剩余 ~43 个技能分支仍只有一个动作。逐条建模（选谁 / 交哪张 / 弃几张）是持续工作量，现在有了兜底 trace 至少不会“静默隐身”。
- 验证：`_checks-ai.ts` 全部通过；`tsc --noEmit` 对本批改动 0 错误（工作区另有并行改动 `checks/modes/Roguelike/_selfplay-roguelike.ts:972` 在 `addLog` 改返回 `void` 后仍按 `string[]` 用日志，报 TS2322/TS2339，非本批引入）。

##### P1-7 `analyzeStrategy` 改读结构化事件（已修复）

- 修复前：三处都在解析中文文案：
  - 出手：`/^【([^】]+)】对(.*)使用了/`，文案少一个「了」就整条不算；
  - 伤害：`text.startsWith('【名字】受到')`，同样绑文案；
  - 归属：`seats.find(e => nameOf(e.g) === userName)`，同名武将永远匹配到第一个，A 的出手会记到 B 头上。
  加上窗口是 `log.slice(-48)`（按**条目**而非事件），后期技能结算明细一多，48 条可能只覆盖半个回合，统计静默变薄。
- 修复：
  - 改读 `entry.meta ?? inferLogMeta(state, entry.text)`，只认 `visual === 'use' | 'damage'`，用 `actorSeat` / `targetSeats` 的**座位号**判阵营与目标，不再比对名字；解析口径收敛到 `log-meta.ts` 一处，以后改文案只动那里。
  - 窗口改为「最近 48 个出手/受伤事件」+ 最多回看 400 条，结算明细不再稀释样本。
  - 同名武将：先统计每个名字出现几次，行动者座位名字有歧义时整条跳过——错配的集火目标会直接改掉本回合打法，比少一条证据更坏。
- 断言（3 条新增，`[战略]` 共 7 条）：文案改字后仍能统计（走结构化事件）/ 结算明细再多也不把出手挤出窗口 / 同名武将的出手不计入任何一方。
- 写入侧补齐（同日）：
  - `addLog` 改为「推断 + structured 覆盖」而不是「structured 全部顶掉推断」，这样传了座位的日志不会丢掉 `flags`（复盘要用）；
  - `handleSlashUse` 的出牌日志、`dealDamage` 的伤害日志传 `{ visual, actorSeat, targetSeats }`，座位在写入时就知道，不必再拿名字反查；
  - 读侧区分 `trusted`：自带 meta 的日志直接信座位，只有退回 `inferLogMeta` 的才做同名歧义检查。
- 断言（`[战略]` 共 8 条，新增 1 条）：带座位线索时同名武将也能正确统计——与「同名不计入任何一方」配对，证明修复生效而不是把样本全丢了。
- 验证：`_checks-ai.ts` 全绿，`tsc --noEmit` 对本批 0 错误。

##### P1-8 数值配置建登记表与 schema 校验（已落地）

- 修复前：可调参数散在 `ai-policy.ts` / `ai-value.ts` / `ai-pimc.ts` / `hand-tendency.ts` / `deck-meta.ts` / `local-ai.ts` 六处以上，各自 `export const`，没有地方能回答「一共多少个可调参数、各自合法区间是多少」。典型出错形态是少写一个 0、正负颠倒、只改了折算系数没改钳制。
- 修复：新增 `client/src/engine/ai-config.ts`：
  - `aiConfigEntries()` 登记 21 个参数：policy 3（门槛/无懈门槛/计划加成）、value 8 个权重 + `leaf_scale`、macro 5（unit/clamp/margin/rep_spread/sequential_floor）、search 3（分支数/两档节点上限）、deck 1；每条带 `min` / `max` / `owner` / `note`。
  - `validateAiConfig()` 检查：重名、非有限数、区间颠倒（`min > max`）、越界，以及 `VALUE_FEATURES` 与 `VALUE_WEIGHTS` 长度一致。
  - 数值本身**不搬家**：公式仍留在使用处，登记表只做单一读取点与校验，避免把常量和公式拆成两处更难读。
- 断言（7 条，`[数值配置]`）：登记表自洽 / 每个价值权重单独登记 / 量纲关系由登记表守住（`clamp × unit = leaf_scale / 2`）/ 越界被报出来 / 非有限数被报出来 / 区间颠倒被报出来 / 重名被报出来。
- 尾项进展：`hand-tendency.ts` 的 `TENDENCY_RULES` 与 `TENDENCY_CLAMP` 改为导出，登记表跟随规则表自动登记（新增规则无需改 `ai-config`），并补 2 条断言：
  - 留牌倾向的每条规则权重都被登记（数量等于规则表里所有 weight 项 + 2 个 clamp）；
  - 留牌倾向下限为正（乘子型权重若为负会把「更可能留」反转成「更可能不留」）。
- 剩余：`local-ai.ts` 里单点评分支字面量（各技能分支的 `score: 90/66/60`）逐条登记价值不高，应在「分支建模」时随候选表一起抽出来（P1-6 已完成两个分支的示范）。
- 验证：`_checks-ai.ts` 全绿，`tsc --noEmit` 对本批 0 错误（首次漏导 `VALUE_WEIGHTS`，已补）。

#### 4. P2

1. ~~没有联合行动规划（暖二连/冷四连的队友配合），只有 `teamView` 的粗加成~~（已补本回合接力账本，见 4.1；整回合规划器仍未做）
2. ~~审计补丁层（`beginDecision`/`thresholdFor`/`forcedPlayRule`）可在运行时改写决策，行为由“代码默认 + 补丁”两层决定~~（改写已可追溯，见 4.1；补丁仍在运行时生效）
3. ~~选将几张表（`GENERAL_ROLES`、`POSITION_ROLE_BY_ID`）独立维护，新增武将需多处手改~~（已建一致性审计与缺口守卫，见 4.1；缺口数据仍需人工补）

#### 4.1 P2 进度

##### P2-1 联合行动的接力账本（部分落地）

- 修复前：`analyzeStrategy` 的 `ourHits` 是全窗口累计，不区分回合；`StrategyView` 也不暴露「本回合队友打了谁」。暖二连/冷四连里第二个出手者看不到第一个人的投入，只能靠 `teamView` 的剩余行动数粗估。
- 修复：
  - `LogMeta` 加 `round`，由 `addLog` 统一写入——这是「同一回合内谁打过谁」的唯一可靠来源；
  - `analyzeStrategy` 的集火接力只统计**本回合**出手：上回合打过的人不再被算成本回合进度，否则第二个出手者会一直叠同一个目标而不去补刀；
  - `StrategyView` 新增 `teamCommitment`（本回合我方对每个敌方座位的出手次数），供出牌层直接读；
  - 旧日志没有 `round` 时退回旧口径，不把接力一刀切掉。
- 断言（2 条）：接力账本只统计本回合 / 没有回合号的旧日志仍计入。
- 未解决：这是「账本」而不是「规划器」。真正的联合规划（暖二连两人分工：一人压血、一人收割）需要跨角色的动作序列搜索，属于新模块；本次只把「第二个人不知道自己人做过什么」这个信息缺口补上了。
- 验证：`_checks-ai.ts` 全绿（`[战略]` 共 10 条），`tsc --noEmit` 对本批 0 错误。

##### P2-2 补丁改写可追溯（已修复）

- 修复前：补丁层只有 `counters`（命中几次），没有记录「把谁从多少改成多少」。行为出问题时无法快速判断是代码默认变了还是补丁改写导致的，A/B 结论也难归因。
- 修复：
  - `ai-variant.ts` 新增 `PatchChange` 与 `takePatchChanges()`；
  - `applyPatchToOptions` / `applyChoicePatches` 在**真正改动候选**时记录 `hook` / `ruleId` / `target` / `kind` / `before` / `after`（否决记 `after = null`）；
  - 推演期间（`muted`）不记，避免假设性改写混进对局记录。
- 断言（7 条，`[补丁可追溯]`）：无补丁时不产生改写记录 / 优先级改写可追溯到具体规则 / 改写记录含改前改后 / 候选分真的被改 / 否决记录标记为删除 / 被否决的候选确实消失 / 卸载补丁后回到零改写。
- 踩到的坑（已记账）：首轮断言全红，原因是测试里的规则没写 `hook: 'respond'`，缺省被归入 play 阶段，`applyChoicePatches` 直接跳过。说明补丁规则的 `hook` 缺省值容易踩——写响应阶段规则时必须显式声明。
- 验证：`_checks-ai.ts` 全绿，`tsc --noEmit` 对本批 0 错误。

##### P2-3 选将表一致性审计（已修复；梯度表已于 2026-11-22 删除）

- 修复前：几张表各自维护且没有任何一致性检查；`rolesOf` 缺省返回 `['core']`，**未登记定位的武将会被静默当成核心**，直接影响抓将评分与「对手核心是谁」的判断。
- 修复：
  - 新增 `general-tables.ts` 的 `auditGeneralTables()`：以 `GENERALS` 为基准算各表的 `missing` / `extra`；
  - 修正 3 个错键：`caoxiu`、`taishici` 是已被界版取代的旧 id（删除），`lusu` 改为 `lusu_jie`（原本梯度对界鲁肃完全没生效）。
- 实测（修复后）：武将池 291；定位表缺 132、布阵表缺 1（`xiahoudun`）；错键均为 0。
- 断言（4 条，`[选将表一致性]`）：定位表 / 布阵表无错键，两张表缺口不扩大。缺口是待补技术债，新增武将忘了登记会把对应断言直接打红。
- 未解决：132 个缺定位的武将仍会在 `rolesOf` 里被当成 core。本次做到的是「错键清零 + 缺口不恶化」，补齐定位数据是数据工作，需要逐将判断职责。
- 验证：`_checks-ai.ts` 全绿，`tsc --noEmit` 对本批 0 错误。
- **2026-11-22 变更：抓将梯度表整体删除。** `client/src/engine/general-tier.ts`（`GENERAL_TIER_SCORE`，社区经验抓将分）连同它对 `scoreGeneral` 的加成、`auditGeneralTables()` 的 `tier` 分支与「梯度表缺口不扩大」断言一并移除，`local-ai.ts` / `ai-keep-context.ts` 两处无用导入同时清掉。`scoreGeneral` 现为 `体力×10 + 技能权重与类型`；`_checks-ai.ts` 的一致性块由三表缩为两表（`定位表 / 布阵表`）。因评分尺度变化，`[选将]` 段 4 条抓将断言换了等价数据（抢搭档改 `黄月英/文聘`、唯一核心池改 `邓艾/法正/荀彧/卧龙`、对手建模池改 `黄月英/文聘`），断言口径不变。此前各批记录中出现的 `GENERAL_TIER_SCORE` 文字属历史记录，不再对应现存代码。
- 验证：`npx tsc -b . --force` 0 错误；`_checks-ai.ts` 全绿；`check:regression` 通过。`npm run check` 仅剩 `_checks-skills-1.ts` 的「有闪且非留闪却硬吃致死伤害」一项失败，来自工作区里并行改动 `_mistakes.ts`（新增 `currentDamage >= 2` 门槛，而该用例仍传 `currentDamage: 1`），与本变更无关。

#### 5. 下一步

P0 已全部落地。下一步按 P1 顺序推进：`useSkill` 预检 → 弃牌模型 → `guessHand` 校准；每项单独提交，并按 AGENTS.md 用 `check:swing` 做方向初筛、`check:regression` 防漂移。

---

### 第十九批（2026-11-18）：技能规则口径补正（高视 / 渐专 / 龙临 / 节钺）

> 对照太阳神三国杀（`lang/zh_CN/Package/*`）与无名杀（`apps/core/character/**`）的同名实现逐条比对后确认的四处偏差。
> 状态：**四条均已修复并验证**。

#### 1. 高视（族杨修）：可用牌被白名单砍掉，目标也无法选择（P2）

- 修复前：`game-actions/index.ts` 的 `canGaoshiUse` 只放行「装备 / 桃 / 无中生有」三类，亮出的【杀】【决斗】【过河拆桥】等一律被当成“用不了”跳过；即使放行，`useGaoshiCard` 走的是 `tryFreeUse`，没有目标选择入口，带目标的牌必然打不出去。
- 参考：无名杀 `huicui/skill.js` 的高视对亮出的牌逐张给出 `chooseToUse`，目标由玩家点选。
- 修复：
  - `legal-actions.ts` 抽出 `cardUseInfoOutsideAction(state, active, card)`（与出牌阶段同一套次数 / 目标 / `useBlockReason` 规则），`cardUseInfo` 改为「阶段校验 + 该函数」，`state.activeGeneralIndex` 换成 `generals.indexOf(active)`；
  - 高视改用该函数判定可用性，`useGaoshiCard` 返回 `'deferred' | 'used' | 'failed'`：需要目标的牌先压入 `SKILL_CHOOSE_TARGET|yangxiu_zu_gaoshi_target`，选定后再经 `dispatchCardUse` 使用（群体锦囊与装备 / 桃 / 酒仍按原路径直接结算）；
  - 新增 `SKILL_CHOOSE_TARGET|yangxiu_zu_gaoshi_target` 响应与 AI 分支（优先残血敌人）。

#### 2. 渐专（谋曹爽）选项 3：重铸仍只认手牌（P2）

- 修复前：`recastLowestCards` 只遍历 `owner.hand`，装备区的牌无法参与重铸。
- 参考：无名杀 `huicui/skill.js` 的 `dcjianzhuan` 用 `chooseCard(..., "he", ...)` 选牌重铸。
- 修复：`recastLowestCards` 合并手牌与装备区，仍按 `cardKeepValue` 取最低的 X 张。

#### 3. 龙临（闪赵云）：“只能指定自己”的时机与主体都不对（P2）

- 修复前：`confirmCaseShanzhaoyunLonglinDuel` 在【决斗】尚未结算时就给杀的使用者置 `onlySelfTargetPhase = true`，一旦决斗没造成伤害也会锁死其目标。
- 参考：无名杀 `jsrg/skill.js`、`onlyOL/skill.js` 由“造成伤害后”的子技能施加限制。
- 修复：`useVirtualDuel` 增加 `longlin` 参数，把这次虚拟【决斗】的牌 id 记在杀的使用者身上（`longlinDuelCardId`）；`damage.ts` 在该牌真正造成伤害时清标记并给**受伤者**置 `onlySelfTargetPhase`。

#### 4. 节钺（谋于禁）：谁获得护甲由引擎代选，交牌只认手牌（P2）

- 修复前：`options.ts` 用 `jyPool.find(g => g.faction === general.faction && g.hp < g.maxHp) ?? ...` 自动挑目标；交牌候选只列 `jyTarget.hand`，装备区的牌交不出去。
- 参考：无名杀 `sb/skill.js` 的节钺由发动者选目标，目标用 `chooseCard(..., "he")` 自己决定交哪张。
- 修复：确认发动后先压入 `SKILL_CHOOSE_TARGET|yujin_mou_jieyue` 选目标（`index.ts` 结算），交牌候选改为手牌 + 装备区，`yujin_mou_jieyue_give` 用 `detachCardFromHandOrEquip` 结算；AI 分支给最需要的己方（已受伤优先）。

#### 5. 断言与验证

- `_checks-core.ts`：节钺 4 条（由发动者选目标 / 目标获得护甲 / 目标决定交不交牌 / **可以交出装备区的牌**）；龙临 3 条（可发动 / **决斗未造成伤害前不限制使用者目标** / **因决斗受到伤害后受伤者本阶段只能指定自己**）。
- `_checks-skills-2.ts`：渐专补「**选项 3 可以重铸装备区的牌**」。
- `_checks-skills-3.ts`：高视补「亮出的【杀】进入使用询问」「使用【杀】时先询问目标」「目标只给出攻击范围内的角色」「【杀】被真正使用出去」四条。
- 验证：`npx tsc -b` 0 错误；`npm run check` 全绿（含询问覆盖检查、依赖方向检查、技能 id 契约检查）；`selfplay:bug` brawl 50 局（seed 40000 起）+ classic2013 40 局（40100 起）共 90 局，卡死/异常/超时/崩溃/协议错误均为 0，**拒绝动作为 0**。

### 第二十批（2026-11-18）：觉醒技时机 / 跳过摸牌阶段的联动 / 延时锦囊移交

复核方式：以 `generals.ts` 文案为裁决口径，对照无名杀 `apps/core/character/**/skill.js` 与太阳神 `lang/zh_CN/Package/*.lua` 文案，再回到引擎核对实现。本轮批量自对弈（`--profile=bug`）无拒绝动作，问题均在“规则口径”一侧。

#### 1. 勤学（界吕蒙）：只在结束阶段觉醒，且没有「回复1点体力」分支（P1）

- 修复前：`turn-manager.ts` 的觉醒判定只写在结束阶段（`finishTurn` 内），且确认处理器恒 `drawCards(state, 2)`；文案是「准备阶段或结束阶段……减1点体力上限并选择一项：1.摸两张牌；2.回复1点体力」。
- 参考：无名杀 `refresh/skill.js:15988-16008`（`trigger: { player: ['phaseZhunbeiBegin','phaseJieshuBegin'] }`、`chooseDrawRecover(2, true)`）；太阳神 `OLStrengthenPackage.lua:64-66`（「准备阶段或结束阶段……回复1点体力或摸两张牌，然后获得“攻心”」）。
- 修复：抽出 `maybeQinxue(state, general)`，在准备阶段与结束阶段各判一次；确认改为**带选项**的 `SKILL_ACTIVATE_CONFIRM`（`draw` / `recover`，不再 `autoExecute`），结算移到 `options.ts` 的 `lvmeng_jie_qinxue` 条目，选完再授予【攻心】。

#### 2. 截輜（界徐晃）：只有兵粮寸断会触发（P2）

- 修复前：摸牌写死在 `resolveJudge` 的兵粮寸断生效分支里，巧变 / 奋励 / 整论 / 宽释（以及任何以 `skipDraw` 进入 `finishJudgePhaseAndContinue` 的路径）都不触发；文案是「锁定技，当一名其他角色跳过摸牌阶段后，你摸一张牌」，与“为什么跳过”无关。
- 参考：无名杀 `refresh/skill.js:5423-5446`（`trigger: { global: ['phaseDrawSkipped','phaseDrawCancelled'] }`）；太阳神 `TenyearStrengthenPackage.lua:314`（十周年口径与本项目文案一致）。
- 修复：新增导出函数 `notifyDrawPhaseSkipped()`，在 `finishJudgePhaseAndContinue` 收到 `skipDraw = true` 时统一触发（覆盖兵粮寸断、巧变、奋励、神速等），宽释与整论这两条直接 `beginActionPhase` 的路径各自显式调用；`resolveJudge` 里的内联循环删除。

#### 3. 闪电移交：按下标 +1，且不校验接收方的判定区（P2）

- 修复前：`nextAliveAfter()` 取 `state.generals[(idx + step) % n]` 第一个存活者，判定区已废除（雄乱）或已有【闪电】的角色照样会被置入。
- 参考：太阳神 `StandardPackage.lua:113`「否则将此牌移至其下家判定区」；无名杀 `library/element/player.js:9774-9789`（沿 `getNext()` 找第一个 `lib.filter.judge` 通过者，判定区废除者与已有同名判定牌者跳过，无人可接收时不再置入）。
- 修复：改用 `nextJudgeReceiver(state, fromIdx, cardName)`：跳过判定区已废除、已有同名延时锦囊的角色；无人可接收时走原有的“置入弃牌堆”分支。未使用的 `nextAliveAfter` 一并删除。

#### 4. AI 的觉醒就绪阈值与引擎不一致：武继 / 凿险 / 自立（P3）

- 引擎侧阈值分别是 `damageDealtThisTurn >= 3`（武继，`turn-manager.ts`）、`田 >= 3`（凿险）、`权 >= 3`（自立）；`ai-taunt.ts` 的 `awakenReady` 三处都写 `>= 2`，AI 会提前把觉醒技当“就要成了”抬高仇恨。
- 参考：太阳神 `SPPackage.lua:470`（武继「至少3点伤害」）、`MountainPackage.lua:28`（凿险「至少三张“田”」）；无名杀 `sp/skill.js:44743-44767`（`player.getStat('damage') >= 3`）。
- 修复：三处阈值改为 `>= 3`，与引擎同一口径。

#### 5. 缔盟 / 界缔盟：AI 选出的两名目标差值超过自己的手牌（P2）

- 修复前：`local-ai.ts` 的候选写死「队友手牌 ≤1、敌人手牌 ≥3」，两者之差（= 需要弃置的牌数）常常大于鲁肃自己的手牌数，引擎以「需要弃置 X 张牌」拒绝。
- 复现：brawl seed 60068，`use_skill` 被拒 2 次（`rejected=2`）。
- 修复：新增 `pickDimengPair(allies, enemies, self, handCount)`——在「队友少、敌人多」的方向上枚举组合，只保留 `0 < 差值 ≤ 自己手牌数` 的组合并取差值最大者，没有可用组合就不报价；标版与界版共用。
- 结果：seed 60068 重跑 `rejected=0`；brawl 100 局（60000 起）重跑 `rejected=0`。

#### 6. 断言与验证

- `_checks-core.ts` 新增：勤学「准备阶段也能觉醒」「准备阶段觉醒后进入结算询问」「觉醒时给出摸牌/回复两个选项」「选择回复时体力+1且不摸牌」「选择回复同样获得攻心」，并把原有用例改为按 `draw` 结算；截輜 3 条（宽释跳过摸牌阶段时摸一张 / 兵粮寸断跳过摸牌阶段时摸一张 / 自己跳过摸牌阶段不触发）；闪电 3 条（跳过判定区已废除者 / 跳过已有闪电者 / 移交给下一个可以接收的角色）。
- `npx tsc -b` 0 错误；`npm run check` 全绿。
- 批量自对弈（`--profile=bug`，搜索关闭）：brawl 100 局（seed 60000 起）+ classic2013 100 局（60100 起）共 200 局，卡死/异常/超时/崩溃/协议错误均为 0，**拒绝动作为 0**；修复缔盟后同段重跑仍 0 拒绝，另加 brawl 100 局（70000 起）+ balance_ext 60 局（70100 起）共 160 局，同样全部为 0。

### 第二十一批（2026-11-18）：限定技的消耗时机 / 良助与返乡的记录口径

#### 1. 良助（SP孙尚香）：选项一也被记成“令其摸牌”，返乡条件失真（P1）

- 生效实现是 `game-actions/options.ts` 的选项处理器（技能注册表先于 `handleSkillActivateConfirm` 的 switch 命中），它**完全不记录**`liangzhuHelped`；另外 `index.ts` 的 `confirmCaseSpSunshangxiangLiangzhu` 则在选择前无条件记录一次。
- 后果：走生效路径时【返乡】永远无法满足「场上有已受伤且你发动过“良助”令其摸牌的角色」；若走到兜底路径，则选选项一（自己摸一张）也会被记上，反而是误触发。
- 参考：太阳神 `SPPackage.lua:207` 与项目文案一致——只有选项二的「令其摸两张牌」才是“令其摸牌”。
- 修复：`options.ts` 的 `'sp_sunshangxiang_liangzhu'` 只在 `action === 'target'` 分支记录 `healer.generalId`；`index.ts` 的兜底分支同样把记录移进选项二分支。

#### 2. 焚城（李儒）：先消耗限定技再校验目标（P2）

- 修复前：`markLimited('liru_fencheng')` 写在 `fcOrder.length === 0` 的检查之前，只剩自己存活时返回错误却已经把限定技用掉。
- 修复：把 `markLimited` 移到目标序列构建与校验之后。

#### 3. 解烦（韩当）：没有任何角色攻击范围含目标时白耗限定技（P2）

- 修复前：`markLimited('handang_jiefan')` 在 `jfSeq` 构建之前，`jfSeq` 为空时直接 `return`，限定技已消耗但没有任何结算。
- 修复：`jfSeq` 为空时返回「没有攻击范围内含该角色的其他角色」，`markLimited` 移到校验之后；AI 侧 `pickJiefanTarget` 本来就要求 `enemies >= 2`，不会因此被拒。

#### 4. 收尾 `dodge-response` 抽取（并发会话遗留的半成品，P0 构建）

- `game-actions/dodge-response.ts`（新增文件）里的 `handleDodgeResponse` / `handleDodgeSucceeded` / `dodgeDeclineWeight` / `hasBaguaArmor` / `isCardUsableAsDodge` / `jianECannotNegate` / `markJianENegate` 没加 `export`，而 `index.ts` 已经删掉本地副本并改成从这里导入；同时该文件用到了 `calcKillDamage` 但 `DodgeResponseDeps` 里没有，`discardRandomHandCardOf` 的依赖签名被写成 `(state, owner, count)` 与实现 `(state, picker, victim)` 不符。`npx tsc -b` 因此报 11 个错误。
- 修复：补齐 7 个 `export`；`DodgeResponseDeps` 增加 `calcKillDamage` 并在 `initDodgeResponse` 注入，三处调用改为 `deps.calcKillDamage(...)`；依赖签名改成与实现一致。

#### 5. 追忆（界步练师）：目标不可选 + 缺「死亡时再次发动」（P1，已修复）

- 修复前：`confirmCaseBulianshiZhuiyi` 直接取「已损失体力最多」的其他角色结算，人类玩家没有选择权；文案后半句「然后你死亡时，可以对其再次发动本技能」完全缺失，`handleDeath` 里没有对应分支，也没有记录上一次的目标（`GeneralInstance.zhuiyiUsed` 声明了却从未被读过）。
- 参考：`generals.ts:1976` 文案「限定技，结束阶段，你可令一名其他角色摸三张牌并回复1点体力。然后你死亡时，可以对其再次发动本技能。」——① 目标是「你令」的选择项；② 死亡时的对象就是结束阶段选定的那个「其」。
- 修复：
  - 结束阶段的询问改为 `targetSelectOnActivate: true, maxTargets: 1`；`game-state.ts` 的 `activationInputsFor` 补 `bulianshi_zhuiyi` 分支（候选＝除自己外的存活角色），界面据此先点角色再点「发动」。
  - `confirmCaseBulianshiZhuiyi` 读 `data.targetIndices` / `data.targetIndex`，校验「存在 / 存活 / 非自己」后结算；只有未传目标（旧界面）才退化为「损失体力最多」的自动选择。实际结算抽成 `settleZhuiyi()` 供两处复用，并把座位写进 `zhuiyiTargetSeat`（`shared` 里从未被读过的 `zhuiyiUsed?: boolean` 换成座位号）。
  - `damage.ts` 的 `handleDeath` 增补分支：`zhuiyiTargetSeat` 存在且该角色仍存活时，用 `askSkill(dead, 'bulianshi_zhuiyi_die', …)` 询问；`index.ts` 新增 `confirmCaseBulianshiZhuiyiDie` 复用 `settleZhuiyi()`。未发动过追忆就阵亡时不询问，因为没有「其」可选。
  - AI 侧：`bulianshi_zhuiyi` 从 `aiAutoConfirm` 移出，改在 `SKILL_ACTIVATE_CONFIRM` 分支按「已损失体力×10 − 手牌数」挑己方（无己方时挑损失最多的人）报价，不再留空目标；`bulianshi_zhuiyi_die` 加入 `aiAutoConfirm`（纯收益）。

#### 6. 断言与验证

- `_checks-skills-1.ts` 新增：华佗回血时询问良助、选项一不记录“良助令其摸牌”、未令他人摸牌时 SP孙尚香不发动返乡、选项二记录该角色且其受伤后返乡觉醒（并失去良助、获得枭姬）、无人攻击范围内含目标时解烦报错且不消耗限定技。
- `_checks-skills-1.ts` 追忆 11 条：询问声明可提前选目标且候选不含自己／令指定角色摸三张并回复1点体力／不再自动改成「损失体力最多」的角色／记录死亡时可再次发动的对象／标记限定技已用／不能指定自己／被拒时不消耗限定技／阵亡时询问再次发动／再次发动时目标摸三张并回复1点体力／未发动过时阵亡不询问／AI 会指定目标并发动。
- 验证：`node scripts/run-engine-checks.mjs checks/engine/_checks-skills-1.ts` 全部通过；`npx tsc -b` 0 错误；`npm run check` 全绿；`npm run selfplay:bug` brawl 60 局 + classic2013 40 局，0 拒绝、0 卡死/异常/超时/崩溃/协议错误。

---

### 第二十二批（2026-11-18）：「由你指定」的玩家选择权 / 苦渡不再自动发动

> 排查方法：`confirmCase*` 里「有 `.sort()` 选人、却没有任何询问」的一类逐条对照 `generals.ts` 文案与参考实现；
> 另按技能类型扫了「限定技未记录消耗」「锁定技仍发可选询问」两组（后一组多为合法的二选一，未立案）。

#### 1. 诱敌（周鲂）：目标从「由你令一名其他角色」变成引擎自选（P2，已修复）

- 文本（`generals.ts:2106`）：「结束阶段，你可以令一名其他角色弃置你的一张手牌，若此牌不为【杀】，你获得其一张牌；若为黑色牌，你摸一张牌。」
- 参考：无名杀 `apps/core/character/yijiang/skill.js` 的 `youdi` 用 `player.chooseTarget({ filterTarget: lib.filter.notMe })` 由周鲂选目标；随后是 `target.discardPlayerCard({ target: player, position: 'he', forced: true })`，即由**该角色**弃置周鲂的牌。
- 修复前：`confirmCaseZhoufangYoudi` 直接取「手牌最多的其他角色」；弃牌走的是 `lowValueCard` + 手动 `hand.splice` + `discard.push`，等于周鲂自己挑最差的牌，且绕过了醇醪 / 明哲 / 屯田 / 奋激 / 缑德这些弃牌钩子。
- 修复：
  - 结束阶段询问加 `targetSelectOnActivate: true, maxTargets: 1`，并在 `game-state.ts` 的 `activationInputsFor` 增补 `zhoufang_youdi`（候选＝除自己外的存活角色，与无名杀的 `notMe` 一致）。
  - `confirmCaseZhoufangYoudi` 读 `data.targetIndices` / `data.targetIndex` 校验后结算；未传目标（旧界面）才退化为「手牌最多者」。
  - 弃牌改走 `discardRandomHandCardOf(state, 该角色, 周鲂)`：手牌对它是暗牌取随机一张，并补齐弃牌钩子。
  - AI：`zhoufang_youdi` 从 `aiAutoConfirm` 移出，改在 `SKILL_ACTIVATE_CONFIRM` 分支优先挑手牌最多的敌方。

#### 2. 断肠（界蔡文姬）：「你指定一名角色」成了「自动挑敌方最强者」（P2，已修复）

- 文本（`generals.ts` 界蔡文姬断肠）：「锁定技，当你死亡时，你指定一名角色，其选择失去一个武将技能。」
- 修复前：`handleDeath` 里按 `traitsOf` 算能力分，自动选敌方能力最强者，蔡文姬本人没有任何指定权；且没有任何询问，玩家看不到「指定了谁」。
- 修复：
  - `damage.ts` 抽出 `duanchangSkillOptions(victim)`（可失去的技能项：排除锁定 / 限定 / 觉醒技与已失去的），并在 `handleDeath` 用它筛候选，改成 `askChooseTarget(dead, 'caiwenji_jie_duanchang_target', …)`。
  - `responses/card-advantage.ts` 新增 `SKILL_CHOOSE_TARGET|caiwenji_jie_duanchang_target`：校验后按被指定者的技能项生成原来的 `SKILL_ACTIVATE_CONFIRM`（选项由**被指定者**选）。
  - AI：`caiwenji_jie_duanchang_target` 在 `SKILL_CHOOSE_TARGET` 分支挑手牌最多的敌方。

#### 3. 苦渡（族杨众）：限定技全自动发动，目标可能是敌人（P1，已修复）

- 文本（`generals.ts:1797`）：「限定技，结束阶段，你可以重铸两张牌，令一名角色于其回合结束时摸一张牌直到其以此法获得了X张牌（X为你重铸的牌的点数之差且至多为5），然后其于最后一个以此法获得牌的回合结束后执行一个额外的回合。」
- 修复前：`finishTurn` 直接调 `triggerKudu(state, general)`：只要手牌 ≥ 2 就**自动**消耗限定技（`kuduUsed = true`），自动挑最不值钱的两张重铸，自动把「后续摸 X 张 + 一个额外回合」送给**手牌最多的人**——完全可能是敌人，且玩家没有任何拒绝的机会。
- 修复：
  - `triggerKudu` 增加可选参数 `picks` / `target`（不传时保留原来的自动选择，供 AI 旧报价兜底）。
  - `finishTurn` 改为压入 `SKILL_ACTIVATE_CONFIRM`（`endPhaseSkill`，带 `targetSelectOnActivate` + `cardSelectOnActivate`，2 张、候选为自己手牌），由 `confirmCaseYangzhongKudu` 校验后结算；放弃则不消耗。
  - `game-state.ts` 的 `activationInputsFor` 增补 `yangzhong_zu_kudu`（目标＝其他存活角色，牌＝自己手牌）；界面一次提交「选牌 + 选人」。
  - AI：新增分支挑「最废的两张 + 手牌最多的己方」，没有己方时退到任意其他角色。

#### 4. `shared/src` 拆分成 `types/*` 后的漏 import（构建修复，非技能缺陷）

- 工作区里 `shared/src/index.ts` 已改为 `export * from './types/*'`，其中 `types/general.ts` 自带 `./cards` 的 import，但 `types/state.ts` 与 `types/protocol.ts` 没有任何 import：`npx tsc -b --force` 报 666 个错误（`Cannot find name 'Faction'` 等 95 处集中在 types，其余是 `{}`/`unknown` 的连锁），`run-engine-checks` 也会在 `Faction.WARM` 处抛 `ReferenceError`。
- 修复：按符号归属补两块 import（`state.ts` 引 `./cards` / `./general` / `./protocol`，`protocol.ts` 引 `./cards` + `type` 引 `./state`，后者用 `import type` 断开运行时环）。`npx tsc -b --force` 归零。

#### 5. 待修（已定位，未动手）

> 第二十三批已把下面三条全部修掉（诫训 / 荐降 / 绝途），保留本节作为修复前记录的原文。

- **诫训（薛综）**：`turn-manager.ts` 里 `xuezong_jiexun` 的「令一名其他角色摸场上♦牌数张，再弃此前发动次数张」由引擎按「首次给队友、之后给敌人、取牌最多者」自动选人，文案是「一名其他角色」，应改成由薛综指定（同诱敌的改法：`targetSelectOnActivate` + 确认分支读 `data.targetIndices`）。
- **荐降（蒯良蒯越）**：「令全场手牌数最少的一名角色摸一张牌」在并列最少时由引擎取数组第一个，应由持有者选择并列者之一（候选＝手牌数最少者）。
- **绝途（族杨众）**：「令一名角色弃牌」同样由引擎取手牌最多者，文案未限定「最多」，应改为选择。
- 说明：同类扫描里的`弼政`（孙邵）、`星卜`（谯周）、`镇骨`（郝昭）、`兴学`（孙休）、`秉壹`（顾雍）、`眩惑`（法正）、`决讨`（曹髦）都已有 `SKILL_CHOOSE_TARGET` 或 `askChooseTarget`，不是缺陷。

#### 6. 断言与验证

- `_checks-skills-1.ts` 新增 15 条：
  - 诱敌 5 条：询问声明可提前选目标且候选不含自己／由指定角色弃置你的一张手牌／非杀的黑色牌则获得其一张牌并摸一张／弃置的是【杀】则不获得也不摸牌／不能指定自己。
  - 断肠 4 条：阵亡时由蔡文姬指定角色（不再是自动选最强者）／候选有技能可失去且不含自己／被指定者选择失去一个技能／所选技能进入 `lostSkills`。
  - 苦渡 6 条：结束阶段先询问不自动消耗限定技／询问声明可选牌与目标／按选定牌重铸且其余手牌不动／目标为指定角色／摸牌次数为点数之差且至多5／标记限定技已用。
- 原有的 `_checks-skills-3.ts` 苦渡用例（直接调 `triggerKudu`）仍通过：新参数缺省时保持原来的自动选择。
- 验证：`npx tsc -b --force` 0 错误；`node scripts/run-engine-checks.mjs checks/engine/_checks-skills-1.ts` 全部通过；`npm run check`、`check:regression`、`check:selfplay:fast`、`selfplay:bug`（brawl 60 + balance_ext 40）全绿。


---

### 第二十三批（2026-11-18）：诫训 / 荐降 / 绝途——「由你指定」「由你选择」落到实现

> 排查方法：收口第二十二批 `### 5. 待修` 的三条，全部按参考实现（无名杀 `apps/core/character/clan/skill.js`、`yijiang/skill.js`）
> 与 `generals.ts` 文案重写为「先问、再结算」；顺带修掉绝途的一条规则错误（目标没手牌不该改判伤害）。

#### 1. 诫训（薛综）：目标由引擎按「先队友后敌人」自动挑（P2，已修复）

- 文本（`generals.ts:2179` 段）：薛综「结束阶段，你可以令一名其他角色摸场上♦牌数张，然后其弃置此前发动次数张牌」。
- 参考：无名杀 `apps/core/character/refresh/skill.js` 的 `jiexun` 里由持有者 `chooseTarget` 指定受牌者，弃牌数取 `getHistory('useSkill')` 的发动次数。
- 修复前：`turn-manager.ts` 直接压入 `endPhaseSkill` 询问，`confirmCaseXuezongJiexun` 在没收到目标时按「首次己方、之后敌方、取区域牌最多者」自动选人，玩家与 AI 都没有指定权。
- 修复：
  - 询问补 `targetSelectOnActivate: true, maxTargets: 1`；`game-state.ts` 的 `activationInputsFor` 增补 `xuezong_jiexun`（候选＝除自己外的存活角色）。
  - `confirmCaseXuezongJiexun` 读 `data.targetIndices` / `data.targetIndex`，校验「存在 / 非自己 / 存活」，被拒时不结算；未传目标（旧界面）才退化为原来的自动选择。
  - AI：`SKILL_ACTIVATE_CONFIRM` 新增 `xuezong_jiexun` 分支——首次发动给己方，此后（目标要弃牌）改给手牌最多的敌方。

#### 2. 荐降（蒯良蒯越）：并列手牌最少时引擎取数组第一个（P2，已修复）

- 文本：「当你是其他角色使用牌的目标后，你可以令全场手牌数最少的一名角色摸一张牌」。
- 参考：无名杀 `apps/core/character/yijiang/skill.js` 的 `jiandjiang` 只给出候选集，仍由持有者 `chooseTarget` 决定并列者。
- 修复前：`confirmCaseKuailiangJiandjiang` 用 `sort(hand.length)[0]` 取并列中的第一个，持有者没有选择权。
- 修复：抽出 `resolveJiandjiangTarget()` 校验「存活 + 手牌数确实是最少」；`confirmCaseKuailiangJiandjiang` 在并列时压入 `SKILL_CHOOSE_TARGET|kuailiang_jiandjiang_target`（候选＝并列最少者），唯一候选才直接给牌。
- AI：`SKILL_CHOOSE_TARGET` 新增 `kuailiang_jiandjiang_target` 分支，优先选己方。

#### 3. 绝途（族杨众）：保留花色与弃牌者都被引擎包办，且无手牌目标改判伤害（P1，已修复）

- 文本（`generals.ts:1793`）：「锁定技，弃牌阶段开始时，你选择手牌中每种花色的牌各一张，将其余的手牌置入弃牌堆，然后令一名角色弃置一张手牌。若你手牌中没有此花色的牌，则你对其造成1点伤害。」
- 参考：无名杀 `apps/core/character/clan/skill.js:2923` `clanjuetu`——① `phaseDiscardBegin` 接管弃牌阶段，先 `chooseCard` 让持有者**选**每种花色的保留牌（`complexCard`，同花色不可多选），其余 `loseToDiscardpile`；② 若存在有手牌的角色，`chooseTarget` 由持有者指定；③ 被指定者自己 `chooseToDiscard('h', 1)`；④ 取该牌花色，若族杨众手上没有此花色则 `target.damage()`。
- 修复前：
  - 保留牌直接按「花色内保留价值最低的一张」自动挑，玩家没得选（与「你选择」相反）。
  - 弃牌者取「手牌最多的其他角色」，玩家没得选。
  - 被指定者弃哪张也由引擎挑。
  - **若目标没有手牌，直接对其造成1点伤害**——参考实现在「全场都没有可弃手牌」时什么都不做，伤害只由花色判定产生，属于规则错误。
- 修复：
  - `triggerJueTu` 改为返回 `boolean`（已压询问＝调用方必须 return）。同花色有重复时压 `SKILL_ACTIVATE_CONFIRM|yangzhong_zu_juetu_keep`（`cardSelectOnActivate`，张数＝花色数，候选＝全部手牌）；每种花色本来只有一张时不问，直接进入选人。
  - `confirmCaseYangzhongJueTuKeep` 校验所选牌（同一花色只取一张、没选到的花色补一张兜底），其余置入弃牌堆，然后 `askJueTuTarget`。
  - `askJueTuTarget` 压 `SKILL_CHOOSE_TARGET|yangzhong_zu_juetu_target`（候选＝有手牌的存活角色，与参考的 `countDiscardableCards('h')` 过滤一致）。
  - `respondJueTuTarget` 把选中的角色压成 `SKILL_PICK_CARD|yangzhong_zu_juetu_discard`（由**被指定者**自己选牌）；`pickJueTuDiscard` 结算弃牌、比对族杨众当前手牌花色、只在缺花色时 `dealDamage`，然后 `resumeJueTuDiscardPhase` 回到弃牌阶段。
  - 删掉「目标没手牌 → 造成1点伤害」的错误分支；全场无人有手牌时只记日志。
  - `turn-manager.ts` 的调用点改为 `if (triggerJueTu(state, general)) return`，绝途结算完由 `resumeJueTuDiscardPhase`（伤害造成濒死时先挂 `autoExecute` 的 `yangzhong_zu_juetu_resume`）重新进 `enterDiscardPhaseOrSkip`，靠 `jueTuTurn` 守卫避免重复询问。
  - AI：`SKILL_ACTIVATE_CONFIRM` 新增 `yangzhong_zu_juetu_keep` 分支——每种花色保留价值最高的一张；目标与被弃牌沿用通用的「优先敌方」逻辑。

#### 4. 断言与验证

- `_checks-skills-1.ts` 新增 10 条：
  - 诫训 3 条：询问声明可提前选目标且候选不含自己／按指定目标摸♦数张后弃此前次数张／发动次数递增。
  - 荐降 2 条：并列最少时由持有者选择（不再是数组第一个）／摸牌的是被选中的那名角色。
  - 绝途 5 条：同花色多出来的牌交给族杨众自己选／只保留选定牌其余置入弃牌堆／随后由族杨众指定弃牌角色／由被指定者自己决定弃哪一张／弃置花色不在其手牌中则造成1点伤害；另 2 条覆盖「没有同花色重复时不问保留」与「弃置花色手上有则不受伤」。
- `_checks-skills-3.ts` 里原来的绝途用例（直接断言引擎自动结算）已改写为按新流程三段响应：选保留牌 → 指定弃牌者 → 被指定者弃牌，并保留「异花色受伤」断言。
- 另补一条锁定技用例：在保留询问上点「放弃」也照样每种花色留一张并继续问弃牌者（`handleConfirmDecline` 对 `yangzhong_zu_juetu_keep` 直接转入结算），避免人类玩家误点后把整个弃牌阶段卡在队列里。
- 验证：`npx tsc -b` 0 错误；`_checks-skills-1.ts` / `_checks-skills-3.ts` 全部通过；`npm run check`（23 个套件，含 prompt 覆盖、context 键、findings 台账）、`check:regression`、`check:selfplay:fast` 全绿；`npm run selfplay:bug` brawl 40 局 + balance_ext 40 局，`rejected=0`、卡死/异常/超时/崩溃/协议错误均为 0，两个批次退出码 0。

### 第二十四批（2026-11-19）：可选技被引擎代劳（涅槃 / 激昂 / 复难 / 坚白 / 捷悟）

排查方式：把 `generals.ts` 里带「你可以」的技能与引擎的询问点（`askSkill` / `askChooseTarget` / `SKILL_PICK_CARD`）逐一对表，再按无名杀与太阳神的对应实现核「哪些决定必须由玩家做」。确认 5 处「该问却自动执行」。

#### 1. 涅槃（谋庞统）：限定技在濒死时被强制花掉（P1，已修复）

- 文本（`generals.ts:3688`）：「限定技，当你处于濒死状态时，**你可以**弃置你区域里所有的牌，摸两张牌，将体力值回复至2点，复原武将牌，然后修改“连环”。」
- 参考：无名杀 `apps/core/character/refresh/skill.js:11476` `olniepan`、`apps/core/character/sb/skill.js:7046` `sbniepan` 都是 `enable: "chooseToUse"` —— 濒死时由玩家自己决定是否发动。
- 修复前：`damage.ts` 的 `enterDyingState` 只要持有且未用过，就直接弃光区域、摸两张、回到 2 点体力，全程无询问。玩家想留到下回合都不行，等于限定技被自动消耗。
- 修复：
  - 自动结算块整体移出 `enterDyingState`，改为在函数**末尾**压入 `SKILL_ACTIVATE_CONFIRM|pangtong_niepan`（最后入队＝本次濒死的第一问）；不屈自救成功等提前 `return` 的路径自然不询问。
  - 结算抽成 `resolvePangtongNiepan()`（`damage.ts` 导出）：弃手牌/装备/判定区、触发枭姬与泥首、标记限定技、复原武将牌、修改连环、摸两张。
  - 新增 `clearDyingRescuePrompts()`：发动后作废本次濒死针对该角色的救援询问（桃 / 仁心 / 保族 / 陈情 / 酒诗），并按 `PEACH_SAVE_ASK` 的上下文补触发遗计、刚烈等受伤被动——视同被救活。
  - `index.ts` 的 `handleSkillActivateConfirm` 新增 `case 'pangtong_niepan'`；`decline` 走通用分支，不消耗限定技。
  - AI：濒死时手牌没有【桃】就确认（有桃先吃桃，留住限定技）。
- 断言：`_checks-skills-1.ts` 9 条——入队询问而非自动发动 / 排在桃询问之前 / 未发动不消耗限定技 / 放弃不报错且不消耗 / 放弃后继续问桃 / 发动后体力 2 / 手牌只剩摸到的两张 / 装备区与判定区清空 / 限定技已消耗 / 桃询问被作废。

#### 2. 激昂（孙策 / 界孙策）：使用或被指定为目标后自动摸牌（P2，已修复）

- 文本：「每当你使用或被指定为【杀】或【决斗】的目标后，**你可以**摸一张牌。」无名杀 `jiang` 为 `locked: false`，人类玩家会被询问。
- 修复前：`index.ts` 三处（红色【杀】指定目标后、武圣转化的【杀】、使用【决斗】）直接 `drawCards(1)` 并写日志，使用者与每个目标都被强制摸牌。
- 修复：抽出 `askJiang()`（同一次事件内同一角色只问一次），三处改为对「使用者 + 各目标」逐个压 `SKILL_ACTIVATE_CONFIRM`；`handleSkillActivateConfirm` 新增 `sunce_jiang` / `sunce_jie_jiang` 两个 case 结算摸牌。AI 侧列入纯收益自动确认。
- 断言：`_checks-skills-1.ts` 5 条——红色【杀】触发询问 / 未确认时不摸牌 / 确认后摸一张 / 结算不报错。

#### 3. 复难（薛综）：响应后自动交换两张牌（P2，已修复）

- 文本：「其他角色使用或打出牌响应你使用的牌后，**你可以**令其获得你使用的牌，然后你获得其使用或打出的牌。若该角色以此法获得的牌本回合无法使用或打出…」（`generals.ts` `xuezong_funan`）。
- 修复前：`maybeTriggerFunan` 在 `handleRespond` 成功返回后无条件从弃牌堆取两张牌交换并封印，没有任何询问。
- 修复：`maybeTriggerFunan` 只做前置校验后压 `SKILL_ACTIVATE_CONFIRM|xuezong_funan`（上下文带响应者下标与响应牌 id）；新增 `resolveFunan()` 按 id 重新取牌结算（询问期间牌被移走则整段作废并清空 `funanLastCard`）；`handleSkillActivateConfirm` 新增对应 case。放弃时不清空 `funanLastCard`，之后仍可再发动。
- 断言：手工对局难以稳定构造「对方响应后用牌」链路，改由「询问入口 + 结算函数」的可重入性与自对弈批量覆盖。

#### 4. 坚白（族陆郁生）：保留花色与交付对象都由引擎代挑（P2，已修复）

- 文本：「锁定技，每回合每种类别限一次，当你使用一种类别的牌后，**你**保留手中一个已有花色的所有牌并重铸其余牌。每回合结束时，若你本回合发动过此技能，**你**交给一名其他角色一张牌并摸X张牌（X为此牌本回合被保留的次数）。」
- 参考：无名杀 `apps/core/character/clan/skill.js:708` `clanjianbai` 用 `chooseControl`（提示「坚白：请选择要保留的花色」）选花色，交给谁、给哪张也由玩家选；锁定只锁「必定发动」，不替玩家做选择。
- 修复前：`maybeJianbai` 取「手牌最多的花色」自动保留；`maybeJianbaiEnd` 自动挑「保留次数最多的牌」交给「手牌最多的角色」。
- 修复：
  - `maybeJianbai` 改为压 `SKILL_ACTIVATE_CONFIRM|luyusheng_zu_jianbai`，`options` 为每种花色的 `keep:<suit>`（文案带张数）；只有一种花色时无牌可重铸，直接按该花色结算。
  - 新增 `settleJianbaiKeep()`（`expansion-cards.ts` 导出）执行保留与重铸；`options.ts` 注册同名处理器。
  - `maybeJianbaiEnd` 改为 `askChooseTarget(... 'luyusheng_zu_jianbai_end' ...)` 由玩家选交付对象，再压 `SKILL_PICK_CARD|luyusheng_zu_jianbai_end_card` 让玩家选自己的哪张手牌；`respondSkillChooseTarget` / `respondSkillPickCard` 各新增一段结算（摸 X 张按该牌的 `jianbaiKept` 计数）。
  - AI：`pickSkillOptionRaw` 新增分支按「该花色手牌总保留价值」选花色；`SKILL_CHOOSE_TARGET` 优先交给队友（无队友时才交给敌方，锁定技不可放弃）；`SKILL_PICK_CARD` 先比保留次数再挑价值最低的牌（多摸优先）。
- 断言：`_checks-skills-1.ts` 5 条——按手牌花色给出 ≥2 个选项 / 选花色结算成功 / 保留所选花色 / 其它花色被重铸。

#### 5. 捷悟（族杨修）：随机展示、自动挑置顶牌（P2，已修复）

- 文本：「出牌阶段开始时，你可以令一名角色的手牌于本阶段始终对你可见，然后你可以于本阶段使用牌指定其他角色为目标后展示该角色的一张手牌。若两张牌花色相同…你摸一张牌；若此牌于本回合以此法被展示过，将你与其之中手牌较多的角色的一张手牌置于牌堆顶。」
- 参考：无名杀 `apps/core/character/clan/skill.js:3178` `clanjiewu` 用 `choosePlayerCard` / `chooseCard` 由玩家指定。
- 修复前：`maybeJiewu` 用 `randomInt(target.hand.length)` 随机挑要展示的牌；重复时用 `cardKeepValue` 升序自动挑一张置顶。
- 修复：`maybeJiewu` 改为压 `SKILL_PICK_CARD|yangxiu_zu_jiewu_show`（`candidateCardIds` 为目标手牌）；新增 `settleJiewuShow()`（含同花色摸牌、重复判定），重复时再压 `SKILL_PICK_CARD|yangxiu_zu_jiewu_top` 由玩家选置顶牌，`settleJiewuTop()` 结算。AI 侧：优先展示与所用牌同花色的手牌，否则挑最没用的；置顶挑最没用的。

#### 6. 断言与验证

- `_checks-skills-1.ts` 新增两组共 15 条（涅槃 9、激昂 5、坚白 5 中的交叉计数按实际输出为准），`_checks-skills-1.ts` 全绿、0 FAIL。
- `npx tsc -b` 0 错误。
- 说明：复难与捷悟的完整链路（对方响应 / 出牌阶段开始选人）难以在单元检查里稳定构造，改由 `npm run selfplay:bug` 批量对局覆盖（0 拒绝动作即可证明询问点可被 AI 正常回答）。


---

### 第二十五批（2026-11-20）：`pages/GamePage.tsx` 拆解（四刀）

- 背景：`client/src/pages/GamePage.tsx` 4827 行，其中 `GamePage` 单函数占 4200 行（逻辑约 1300 行 + JSX 约 2900 行）。JSX 与页面状态（选牌、拖拽、询问队列、特效层）高度耦合，整块拆分需透传 20+ props/callback 且等价性只能靠人工视检；因此按「纯展示 / 纯数据 / 纯副作用」三类切口分刀，`GamePage` 保留为编排层。所有迁移都是行区间整体切片（只加 `export` 前缀与模块头 import），不改函数体。

- 第一刀：展示组件下沉到 `src/pages/game/display-parts.tsx`（324 行）：`HpGems`、`GeneralPanel`（206 行：体力血珠、装备区双字简称、判定区、牌堆标记、翻面/烈/橘/爵等状态徽章）、`PlayingCard`、`highlightLogText`，以及 `GENERAL_NAMES` / `GENERAL_NAME_SET` / `isRedSuit` / `equipShortName` / `equipTooltipContent`。`GamePage` 侧删同名定义并改为 `import { GENERAL_NAMES, GeneralPanel, PlayingCard, equipTooltipContent, highlightLogText } from './game/display-parts'`；顺带清掉因此失效的 `CARD_TOOLTIP` / `GENERALS` 引用。

- 第二刀：技能按钮表下沉到 `src/pages/game/skill-buttons.ts`（223 行）：`SkillDef` 接口、`ACTIVE_SKILL_IDS`（各武将出牌阶段主动技映射）、`EXTRA_SKILL_ACTIONS`（授予技 / 附加动作按钮）、`BUTTON_REQUIRES_ACQUIRED`、`ACTIVE_SKILLS_FOR`、`HIDDEN_ACQUIRED_SKILLS`、`acquiredSkillDefs`。纯静态表 + 纯函数，只依赖 `getSkillDefById` 与 `SkillType`；抽离后 `GamePage` 不再需要这两个 import。

- 第三刀：特效播放下沉为 hook `src/pages/game/use-play-fx.ts`（184 行）：`castVisual`（面板间引导线 + 飞牌）与三段 `useEffect`（结构化事件 `gameState.fx` 优先、日志 `meta` 兜底、900ms 自动清除），以及连斩计数的 `killTurn` ref。入参 6 个（`fxRef` / `gameState` / `generals` / `log` / `sfx` / `setPlayBanner`），返回 `fx` 供 `GeneralPanel` 的 `fx` prop。`lineToneOf` 随之下沉（外层已无引用）。三段 effect 的依赖数组原样保留（`[gameState.fx]` / `[log]` / `[fx?.key]`），hook 调用顺序与拆前一致。

- 第四刀：棋盘动画下沉为 hook `src/pages/game/use-board-anims.ts`（115 行）：`useHandCardAnims`（手牌 FLIP 收拢 + 新牌从牌堆飞入 + 首张摸牌音效）与 `useHpFloatAnims`（体力 / 护甲变动飘字）。`useLayoutEffect` 依赖数组原样保留。

- 结果：`GamePage.tsx` 4827 → 4065 行（-762），新增 4 个模块共 855 行。

- 停在 4065 行的原因：剩余部分无法安全机械切分——(1) JSX 主体约 2600 行，各区块（询问面板、手牌区、AOE 方向选择、观星/罪论排列面板、弃牌堆与记牌器弹窗、日志侧栏）依赖 15–30 个页面状态与 handler，抽成子组件要透传大量 props/callback，等价性只能人工视检；(2) `startCardDrag`（252 行）是闭包工厂，内部引用 `selectedTargets` / `activeGeneralIndex` / `tooltipLeave` / `setDragVisual` / store setter 等十余个外部符号；(3) `handleCardClick` / `toggleTarget` / `autoTargetIndexFor` 交织「选中态 → store 写入 → 引擎校验」的时序，抽纯函数要重排调用点。

- 验证：`npx tsc -b . --force` 0 错误；`npm run build`（tsc -b + vite build）成功，193 模块、产物 JS 2.10MB；`npm run check:selfplay:fast` 20 局 `hashAgg=61c99b41ec4b19ce`、`failures=0 rejected=0 maxSteps=1561`，与拆解前同一时刻基线完全一致（前端不在引擎路径上，哈希相等即引擎无回归）。`npm run check` 23 套件全绿、0 FAIL（退出码 0）；上一批遗留的 `_legal-check`「主动技全部可查（37 个）」缺 `chentai_zu_dongxu` 已由并行会话补齐注册，本轮复跑通过。

---

### 第二十六批（2026-11-20）：族陈泰【士则】/【动虚】、界徐庶【潜心】、制衡选牌

来源：作者按对局种子（1083176847、3897820919）回报的四处错手。四处都是「技能时机/询问点缺失」，但根因分属两类：引擎触发点漏挂（士则、潜心）与前端交互未开放（动虚、制衡）。

#### F-016 族陈泰 / 族陈群【士则】只在「杀被闪」「锦囊被无懈」两处触发（P2，已修复）

- 文本：「锁定技，你于回合内使用牌首次被响应后，你令一名同族角色攻击范围+1，直到其下次受到伤害。」
- 修复前现象：`maybeShize` 只在 `resolveNegateWindow`（锦囊被无懈）、`handleDodgeSucceededAfterRemoval`（杀被闪）、刺【杀】未弃牌三处调用；AOE（南蛮/万箭）被基本牌响应、决斗被出杀响应、借刀杀人被出杀响应都不触发。
- 只读探针（`.batch/probe-fix.ts`，修复前）：南蛮逐目标出杀后 `shizeBonus=undefined`；决斗出杀后 `shizeBonus=undefined`；万箭出闪后 `shizeBonus=undefined`。
- 改动位置：
  - `game-actions/index.ts`：`AOE_DODGE`（正常出闪、娴婉、视为使用闪三处）、`AOE_ATTACK`（玄注/卫境/娴婉/镇胆/正常出杀五处）、`BORROW_SWORD_RESPONSE`（出杀）补 `maybeShize`。
  - `game-actions/judge.ts`：八卦阵判定成功抵挡万箭齐发时按 `sourceGeneralIndex` 触发（`JudgeDeps` 新增 `maybeShize`）。
  - `game-actions/duel-response.ts`：任一一方出杀响应决斗后触发（`DuelResponseDeps` 新增 `maybeShize`）。
- 断言：`checks/engine/_checks-skills-3.ts` 两条——「士则：南蛮入侵被【杀】响应后触发」「士则：决斗被响应后触发」；修复前两条均失败。

#### F-017 界徐庶【潜心】只有在目标濒死被涅槃救回时才检查（P2，已修复）

- 文本：「觉醒技，当你造成伤害后，若你已受伤，你减1点体力上限，然后获得技能“荐言”。」
- 修复前现象：潜心判定只写在 `triggerDamagePassiveSkills` 里，而该函数仅由 `resolvePangtongNiepan` 调用（濒死被涅槃救回）。常规伤害结算走 `triggerExpansionDamageHooks`，从不检查潜心，所以界徐庶受伤后造成伤害永远不觉醒。
- 只读探针（修复前）：`xs.hp = maxHp-1` 后 `dealDamage(s, xs, foe, 1)`，`awakened=false`、`maxHp` 不变。
- 改动位置：`game-actions/damage-triggers.ts` 抽出 `maybeXushuQianxin()`，在 `triggerExpansionDamageHooks`（常规伤害后）与 `triggerDamagePassiveSkills`（濒死补触发）各调用一次，`awakened` 标记防重复。
- 断言：`checks/engine/_checks-skills-2.ts` 两条——「潜心：造成伤害后已受伤即觉醒（不必等到目标濒死）」「潜心：觉醒后获得【荐言】」；修复前第一条失败。

#### F-018 【动虚】出闪窗口由引擎自动挑装备与目标，玩家无法指定（P2，已修复）

- 文本：「转换技，当你需要使用【闪】时，或你的【杀】被抵消后，你可以将：阳：你装备区里的一张牌置于其他角色装备区（替换原装备）；阴：你可以将手牌摸至攻击范围（至多为5）。」
- 修复前现象：`GamePage` 的「动虚（视为使用闪）」按钮只 `emit.respond({ action: 'dongxu_dodge' })`，不带牌与目标；引擎 `applyDongxuForm` 在缺参时按保留价值自动挑一张装备、取第一个其他存活角色。AI 侧本来就带 `cardId`/`targetIndex`，所以只有人类操作会「被替玩家决定」。
- 改动位置：`pages/GamePage.tsx`——DODGE 响应阶段为族陈泰（阳形态）开放装备区点选（`equipSkillFilter` 之外的响应分支），按钮改为携带 `cardId`/`targetIndex`，阳形态未选齐时禁用；阴形态不需要选择。
- 断言：`_checks-skills-3.ts` 两条锁定引擎契约——「动虚：按指定的装备与目标移动装备区牌」「动虚：响应后视为使用【闪】」。UI 交互本身无法在引擎检查里构造，复现条件见本节。

#### F-019 制衡的多选与装备区选牌只认标孙权 id（P3，已修复）

- 文本：孙权/孙权-竞/极略（神司马懿）的【制衡】均可「弃置任意张牌」。
- 修复前现象：`GamePage.tsx` 的 `handSelectionLimit` 与 `equipSkillFilter` 只写了 `sunquan_zhiheng`；孙权-竞（`sunquan_jing_zhiheng`）与极略·制衡（`simayi_shen_zhiheng`）发动时被当成单选、装备区也不显示可选牌，表现为「选不了多张、选不了装备」。
- 改动位置：`pages/GamePage.tsx` 两处 id 列表补 `sunquan_jing_zhiheng` / `simayi_shen_zhiheng`。
- 断言：`_checks-skills-3.ts` 两条锁定引擎契约——「制衡：可同时弃置手牌与装备区的牌」「制衡：按弃置张数摸等量牌」（引擎侧本就支持，UI 侧缺陷无法在单元检查里构造）。

#### 验证

- `npx tsc -b` 0 错误（含 `GamePage.tsx`）。
- `npm run check` 全绿（含台账编号检查：F-001…F-019 递增无重复）。
- `npm run check:selfplay:fast` / `npm run check:regression` 见提交前记录。

---

### 第二十七批（2026-11-23）：自对弈复盘——`missed-kill` 误判「无刀可斩」

来源：按 `npm run selfplay:review` 的失误榜逐条复现（`npm run repro -- --seed=<n> --pool=classic2013 --focus-step=<step>`），确认有一类 `missed-kill` 是统计层的误报而非 AI 真的漏刀。

#### F-020 斩杀线判定与候选池口径不一致，`missed-kill` 误报（P2，已修复）

- 现象：`seed=3022` 的一局记出 `missed-kill 2`，但回看 `step=196` 的候选池只有 `skill:kurou`（苦肉换牌）一个选项，手里没有任何伤害牌，不存在「该杀没杀」。
- 根因：`missed-kill` 分支只读 `play.objective.reason` 里的「斩杀」二字，而这个 reason 由 `lethal.ts` 产出；`lethal.ts` 只看手牌、攻击配额与距离，候选池组装时还额外剔除空城、陷阵落败、超出范围等目标。两层口径不一致时就会出现「目标层说已进斩杀线、候选层一张伤害牌都报不出来」，判定照样记一次漏刀。
- 改动位置：`checks/engine/_mistakes.ts` 的 `missed-kill` 分支加 `hasCandidate(play, KILL_KEYS)` 前置条件——候选池里真的存在伤害键，才谈得上「该杀不杀」。与同函数 `focus-drift` 分支的既有口径保持一致。
- 断言：`checks/engine/_checks-ai.ts` 新增 `[失误判定]` 一节三条——「斩杀线但无伤害候选不算漏刀」「斩杀线有伤害候选却摸牌算漏刀」「斩杀线有伤害候选且已出杀不算漏刀」。第一条在修复前失败、修复后通过，另外两条锁住「不能为了消误报把真漏刀也放过」。
- 复盘验证：发现时 `seed=3022` 修复前 `missed-kill 2`、修复后 `失误：无`。注意这条 seed 复盘现在已不可复现——工作区里并行的 AI 改动改变了该局走法，当前代码下带不带本修复跑 `seed=3022` 都是 0 次。能长期锁住该缺陷的是上面的单元断言，不是这条 seed。
- 覆盖缺口：`check:regression` 的六个固定局面都不含该形态——把本修复临时回退后重跑，六个局面的输出与修复版逐字节相同（SHA256 `8A5D8A59…`），即回归基线发现不了这个 bug。它只能靠单元断言锁定。
- 顺带记录：同一时刻 `check:regression` 与 `scripts/baselines/selfplay.json` 有 12 处漂移（6 个局面全部选将不同、2 处胜方翻转、4 处失误数变化），与本节无关——`checks/engine/_mistakes.ts` 只被 `checks/` 下的文件引用，引擎源码零引用，改动不可能影响胜负与选将；这些漂移来自工作区里其余未提交的 AI 改动，基线待那些改动定型后整体重写。

#### F-021 `landlord-passive` 只看首手，把「重铸后连出杀」判成消极（P2，已修复）

- 现象：`ddz-landlord seed=8000` 记出 `landlord-passive 1`，位置是 `step=0`。回看整回合：地主首手 `iron_chain_recast`（重铸铁索，150 分）之后 `step=1` 就出了【杀】，整回合 3 张杀 + 1 张顺手牵羊，压制非常充分。
- 根因：该分支判的是「地主首回合有没有做压制」，但实现只检查 `firstOfTurn` 那一手的选择。重铸【铁索】不消耗出杀次数（`local-ai.ts` 铁索重铸的报价处有明确注释：「重铸不消耗出杀次数，所以在出杀之前先过掉」），AI 先过一张未知牌再出杀是正确打法，却被按首手记成消极。
- 改动位置：`checks/engine/_mistakes.ts`——`classifyMistake` 新增 `turnKeys` 选项，`landlord-passive` 改为「整回合所有选择里都没有压制键」才成立；新增 `classifyTraces(traces)` 统一做「先按回合汇总选择、再逐决策分类」，`_regression.ts` 与 `_batch-game.ts` 两处调用点都改为走它（两处本来就持有整局 trace，不受影响）。
- 断言：`checks/engine/_checks-ai.ts` 的 `[失误判定]` 新增两条——「地主首回合先重铸随后出杀不算消极」「地主首回合全程摸牌上装备算消极」。第一条在修复前失败、修复后通过；第二条锁住「不能为了消误报把真正的消极开局也放过」。
- 验证：`ddz-landlord seed=8000` 修复前 `landlord-passive 1`，修复后 `失误 0 次`；`pair seed=7001`、`ddz-farmers seed=8000` 保持 0。
- 注意：`classifyTraces` 是行为契约——以后新增「要看整回合才能下结论」的失误类型，都应放进这里而不是在 `collect` 里边跑边判。

---

### 第二十八批（2026-11-23）：SP庞统【展骥】开局即拥有

#### F-022 【展骥】被登记成 SP 庞统的原生技能，送丧反而不授予（P2，已修复）

- 文本：「锁定技，当你于出牌阶段内不因此技能摸牌时，你摸一张牌」（展骥）；「限定技，当其他角色死亡时，若你已受伤，则你可以回复1点体力，否则你可以加1点体力上限。若如此做，你获得技能“展骥”」（送丧）。
- 修复前现象：`generals.ts` 把 `pangtong_sp_zhanji` 写进 `pangtong_sp` 的 `skills[]`，`generalHasSkill(pt, 'pangtong_sp_zhanji')` 从开局就为真；`confirmPangtongSpSongsang` 里反而留了一句「展骥是原生技能，不能再写进 acquiredSkills」的注释——等于送丧不授予，与文本的「若如此做，你获得技能展骥」相反。SP 庞统开局就带着展骥多摸牌，强度与文本都对不上。
- 只读探针（修复前）：`build(['pangtong_sp', ...])` 后 `generalHasSkill(pt, 'pangtong_sp_zhanji') === true` 且 `pt.acquiredSkills` 里没有该 id；送丧确认后 `acquiredSkills` 仍为空。
- 改动位置：
  - `shared/src/types/cards.ts`：`GeneralDefinition` 新增可选 `grantedSkills?: SkillDefinition[]`，注明「觉醒/转化获得、开局不拥有」。
  - `client/src/engine/generals.ts`：`pangtong_sp` 的 `skills[]` 删掉展骥，改为 `grantedSkills: [展骥]`；同时把原先集中在文件末尾 `GRANTED_SKILL_DEFS` 里的各武将衍生技搬到对应武将条目下方（`lvbu_jing` / `sunquan_shen` / `guanqiujian` / `yanghu` / `xunyou_zu` / `duyu` / `lvmeng_mou` / `jiangwei_mou` / `diaochan_jie` / `simayi_shen` / `caoshuang_mou` / `zhonghui_jie`），`GRANTED_SKILL_DEFS` 改为 `GENERALS.flatMap(grantedSkills)` + 斗地主模式技，导出名与查询语义不变。
  - `client/src/engine/game-actions/index.ts`：`confirmPangtongSpSongsang` 在回复体力/加体力上限后写入 `acquiredSkills`（去重）并记日志。
  - `client/src/engine/skill-state.ts`：`isNonLockedSkill` 同时查 `grantedSkills`。展骥是锁定技，移出 `skills[]` 后如果只查原生技能，会被义绝/反间/完杀当成非锁定技失效——这是搬迁后才暴露的连带缺陷。
- 断言：`_checks-skills-1.ts` 三条——「SP庞统开局没有展骥」「过论交换前点数小的一方摸一张（未获得展骥不加摸）」（修复前手牌数 3，修复后 2）「送丧确认后回复体力并授予展骥」；`_checks-skill-text.ts` 三条——「送丧：发动前没有展骥」「确认后写入展骥且只有一份」「确认后拥有展骥」。修复前这几条均失败。

#### F-023 一批「觉醒/发动后获得」的技能被登记成原生技能（P2，已修复）

- 文本依据：
  - 凿险（界邓艾）「觉醒技，准备阶段，若“田”数不小于3，你减1点体力上限，然后获得技能“急袭”」。
  - 潜心（界徐庶）「觉醒技，当你造成伤害后，若你已受伤，你减1点体力上限，然后获得技能“荐言”」。
  - 勤学（界吕蒙）「觉醒技…若你的手牌数减体力值至少为2，你减1点体力上限并选择一项…若如此做，你获得技能“攻心”」。
  - 蛮王（SP孟获）「出牌阶段，你可以弃置任意张牌并依次执行等量项：1.获得技能“叛侵”；…」（第 4 项再失去）。
  - 志继（姜维 / 界姜维）「…减1点体力上限，获得技能“观星”」；魂姿（孙策 / 界孙策）「…获得技能“英姿”和“英魂”」。
- 修复前现象：
  - `dengai_jixi`（急袭）、`xushu_jianyan`（荐言）、`lvmeng_jie_gongxin`（攻心）、`menghuo_sp_panqin`（叛侵）四项同时写在对应武将的 `skills[]` 里，觉醒结算又往 `acquiredSkills` 推一份：开局就有，觉醒只是把同一技能登记两遍。急袭/荐言/攻心都是 ACTIVE，开局即可发动（`skill-buttons.ts` 还把 `dengai: ['dengai_jixi']` 直接摆在按钮表里）。
  - 姜维 / 界姜维 / 孙策 / 界孙策的授予路径本身是对的（`turn-start-phase.ts` 的志继、魂姿会写 `acquiredSkills`），但没有任何声明记录这些衍生技，界姜维还错拿了标诸葛亮的 `zhugeliang_guanxing`。
- 只读探针（修复前）：`build(['dengai', ...])` 后 `generalHasSkill(dn, 'dengai_jixi') === true`；`xushu` / `lvmeng_jie` / `menghuo_sp` 同形；界姜维觉醒后 `acquiredSkills` 里是 `zhugeliang_guanxing` 而不是 `zhugeliang_jie_guanxing`。
- 改动位置：
  - `client/src/engine/generals.ts`：四项从 `skills[]` 移到各自条目的 `grantedSkills`；`jiangwei` / `jiangwei_jie` / `sunce` / `sunce_jie` 新增 `grantedSkills`（观星、界观星、英姿+英魂、界英姿+英魂，声明注明定义属诸葛亮/周瑜/孙坚）。
  - `client/src/engine/turn-start-phase.ts`：志继按 `generalId` 推送 `zhugeliang_jie_guanxing`（界姜维）或 `zhugeliang_guanxing`（姜维）。
  - `client/src/pages/game/skill-buttons.ts`：删掉 `dengai: ['dengai_jixi']`，界邓艾的急袭按钮改由 `acquiredSkillDefs` 在觉醒后生成。
  - `client/src/engine/ai-draft.ts`：`scoreGeneral` 把 `grantedSkills` 一并计入战力。数据搬家后界邓艾少了急袭的权重，选将评分被压到与法正/荀彧/卧龙同一档，「唯一核心时先选」直接失败——衍生技确实是武将战力的一部分。
  - 许靖不做登记：`誉虚` 是他的开局技能，实荐只是把它授予其他角色，写进 `grantedSkills` 会与「开局不拥有」的口径冲突；条目里留注释说明（口径已与作者确认）。
  - `shared/src/types/cards.ts` 新增 `obtainableSkills?: string[]`；`generals.ts` 的 `sunquan_shen` 下端登记驭衡技能池 15 个 id，`game-actions/index.ts` 的 `YUHENG_SKILL_POOL` 改为读这份数据。
- 断言：`_checks-skills-4.ts` 新增 `[衍生技：觉醒/发动后获得]` 一节 13 条（姜维/界姜维观星、孙策/界孙策英姿英魂、界邓艾急袭、界徐庶荐言、界吕蒙攻心、SP孟获叛侵的开局不拥有与授予时机）；`_checks-skills-3.ts` 三条驭衡池断言（15 个、id 全部有定义、不含自身技能）。修复前「开局没有…」类断言全部失败。

#### F-024 界孙坚【英魂】另立了不存在的变体 id（P3，已修复）

- 文本依据：英魂没有「界」版本——界孙坚的英魂与标孙坚是同一个技能（作者确认），按 `AGENTS.md` 的变体规则「基武将有同名技能 ⇒ 复用基 id 共享实现」应写 `sunjian_yinghun`。
- 修复前现象：`generals.ts` 给界孙坚单独登记了 `sunjian_jie_yinghun`（描述措辞不同、类型写成 PASSIVE）；`skillBaseId` 会把它归一成 `sunjian_yinghun`，实现勉强共用，但数据侧多出一份不存在的变体，且 `ai-damage.ts` / `landlord-draft.ts` 都得为它并列一份分支与权重。
- 改动位置：`generals.ts` 界孙坚的英魂改为 `sunjian_yinghun`（文本与类型照抄标孙坚）；`ai-damage.ts` 的最佳体力判定只留基 id；`modes/FightTheLandlord/landlord-draft.ts` 的独战技能表删掉变体键。
- 断言：`_checks-skills-1.ts` 新增「界孙坚英魂复用标孙坚的定义（不另立变体 id）」——界孙坚技能栏里英魂只有一条、`getSkillDefById('sunjian_jie_yinghun')` 为 undefined、两条条目的描述逐字相同。`_variant-check.ts` 的「同名技能跨武将定义文本一致」同时锁住两边文本不能走样。

#### F-025 乱斗池扩充：9 名新武将 + 界卧龙诸葛 / 界孙登 + 文聘调整（P2，已实现）

- 文本依据：作者 2026-11-24 给出的乱斗池调整清单。
- 新增武将（均已进 `BRAWL_POOL_IDS`、`GENERAL_ROLES`、`POSITION_ROLE_BY_ID`、`GENERAL_ARCHETYPE_LIST`）：
  - `wangyun_zu` 族王允（3 血，解悬/铭戒/中流）
  - `shansunjian` 闪孙坚（4 血，平讨/绝烈）
  - `zhujun` 朱儁（4 血，摧破）
  - `shanzhujun` 闪朱儁（4 血，分敌/拒降）
  - `caoshuang` 曹爽（4 血，托孤/擅专）
  - `zhurong_mou` 谋祝融（4 血，刃掣/牙镰）
  - `wangguan` 王瓘（3 血，谬焰/失路）
  - `wangai` 王皑（4 血，勤励）
  - `qinlang_sp` SP秦朗（4 血，昊宠/矜谨）
- 既有武将调整：`wolong_jie` 界卧龙诸葛（八阵/火计/看破 + 藏拙，池内接替 `wolong`）；`sundeng_jie` 界孙登（4 血，匡弼改为本阶段结算，池内接替 `sundeng`）；`wenpin_jing` 新增【御守】；`wenpin` 移出乱斗池；斗地主/欢乐成双的排除名单清空（文聘-竞与诸葛瑾并入）。
- 实现位置：
  - 主动技与「使用牌后」触发：`client/src/engine/game-actions/new-brawl-skills.ts`（新增文件，依赖由 `index.ts` 注入，避免与 `responses/*` 形成循环）。
  - 伤害后触发（失路 / 勤励 / 矜谨 / 擅专① / 分敌获得 / 摧破与绝烈加伤）：`game-actions/damage.ts`。
  - 托孤与绝烈击杀：`game-actions/dying.ts`。
  - 时机接入：`turn-start-phase.ts`（勤励准备阶段）、`turn-action-phase.ts`（匡弼）、`turn-finish.ts`（勤励/擅专②/铭戒②）、`respond-batch.ts`（拒降）、三个建局流程（藏拙记录）。
  - 状态位：`shared/src/types/general.ts` 的 `GeneralBrawlMarks` 末尾「乱斗池扩充（2026-11-24）」一组。
  - AI：`local-ai.ts` 新增谬焰 / 解悬 / 平讨 / 刃掣四条报价。
  - 流派与定位：`general-archetypes.ts`（条数 254→263、指纹 `296bb857`）、`general-meta.ts`、`position-roles.ts`。
  - 变体登记：`_variant-check.ts` 的 `VARIANT_ONLY_SKILL_IDS` 增 `wolong_jie_cangzhuo`、`wenpin_jing_yushou`；`SEPARATE_BASE_SKILL_IDS` 增 `sundeng_jie_kuangbi`（机制与旧匡弼不同）。
  - 子阶段后缀：`_skill-id-data.ts` 的 `PHASE_SUFFIXES` 增 `reuse` / `reuse_target`（铭戒②取回弃牌堆的牌及其目标选择）。
- 文本对齐（2026-11-24 第二轮，作者要求「修复简化」）：
  - 王皑体力按作者确认为 4（原写 3）。
  - 绝烈：改为「询问是否发动 → 选牌（至多 X 张）→ 目标角色共弃置等量牌」；多目标【杀】的伤害 +1 对每个目标都生效（加伤标记不再在首次伤害后清除）。
  - 分敌：展示哪几张由发动者选择（原为随机）；【闪】响应时校验「只能使用或打出示过的牌」；闪成功后清除展示记录。
  - 铭戒②：改为「选牌 → 需要目标则选目标」两段询问；群体/无目标锦囊直接使用，装备牌与【无懈可击】不可使用（留在弃牌堆），不再「无目标则视为获得」。
  - 藏拙：开局改为询问选牌名（可重复、可提前结束），未满 X 个时连续询问。
  - 匡弼：改为「询问是否发动 → 选目标 → 由目标选至多三张牌 → 阶段结束归还剩余牌」。
  - 牙镰：阶段结束判定扩到准备/判定/摸牌/出牌/弃牌五个阶段，并用 `card.usedTurnSerial` 区分「因使用」与「不因使用」进入弃牌堆的【杀】。
  - 图片：`generalImages.ts` 补 11 个映射（王皑按 `wangkai.png` 认领，文件名与武将名不一致，如另有正确文件请替换）。
- 仍然保留的取舍（有明确原因）：
  - 牙镰的目标不弹询问，自动选「全部手牌数≤X 的其他角色」，且结束阶段不触发：阶段边界压入【杀】响应会让回合停在 TURN_END 无人续接（seed 7101 复现），自动结算走既有的阶段内用杀路径。
  - 托孤不弹询问，自动获得死亡角色武将牌上第一个非限定/觉醒技能：死亡结算中途压待响应同样会让回合停在 TURN_END（seed 7101），且 AI 会把 `decline` 当成技能 id 传入。
  - 藏拙的触发仍按锁定式自动发动（摸一张并使该牌无效，收益恒为正，无决策损失）。
  - 擅专①（曹爽）由引擎随机取目标一张牌置于判定区、矜谨（SP秦朗）自动执行调整与弃牌，均未做「你可以」的确认询问。
- 断言：`_checks-skills-4.ts` 新增 `[衍生技：觉醒/发动后获得]` 一节 13 条（姜维/界姜维观星、孙策/界孙策英姿英魂、界邓艾急袭、界徐庶荐言、界吕蒙攻心、SP孟获叛侵的开局不拥有与授予时机）；`_checks-skills-3.ts` 三条驭衡池断言（15 个、id 全部有定义、不含自身技能）。修复前「开局没有…」类断言全部失败。
- 断言：`_checks-skills-4.ts` 新增「[乱斗池扩充（2026-11-24）]」一节 11 条（池与定义、界版接替、御守、界孙登 4 血、主动技注册、摧破两种形态、平讨交牌、绝烈加伤、擅专②摸牌、藏拙记录与开局询问可放弃）；`_checks-ddz.ts` / `_checks-pair.ts` / `_checks-pointpick.ts` 的模式池断言同步改为「模式池 = 乱斗池，含文聘-竞与诸葛瑾」。

#### F-026 乱斗池第二批：7 名新武将 + 阚泽【宽释】/ 界徐庶【诛害】【荐言】/ 界周妃【箜声】改写（P2，已实现）

- 文本依据：作者 2026-11-24 给出的第二批乱斗池调整清单。
- 新增武将（均已进 `BRAWL_POOL_IDS`、`GENERAL_ROLES`、`POSITION_ROLE_BY_ID`、`GENERAL_ARCHETYPE_LIST`、`GENERAL_IMAGE`）：
  - `daqiao_mou` 谋大乔（3 血，国色/流离；流离弃♥牌可给他人「流离」标记，持标记者回合开始执行额外出牌阶段）
  - `lvbu_mou` 谋吕布（5 血，无双/利驭；无双①双【闪】要求并入原 `lvbu_wushuang` 判定，②本回合首次未响应则 +1 伤害）
  - `huanjie` 桓阶（3 血，谏立/清政）
  - `huanjie_shi` 势桓阶（3 血，共谋/正朔；共谋临时授予奇策、看破，正朔为限定技）
  - `yangqiu` 阳球（3 血，扫奸）
  - `chendeng` 陈登（3 血，周旋/丰积）
  - `zhangliao_shen` 神张辽（4 血，猝袭/夺锐/止啼）
- 既有武将调整：
  - 阚泽【宽释】由「防止大于 1 的伤害」改为「结束阶段选一名角色，直到你下个回合开始前，其在一回合内受到第 2 点伤害后回复 1 点体力」：删除伤害前的 `checkKuanshiPrevent`，改在 `damage-triggers.ts` 的受伤后结算里按 `damageTakenThisTurn >= 2` 回血。
  - 界徐庶【诛害】改为可将一张手牌当【杀】或【过河拆桥】使用：在攻击范围内且有【杀】则出杀，否则把最便宜的手牌当【过河拆桥】；不再因手牌为空而跳过询问（无手牌时确认即空转）。
  - 界徐庶【荐言】改为「出牌阶段各限一次，选择一种类别或颜色，随机亮出牌堆中一张该类别或颜色的牌，然后令一名角色获得之」：按 `jianyanUsed` 记录已用的类别/颜色（基本/锦囊/装备/红/黑），获得者不再限定男性，牌堆无符合要求的牌时不占用该类别。
  - 周妃更名界周妃，【箜声】改为「准备阶段、失去或回复体力时，可将当前回合角色的任意张牌扣置于其武将牌上；该角色结束阶段可使用其中一张，然后其获得其余的牌」，用 `kongshengOwnerIndex` / `kongshengCardIds` 记录归属。
- 实现位置：新增 `client/src/engine/game-actions/brawl2-skills.ts`（主动技、响应与回合钩子，依赖由 `index.ts` 注入）；伤害侧在 `damage.ts` / `damage-triggers.ts`，时机接入在 `turn-start-phase.ts` / `turn-finish.ts` / `turn-discard-phase.ts` / `turn-phase-flow.ts` / `turn-end-phase.ts`。
- 仍然保留的取舍：猝袭由引擎直接令目标跳过下次摸牌阶段（未做目标二选一）；周旋的前三张由发动者分配而非全员分配；清政 X=3 的「无次数限制」用手牌上限临时改写近似；利驭的【决斗】通过注入的 `handleTrickCard` 结算。
- 断言：`_checks-skills-2.ts` 荐言一节改写为 8 条（任意角色可获得、类别与颜色各限一次、已用项不再出现、牌堆无匹配时不占用类别）；`_checks-skills-4.ts` 补第二批武将的注册与触发断言。
- 验证：`npx tsc -b` 通过；`npm run check` 0 FAIL；`npm run check:regression` 通过；`npm run check:selfplay:fast` games=20 failures=0 rejected=0 hashAgg=da154953fb45c3f6。

#### F-027 鲁肃-竞 的技能 id 前缀 `lushu_jing_*` 与武将 id `lusu_jing` 不一致（P3，已修复）

- 武将 id 早在定位表修正时就已从 `lushu_jing` 改为 `lusu_jing`，但三个技能 id 保留了 `lushu_jing_tamo/_dingzhou/_zhimeng`，于是 `skillBaseId` 归一产出 `lushu_tamo/_dingzhou/_zhimeng` 幽灵 id，`_variant-check` 的「归一到无定义的基 id」与「ALL_SKILL_IDS 幽灵 id」两项长期 FAIL。
- 修法：技能 id 统一改为 `lusu_jing_*`（引擎、响应表、按钮表、AI 选项与响应分支、检查一并替换），并在 `VARIANT_ONLY_SKILL_IDS` 登记这三个变体独有技能（基武将鲁肃没有榻谟/定州/智盟）。
- 断言：`_variant-check.ts` 全部通过（技能定义 605 个 / 武将 315 名 / 觉醒技能 32 个）。

### 第二十九批（2026-11-23）：自对弈复盘——无懈「反制」方向判反，主动把锦囊放回队友身上

#### F-028 `negateScore` 在 `isCurrentlyNegated` 时把「保护队友」与「反制敌方无懈」并成一支（P1，已修复）

- 文本依据：每打出一张【无懈可击】，`negateWindow.isCurrentlyNegated` 就翻转一次（`respond-batch.ts` 三条支付路径上的 `nw.isCurrentlyNegated = !nw.isCurrentlyNegated`），`resolveNegateWindow` 以该位决定锦囊是否生效。所以「此刻已被抵消」时再打无懈，效果是**让锦囊重新生效**，而不是继续抵消。
- 修复前现象：`negateScore` 在 `isCurrentlyNegated` 分支写的是 `e.ownTrick || e.allyTarget ? 95 : 0`，把方向相反的两种情形合并——己方锦囊被敌方无懈（反制回来有利）与**敌方锦囊打在队友身上、已经被挡下**（反制等于把伤害还回去）。后者一律得 95，远高于 `NEGATE_THRESHOLD = 45`，AI 会主动再付一张无懈去自伤。
- 只读探针输出（修复前，`.batch/probe-negate-pre.ts`，关掉全部搜索只为压耗时）：seed 9000–9015 共 16 局，打出前锦囊已被抵消 474 次，其中**自伤打出 3 次**、正确反制己方锦囊 2 次。样本：`seed=9002 step=173 trick=dismantle`、`seed=9013 step=124 trick=overindulgence`、`seed=9015 step=65 trick=overindulgence`——敌方锦囊打在队友身上、已被我方无懈挡下之后，AI 又付一张无懈把它放回去。修复后同一探针：自伤 0、正确反制 6。
- 探针口径注意：`respond.meta.isCurrentlyNegated` 是**打出之后**的状态（`handleNegateRespond` 先翻转该位，`writeNegateTrace` 才记录），不能用来判「打出前是否已被抵消」。改用 `negateValue` 判别：该分支下 `negateScore` 只可能返回 95（己方锦囊）或 0，值落在这两点上即说明打出前已被抵消。最初用 `meta.isCurrentlyNegated` 写的探针把打出后当成打出前，虚报到 19 次，该版已作废。
- 改动位置：`client/src/engine/ai-policy.ts` 的 `negateScore`，`isCurrentlyNegated` 分支改为 `e.ownTrick ? 95 : 0`。
- 断言：`client/checks/engine/_checks-ai.ts` 新增 `[无懈反制方向]` 两条——「锦囊已被抵消时反制己方锦囊值得打」（`ownTrick=true, allyTarget=true` 时 `>= NEGATE_THRESHOLD`）与「锦囊已被抵消时把敌方锦囊放回是自伤」（`ownTrick=false, allyTarget=true` 时 `< NEGATE_THRESHOLD`）。A/B 验证：把该行退回 `e.ownTrick || e.allyTarget` 后第二条 FAIL，改回即通过。
- 复核（2026-11-24）：该分支当时只补了注释、代码仍是 `e.ownTrick || e.allyTarget ? 95 : 0`，`_checks-ai` 的「把敌方锦囊放回是自伤」因此 FAIL；现已改为 `e.ownTrick ? 95 : 0`，检查通过。
- 备注：`_mistakes.ts` 里没有对应的失误类型能发现它——`wasted-negate` / `missed-critical-negate` 都只比较 `negateValue` 与门槛，而这里规则分本身就错了。这也是 24 局 `selfplay:review` 失误统计为 0、却仍有真实错手的原因，并解释了汇总里 `negate 改写 70.8%` 的异常：规则层不断给出 95 这类虚高分，搜索层只能持续把它掰回来。

### 第三十批（2026-11-24）：乱斗池第三批——谋关羽 / SP祝融 / 刘衿刘佩 / 骆统 / 钟毓

#### F-029 乱斗池第三批：5 名新武将（含骆统伤害修正接入伤害管线）（P2，已实现）

- 文本依据：作者 2026-11-24 给出的第三批乱斗池调整清单。
- 新增武将（均已进 `BRAWL_POOL_IDS`、`GENERAL_ROLES`、`POSITION_ROLE_BY_ID`、`GENERAL_ARCHETYPE_LIST`、`GENERAL_IMAGE`）：
  - `guanyu_mou` 谋关羽（4 血，威临/夺首；夺首①红色牌无距离、②基本牌不计次数、③每回合首次造成伤害后摸一张）
  - `zhurong_sp` SP祝融（4 血，蛮后/探乱；蛮后摸至多四张并依次执行前等量项，④失去 1 点体力并取回「未发动过」的探乱）
  - `liujin_liupei` 刘衿刘佩（3 血，契心/纠思）
  - `luotong` 骆统（3 血，仁政/进谏）
  - `zhongyu` 钟毓（3 血，智对/捷思）
- 实现位置：新增 `client/src/engine/game-actions/brawl3-skills.ts`（主动技、响应与回合钩子），`initBrawl3Skills` 由 `index.ts` 注入 `handleBasicCard` / `handleTrickCard` / `useVirtualSlash`。
  - 威临：一张牌当任意【杀】或【酒】，随后给目标打 `weilinColor`，`isCardUsableAsAttack` 据此把其同色手牌视为【杀】；该标记在回合收尾由 `clearWeilinMarks` 清除。
  - 夺首③：`triggerExpansionDamageHooks` 内按 `duoshouMask` 的第 3 位（位值 4）判「每回合第一次造成伤害」。
  - 蛮后/探乱：蛮后置 `tanluanLost` 并清 `skillsUsedThisTurn` 中的探乱项；探乱若对他人造成伤害，`maybeZhurongSpTanluanHit` 把 `manhouTurn` 复位（视为未发动过）。
  - 契心：①使用基本牌后询问摸两张（每回合两次）；②摸牌阶段一次性摸两张后询问是否使用一张基本牌——确认后进入选牌（候选过滤掉【闪】与当前用不出的牌），【杀】再选目标，用量为 `handleBasicCard` 的真实用牌路径，期间 `qixinCardUsing` 让这张牌不再触发契心①。张数/类别都按文本走，不再「视为对敌方使用一张【杀】」。
  - 纠思：翻面，视为使用一张基本牌（有合法目标则出【杀】，否则视为【桃】回复 1 点）。
  - 骆统【进谏】直接写进 `dealDamage` 的静态修正段（`staticDone` 标记 `jinjian`，同一伤害只结算一次）：造成伤害 +1 / 受到伤害 -1，并把 `jinjianPenalty` 记为 `atk`/`def`，本回合下一次按相反方向修正。
  - 骆统【仁政】在 `dealDamage` 里用 `notifyRenzhengOnce` 触发：护甲抵消过伤害、或最终伤害小于修正前数值时，摸两张牌。
  - 钟毓【智对】按「牌名字数 + 类别」与上一张牌比较：全同则摸两张，全不同则本回合失效；「上一张被使用的牌」记在 `GameState.lastUsedCardLen / lastUsedCardCategory`（全场共享，任何角色用牌都会刷新），不再记在武将身上，也不再随回合开始清空。【捷思】按牌名字数从牌堆随机取牌，若本阶段首次取得该牌名，弃置 X 张牌并把本阶段上限 +1。
- AI 接线：`local-ai.ts` 为威临 / 蛮后 / 探乱 / 纠思 / 捷思补了 `offer` 候选（`useSkill` 新增 `extra` 参数，蛮后与捷思用 `extra.count` 传张数/字数），否则这五个主动技在 AI 对局里永远不会发动；强制布阵自对弈 6 局可观测到全部技能触发。
- 探乱被【无懈可击】抵消：使用锦囊时把牌 id 记在 `tanluanCardId / tanluanCardTurn`，`resolveNegateWindow` 的「被抵消」分支调用 `maybeZhurongSpTanluanNegated` 复位「蛮后」；只认本回合本次探乱的那张牌，同回合其他锦囊被无懈不会误判。
- 已并入检查：`_checks-skills-4.ts` 新增「契心②/智对/探乱」3 组断言（选牌→选目标→真实出杀、全场共享的上一张牌、无懈抵消后复位）。
- 验证：`npx tsc -b` 通过；`npm run check` 全部通过；`npm run check:regression` 通过；`npm run check:selfplay:fast` games=20 failures=0 rejected=0 hashAgg=576267c4f61d67f3。

### 第三十一批（2026-11-24）：乱斗池第四批——谋鲁肃 / 曹婴 / 界夏侯氏 / 界陈群

#### F-030 乱斗池第四批：2 名新武将 + 2 名武将升级为界版（含回合阶段重排驱动）（P2，已实现）

- 文本依据：作者 2026-11-24 给出的第四批乱斗池调整清单。
- 新增武将（均已进 `BRAWL_POOL_IDS`、`GENERAL_ROLES`、`POSITION_ROLE_BY_ID`、`GENERAL_ARCHETYPE_LIST`、`GENERAL_IMAGE`）：
  - `lusu_mou` 谋鲁肃（3 血，独断/英略/盟势）
  - `caoying` 曹婴（4 血，凌人/伏间；衍生技奸雄、行殇）
- 升级为界版（沿用原武将 id，与「周妃 → 界周妃」「徐庶 → 界徐庶」同口径，技能 id 不变，避免另立变体）：
  - `xiahoushi` 界夏侯氏：樵拾、燕语按新文本重写
  - `chenqun` 界陈群：品第按新文本重写
- 实现位置：新增 `client/src/engine/game-actions/brawl4-skills.ts`（英略/盟势/凌人/伏间/行殇/樵拾/燕语/品第横置分支）与 `client/src/engine/turn-duduan.ts`（独断的阶段重排驱动）。
  - **独断**：引擎的回合流程是「判定 → 摸牌 → 出牌 → 弃牌」的链式调用，无法原地重排。驱动把本回合按「跳过 1 个阶段 + 交换另外 2 个阶段」算出执行计划 `duduanPlan.order`，在四个阶段边界插桩（`finishJudgePhaseAndContinue` 判默认下一阶段是摸牌、`runDrawPhase` 尾部是出牌、`enterDiscardPhaseOrSkip` 是弃牌、`finishTurn` 是回合收尾）：计划里的下一阶段与默认阶段不同时由 `turn-duduan` 直接执行，相同则放行默认流程并推进指针。判定给出的跳过（乐不思蜀 / 兵粮寸断）记进 `skipAction / skipDraw`，落到对应阶段时才生效。回合被引擎提前推进（`advanceAfterTurn`）而计划未跑完时，先续跑计划而不是切到下一名角色。摸牌阶段的代码从 `finishJudgePhaseAndContinue` 抽出为 `runDrawPhase`，两条路径共用同一份实现。
  - **英略**：两项各限一次（按 `currentPhaseKey`，额外出牌阶段会重新计数）。①令目标失去 1 点体力并挂 `yinglueDrawBonus`，在 `drawForTurn` 结算后清除；②令目标摸两张并挂 `yinglueDiscardPenalty`，由 `getHandLimit` 扣减、在该角色回合收尾清除。
  - **盟势**：结束阶段选两名其他角色，X 为两者体力差：自己失去 X → 体力较少者回复 X（不超过上限）→ 体力较多者失去 X；随后置 `mengshiActive`，`finishTurnTail` 在每回合结束时检查两名「盟势」角色是否存活，存活则摸一张并回复 1 点，任一死亡即终止。
  - **凌人**：使用【杀】或伤害类锦囊（决斗/南蛮/万箭/火攻）指定目标后，按「基本牌 / 锦囊牌 / 装备牌」分三次询问是否存在于该目标手牌区（`caoying_lingren_1/2/3`）。猜对 ≥1 项把 `lingrenBonusCardId + lingrenBonusTargetIndex` 交给伤害管线，≥2 项摸两张，三项则把 `caocao_jianxiong`、`caoying_xingshang` 加入 `acquiredSkills`，在自己下个回合开始时由 `expireLingrenSkills` 移除。
  - **伏间**：锁定技，结束阶段随机观看一名其他角色的 X 张手牌（X 为全场手牌数最小者的手牌数），写入 `revealedCardIds` 供界面展示。
  - **行殇**：其他角色死亡结算时询问是否获得其所有牌（手牌 / 装备区 / 判定区）。
  - **樵拾**：改为「每个结束阶段」（含自己回合）都可发动；双方各摸一张后若手牌数与当前回合角色不相等，`qiaoshiDisabledRound` 记本轮，本轮不再询问。
  - **燕语**：门槛从「本阶段重铸过两张【杀】」改为「本阶段失去过至少两张【杀】」。计数统一由 `noteYanyuSlashLost` 记录，接入三处失去路径：重铸本身、弃牌阶段弃置、使用【杀】进入弃牌堆。
  - **品第**：目标改为任意角色（含自己）；限制拆成「每种类别的牌每回合一次」与「每名角色每阶段一次」（`pindiTargetPhaseKeys` 记 `阶段键:下标`）；X 仍为本回合发动次数；目标已受伤时未横置则横置自己、已横置则重置自己（`applyPindiChain`）。
- AI 接线：`local-ai.ts` 为英略两项补了 `offer`（①优先压残血敌人，②手牌少时给自己补两张）；`ai-skill-option.ts` 为独断（判定区有延时锦囊则跳判定、手牌超标则跳弃牌）与凌人三次猜测（按手牌数押基本牌/锦囊牌，装备牌押无）补了分支；`ai-respond-branches.ts` 为盟势的选人补了「残血队友 + 满血敌人、X 不小于自身体力则放弃」。
- 已并入检查：`_checks-skills-4.ts` 新增「乱斗池第四批」10 组断言——独断的询问/摸牌/交换/计划与边界插桩、英略两项与重复限制、盟势调平与限定技、凌人三项猜测/加伤/摸牌/临时技能与加伤只对猜测目标生效、界夏侯氏樵拾的本轮失效与燕语的两张门槛、界陈群品第的选自己/每阶段每人一次/每类别一次/横置与重置。
- 验证：`npx tsc -b` 通过；`npm run check` 全部通过；`npm run check:selfplay:fast` games=20 failures=0 rejected=0 hashAgg=576267c4f61d67f3（该 20 局未抽到新武将，另用固定布阵冒烟自对弈验证 5 局无卡死）。
\n
### 第三十二批（2026-11-25）：乱斗池第五批——星张郃 / 星张辽 / 张星彩 + 4 名武将改写

#### F-031 乱斗池第五批：3 名新武将、4 名武将技能重写、刘禅更名与邓芝 3 上限（P2，已实现）

- 文本依据：作者 2026-11-25 给出的第五批乱斗池调整清单（含「乘势」定义：多分支效果中同时满足每个分支的触发条件时才触发）。
- 新增武将（均已进 `BRAWL_POOL_IDS`、`GENERAL_ROLES`、`POSITION_ROLE_BY_ID`、`GENERAL_ARCHETYPE_LIST`、`GENERAL_IMAGE`）：
  - `zhanghe_xing` 星张郃（4 血，知略）
  - `zhangliao_xing` 星张辽（4 血，威风）
  - `zhangxingcai` 张星彩（3 血，甚贤 / 枪舞）
- 技能实现集中在新增的 `client/src/engine/game-actions/brawl5-skills.ts`：
  - **知略**：两项各限一次（按 `zhiluePhaseKey / zhilueUsed` 记阶段）。移动项先选场上装备/判定牌、再选获得方（`fieldMoveLegal` 校验同槽位与同名延时锦囊）；视为【杀】项摸一张后走 `useVirtualSlash`，不计次数与距离。同阶段第二次发动后 `handLimitDelta +1` 并失去 1 点体力（`noteZhilueActivation`）。
  - **威风**：转换技。使用伤害牌（【杀】或决斗/南蛮/万箭/火攻）指定目标后询问；阳面给所选目标挂 `weifengBonus = 施加者下标`，伤害管线在该目标下次受伤时 +1 并清除，施加者自己下个回合开始时由 `turn-start-phase` 统一清除；阴面随机获得一名目标角色的一张牌。
  - **甚贤**：锁定技，任何角色的基本牌因弃置进入弃牌堆后，张星彩按基本牌张数摸牌（`triggerZhangxingcaiShenxian`，接入弃牌阶段与弃置结算）。
  - **枪舞**：弃一张手牌或牌堆顶一张并记录点数直到本阶段结束。点数 ≤ 记录值的【杀】无距离限制且不可被响应；≥ 记录值的【杀】不计次数；两者同时满足（即点数相等）触发「乘势」+1 伤害（`qiangwuBonusCardId` 交给伤害管线，每张【杀】只加一次）。
- 改写武将：
  - **SP马超**：追击改为「与体力 ≤ 你的角色距离视为 1」＋「使用【杀】指定目标后弃置其所有同花色的牌」（`maybeMachaoSpZhuiji`）；誓仇保留「多选 X 名目标」，新增结算后判定：本张【杀】累计造成伤害 ≥ 已损体力则摸一张（`shichouCardId / shichouDamage`，在 `damage.ts` 累加、`__ljPending` 归零时结算）。
  - **王平**：飞军改为「弃任意张牌 + 选一名其他角色」再按三项条件依次结算（手牌多→获得其一张牌、装备多→弃其一张装备、非上次目标→摸两张），每次发动记录 `feijunPhaseKey / feijunLastTarget`；兵略改为「一次性弃置恰好 X 张同名牌（X 为体力值）后，可对一名其他角色造成 1 点伤害」。旧的分支响应（`wangping_feijun_option`）与旧兵略（按目标累计摸两张）一并删除。
  - **蒯良蒯越**：审时改为「转换技，出牌阶段限一次」，阳面选任意名角色各摸至 5-X 张（X 为所选人数），阴面选任意名角色各弃一张、再对手牌数唯一最多者造成 1 点伤害（`kuailiang_shenshi_choose`）。旧的「阳面交给手牌最多者一张牌并造成伤害 / 阴面受伤后交牌」实现全部移除。
  - **许靖**：博名、恶荐取代誉虚、实荐。博名为结束阶段：若本回合获得过牌，展示手牌并与上次展示的牌名比对出相同张数 X，令至多 X 名角色各摸一张；恰好令 X 名角色摸牌时可用一张手牌（走真实用牌路径）。恶荐为使用锦囊结算后令一名目标角色随机获得一张黑桃牌，并把牌 id 记进 `ejianCardIds`；`sweepXujingEjianLoss` 在用牌后与弃牌后扫描，失去最后一张时该角色失去 1 点体力、许靖摸一张。旧的誉虚 / 实荐触发、确认结算与 AI 分支全部删除。
- 其它改动：刘禅更名界刘禅（`liushan → liushan_jie`、`liushan_xangle → liushan_jie_xiangle`、`liushan_fangquan → liushan_jie_fangquan`）；邓芝体力上限改为 3。
- 顺带修掉的引擎缺陷：斗地主 / 欢乐成双开局时若场上有「游戏开始时」技能（如界卧龙诸葛【藏拙】）在询问，`setupLandlordPlay` / `setupPairPlay` 会跳过 `runTurnStart`，队列清空后没有任何路径补跑，回合永久停在 TURN_START（地主【跋扈】不摸牌）。新增 `GameState.turnStartResume` 标记，并在 `resumeStalledTurn` 增加 TURN_START 分支补跑准备阶段；斗地主检查的 `settleAll` 同步按真实调度调用 `resumeStalledTurn`。
- AI 接线：`local-ai.ts` 为知略（视为【杀】/ 移动敌人装备）、枪舞、审时（阳补牌、阴弃牌+直伤）补了 `offer`；`ai-respond-branches.ts` 为威风（阳必确认、阴挑有牌的敌人）、博名（自己 + 手牌少的队友）、恶荐、兵略、审时、知略（选牌优先搬敌人最值钱的装备，视为【杀】打最脆的敌人）补了分支。
- 已并入检查：`_checks-skills-4.ts` 新增「乱斗池第五批」10 组断言；并把旧的审时断言改写为新文本口径（阳面摸至 5-X、阴面各弃一张后打唯一最多者、同阶段只能发动一次）。
- 验证：`npx tsc -b` 通过；`npm run check` 全部通过；`npm run check:regression` 通过；`npm run check:selfplay:fast` games=20 failures=0 rejected=0 hashAgg=da154953fb45c3f6；另用固定布阵冒烟自对弈 4 局无卡死，日志可观测到知略 / 威风 / 甚贤 / 枪舞 / 追击 / 誓仇 / 飞军 / 兵略 / 博名 / 恶荐全部触发。

### 第三十三批（2026-11-25）：自对弈复盘——决策点录制补齐候选排序分

#### F-032 决策点录制只给被选中的候选写 `final`，复盘把计划加成翻盘全报成假冲突（P1，已修复）

- 文本依据：`scripts/audit/screen.mjs` 的 `conflict` 判定为
  `other.score > chosen.score && other.final < chosen.final`；`ai-audit.ts` 的 `isInteresting`
  用同一口径。两处都把 `final` 当作「全部候选都有的排序分」。
- 修复前现象：`npm run selfplay:review -- --from=9100 --count=4` 报「失误：无」，但同一批
  对局录制后筛选出 49 条 `conflict` 嫌疑。逐条核对发现 `other.final` 全是 `undefined`，
  在比较里退化成 0，于是**任何原始分更高的候选都会被判成冲突**——嫌疑簇是录制的伪影，
  不是 AI 决策错。
- 只读探针：8 局录制（`node scripts/audit/pipeline.mjs run --games 8 --seed 9100`，
  486 条出牌决策）里 `withNonChosenFinal = 0`、`missingFinalAny = 49`，
  即非选中候选**没有一条**带 `final`。
- 根因：`local-ai.ts` 组装 `endDecision` 的候选表时写成
  `final: record.ruleId === option.key ? Math.round(final) : undefined`，
  只给最终执行的那条候选赋值；PASS 分支更是整表都用没有 `final` 的 `candidateRecords`。
  同一文件的 `lastPlayTrace` 已经通过 `finalByCandidate.get(candidate)` 给全部候选赋值，
  两处口径不一致。
- 改动位置：`client/src/engine/local-ai.ts` 出牌决策的 `endDecision` 调用点——新增
  `finalRecords`（按 `candidates` 下标回查 `finalByCandidate`，避免同名候选
  `equip_weapon` 互相覆盖），执行分支与 PASS 分支都改用它。只改录制，不影响决策。
- 断言：`checks/engine/_audit-checks.ts`「未选中候选也带排序分」。修复前
  `带 final 的决策 0/40` 失败；修复后通过。
- 验证：`npm run check` 通过（`_audit-checks.ts` 全绿，含「空补丁对行为零影响」
  「同种子重放一致」）；`npm run check:regression` 通过。

### 第三十四批（2026-11-25）：乱斗池调整——小乔 / 法正 换界版、甚贤与竭缘口径修正、界全琮 3 上限

#### F-033 乱斗池名单与四名武将的技能口径调整（P2，已实现）

- 乱斗池只收界版：原表同时收了 `xiaoqiao` / `fazheng` 与 `xiaoqiao_jie` / `fazheng_jie`，
  但 `BRAWL_POOL_IDS` 里只有界版（池 277 条 vs 表 280 条）。删掉 `xiaoqiao` / `fazheng` 两条，
  连带删除已移出池的 `wenpin`（`wenpin_jing` 已有 `控制/控制距离` 主分类），表与池同为 277 条。
  `_archetypes-check.ts` 的 `EXPECTED`（辅助 49→47、防御 26→25）、条数与主分类指纹
  （`ff55a4b0`→`28fa68ca`）同步更新。
- 甚贤（张星彩）：文本是「有角色的基本牌因弃置进入弃牌堆后，你摸一张牌」，实现却按同批基本牌
  张数摸牌。改为只要该批弃置里有基本牌就摸 1 张，与「一批只结算一次」对齐。
- 竭缘（灵雎）按作者新文本重写：去掉「目标体力不小于你」的限制；造成伤害时用黑色、受到伤害时
  用红色，各可选①获得牌堆中一张同色牌②弃一张同色牌令伤害 +1 / -1。
  新增「背水」项：删除另一个时机的效果并永久修改此技能（获得两张、伤害 ±2），
  `GeneralInstance.jieyuanMode` 记录 `'atk'` / `'def'`，被删除的时机不再进入询问。
  实现改为 `options` 驱动（`gain` / `discard` / `beishui` / `decline`），
  伤害数值由 `PendingContext.jieyuanDelta` 传递给选牌结算；AI 分支优先弃牌修正、无牌则摸牌，
  不选背水（永久砍掉一半技能，收益不稳定）。
- 界全琮：体力上限 4 → 3。
- 断言：`checks/engine/_checks-skills-3.ts` 竭缘改为 `discard` 选项，并新增 6 条
  （背水选项存在、背水后只留受伤时机、另一时机不再询问、弃牌 -2、摸两张、伤害照常结算）；
  `_checks-skills-4.ts` 甚贤改为「同批两张基本牌只摸一张」。
- 验证：`npx tsc -b` 通过；`npm run check` 全部通过；`npm run check:regression` 通过；
  `npm run check:selfplay:fast` 通过。

### 第三十五批（2026-11-25）：文聘镇卫统一为距离光环、两个版本各归其池

#### F-034 文聘的【镇卫】被写成文聘-竞的【御守】，池里也用错了版本（P1，已修复）

- 作者口径：经典 / 平衡 / 平衡扩展池用 `wenpin`（镇卫＝锁定技，对方角色计算与己方其他角色的
  距离时始终+1）；乱斗池不收 `wenpin`，只有 `wenpin_jing`（镇卫 + 御守）。
- 修复前是反的：`wenpin` 的 `wenpin_zhenwei` 写的是【御守】的转移/无效文本，实现里还挂着一整套
  「暂停用牌 → 询问 → 转移目标或令其无效 → 回合结束归还」的镇卫流程；`wenpin_jing` 另立
  `wenpin_jing_zhenwei` 做距离光环并登记进 `SEPARATE_BASE_SKILL_IDS`；池里
  classic2013 / balance / balance_ext 放的是 `wenpin_jing`，`wenpin` 一条池都没有。
- 改动：
  1. `wenpin` 的 `wenpin_zhenwei` 改为锁定技距离光环；`wenpin_jing` 复用同一个 id，只保留
     独立的【御守】`wenpin_jing_yushou`；`SEPARATE_BASE_SKILL_IDS` 删掉 `wenpin_jing_zhenwei`。
  2. 距离光环判定（`game-state.ts` 的 `getAttackRange`）改查 `wenpin_zhenwei`，两名文聘都生效。
  3. 删除镇卫的转移/无效实现：`game-actions/index.ts` 的 `zhenweiOwnerFor` / `maybeZhenweiDefer` /
     `resumeZhenwei` / `settleZhenweiResumeFailure` / `resumeZhenweiDecline` 及其在
     `dispatchCardUse`（含 `__zhenweiResume`）与选牌响应里的分支、`options.ts` 的选项分支与
     deps、`ai-skill-option.ts` 的 AI 选择、`turn-finish.ts` 的回合结束归还、
     `PendingContext.zhenwei*` 与 `GeneralInstance.zhenweiRegain`。【御守】有自己的实现
     （`brawl2-skills.ts`），不受影响。
  4. 池：`CLASSIC_POOL_IDS` / `BALANCE_POOL_IDS` / `BALANCE_EXT_POOL_IDS` 里的 `wenpin_jing`
     换成 `wenpin`，乱斗池保持 `wenpin_jing`。
- 断言：`_checks-skills-1.ts` 新增「文聘镇卫是距离光环」「文聘-竞与文聘共用镇卫定义，另带御守」
  「经典/平衡/平衡扩展池用文聘，乱斗池只用文聘-竞」；原转移流程的 5 条断言改为
  「镇卫不再询问转移/无效」+ 两版距离光环都 +1。
- 验证：`npx tsc -b` 通过；`npm run check` 全部通过；`npm run check:regression` 通过；
  `npm run check:selfplay:fast` games=20 failures=0 rejected=0 hashAgg=426f962bd889a5db。
  （`docs/audit/inventory.md` 是 2026-11-16 的自动生成快照，文聘两行要等下次 pipeline 重跑才更新。）

### 第三十六批（2026-11-25）：SP许靖、摧破按 X 结算、体力调整、SP赵俨改名、四将移出乱斗池

#### F-035 乱斗池第六批：新增 SP许靖（赏誉 / 才瑕）、摧破改按牌名字数、阳球与吕布-竞体力、赵俨-竞 改名 SP赵俨、四将移出（P1，已实现）

- 新增 `xujing_sp`（SP许靖，3 体力男蜀）：
  - 【赏誉】锁定技，游戏开始时获得一张【杀】并标记，然后交给一名角色；
    ①任何人使用此【杀】造成伤害后，许靖与使用者各摸一张牌；
    ②此【杀】进入弃牌堆后，交给一名本回合未以此法获得过它的角色。
    标记记在 `GameState.shangyuCardId`（牌会在角色间流动，记在武将身上会随交接失效），
    配合 `shangyuRecipients` / `shangyuTurn` 做「本回合未获得过」与换回合清空。
    开局询问是 `SKILL_CHOOSE_TARGET`（`xujing_sp_shangyu_target`），三个模式
    （单机 / 斗地主 / 欢乐成双）都在 `initCangzhuoRecords` 之后调用 `initXujingShangyu`。
    ②「交给谁」在弃牌堆结算路径上自动挑选（自己 → 己方手牌最少者 → 任意手牌最少者），
    不额外压询问：这时机常落在弃牌阶段 / 阵亡弃牌的结算中间，压队列会让回合停在半路
    （同 F-024 的教训）。此取舍只影响「谁拿牌」，不影响触发条件与牌数。
  - 【才瑕】造成或受到伤害后，可摸至多 X 张（X＝游戏人数且至多 5），然后此技能失效直到
    累计使用等量张牌。倒计时记在 `GeneralInstance.caixiaRemaining`，用牌路径每用一张减一；
    没摸到牌（牌堆空）不置倒计时。AI 选摸 2 张。
- 摧破（朱儁）：由「伤害牌 +1 / 否则摸 1 张」改为「伤害牌 +X / 否则摸 X 张」（X＝此牌牌名字数）。
  加成改为 `cuipoBonus: { cardId, amount }`，伤害结算按牌 id 匹配并加 `amount`，
  同一张牌对多个目标都生效，牌结算结束（`dispatchCardUse` 末尾）才清除。
- 阳球 `yangqiu` 体力上限 3 → 4；吕布-竞 `lvbu_jing` 体力上限 4 → 5。
- 赵俨-竞 改名 SP赵俨：武将 id `zhaoyan_jing` → `zhaoyan_sp`，技能 id 一并改为
  `zhaoyan_sp_funing` / `zhaoyan_sp_bingji`（`skillForm` 按武将 id 判定形态，只改武将 id
  会让 `hasSkillById` 全部失配），同步 `_variant-check` 登记表、图片映射、抓将 / 布阵定位、
  主动技按钮、AI 决策分支与流派表注释；旧 id 与旧技能 id 不再存在。
- 乱斗池移出李通 / 丁奉 / 界曹彰 / 张曼成（**技能实现与定义保留**，其它池照旧可用）；
  流派表、`_archetypes-check.ts`（条数 277 → 274、辅助 47 → 48、菜刀 54 → 50、指纹
  `28fa68ca` → `8f42a334`）、`docs/乱斗版武将名单.md`（274 个）与池内分组计数一并更新。
- 断言：`_checks-skills-4.ts` 新增 21 条（SP许靖定义与池、SP赵俨改名、阳球 / 吕布-竞体力、
  摧破按 X、赏誉开局与①②、才瑕询问 / 倒计时 / 恢复、斗地主开局询问可清空）；
  摧破原 2 条改写为按牌名字数断言（新增【决斗】+2）。
- 验证：`npx tsc -b` 通过；`npm run check` 全部通过；`npm run check:regression` 退出码 0；
  `npm run check:selfplay:fast` games=20 failures=0 rejected=0 hashAgg=426f962bd889a5db；
  另用固定阵容（SP许靖 / 朱儁 / 阳球 vs 闪孙坚 / 曹爽 / 谋祝融，seed 9101~9103）跑完整自对弈，
  均正常结束，赏誉在真实对局中触发 4~7 次、才瑕 2 次，无卡死。
  （`docs/audit/inventory.md` 仍是 2026-11-16 的自动生成快照，需下次 pipeline 重跑刷新。）

### 第三十七批（2026-11-26）：新增羊徽瑜（弘仪 / 劝封）、奋剑补「不计次数」、董承 4 体力

#### F-036 羊徽瑜缺失与【奋剑】漏了 noLimit、董承体力上限错记（P1，已实现）

- 新增 `yanghuiyu`（羊徽瑜，3 体力女，本仓库无「晋」势力，按晋系归魏）：
  - 【弘仪】出牌阶段限一次，选择一名其他角色，直到**施加者的下个回合开始**，其造成伤害时
    进行一次判定：红色受伤角色摸一张牌；黑色此伤害 -1。
    标记打在「造成伤害的角色」身上（`GeneralInstance.hongyiOwnerIndex` / `hongyiOwnerTurn`），
    到期点在 `runTurnStart`（`clearHongyiMarksOf`）而不是目标身上——效果跟着施加者走，
    所以施加者死亡或通过劝封①失去【弘仪】时标记即时作废（伤害钩子里的 `hongyiOwnerActive`）。
    伤害时机的判定放在 `dealDamage` 的防具修正之后、防止类技能之前；判定由 `judge.ts` 的
    `hongyi` 分支回灌（红色摸牌后原伤害照常结算，黑色把伤害减到 `max(0, amount-1)`），
    因此【鬼才】/【缓释】改判同样能介入，且同一段伤害只判定一次（`staticApplied` 记 `hongyi`）。
  - 【劝封】限定技，①② 共用一次发动：
    ①其他角色死亡后，失去【弘仪】并获得其武将牌上（已失去的技能除外）的全部技能，
    加 1 点体力上限并回复 1 点体力。放在 `handleDeath` 里与托孤同层**自动结算**——
    死亡结算期间压待响应会让回合停在 TURN_END 无人推进（F-024 的教训）。
    取舍：自动发动只影响「是否保留弘仪」，不影响技能与体力上限的收益。
    ②濒死时加 2 点体力上限并回复 4 点体力，在 `enterDyingState` 末尾入队（与涅槃同位置，
    成为本次濒死的第一问）；救活后清掉其余救援询问，并按「受伤被救」口径触发受伤类技能；
    回复后仍在 0 以下时保留其他人的救援询问，不会空耗限定技后直接判死。
- 实现注意：弘仪的判定入口按既有 `initXxx` 口径**注入**（`damage.ts` 的 `initDamageJudge`），
  而不是从 `damage.ts` 反向 `import './judge'`。`judge.ts` 本来就依赖 `damage.ts` 的
  `dealDamage`，反向引用会成环，esbuild 打成 CJS 后响应表可能在 `index.ts` 完成前求值，
  `_checks-pointpick` 会直接报 `TypeError: Cannot convert undefined or null to object`。
- 【奋剑】（族陈泰）：卡面写的是「不计入次数限制的【杀】」，实现调 `useVirtualSlash` 时漏了
  `noLimit: true`，导致这一刀占用本回合出杀次数。补齐后攻击范围比较、目标切换弃牌、
  命中后本回合攻击范围 -1（`fenjianRangePenalty`，下限 0、回合开始清零）均保持原行为。
- 董承 `dongcheng` 体力上限 3 → 4。
- 池与配套表：`BRAWL_POOL_IDS` 274 → 275（防御 / 团队保护），流派表 274 → 275
  （防御 25 → 26、指纹 `8f42a334` → `8b8ba804`），`GENERAL_ROLES` / `POSITION_ROLE_BY_ID`
  / 主动技按钮 / AI 出价 / 原画映射（`yanghuiyu.webp`）/ `docs/乱斗版武将名单.md`（275 个）同步。
- 断言：`_checks-skills-4.ts` 新增 23 条（羊徽瑜定义与池、董承体力、弘仪标记与限一次、
  黑色 -1、红色摸一张且伤害不减、标记到期、劝封①失去弘仪 / 获得技能 / 体力上限与回复 /
  限定技标记、劝封②窗口 / 体力上限+2 / 回复4点 / 清救援询问、奋剑不计次数）。

### 第三十八批（2026-11-26）：原画统一 webp、补齐未接线的映射

#### F-037 原画格式混用、两条映射指向不存在的文件、四张已入库原画未接线（P2，已修复）

- 现状：`client/public/generals` 里 24 个 png、8 个 jpg、4 个 jpeg 与 267 个 webp 混放（303 个文件、27MB）。
  格式混用本身不报错——浏览器按扩展名解码，`build-standalone.mjs` 还按文件头猜 MIME——所以长期没人发现。
  真正的问题是映射：逐条核对 `GENERAL_IMAGE` 与磁盘文件后，`liushan_jie` 指向的 `liushan_jie.webp`
  在 jpg→webp 那次改名（3dbad8a）后就不存在了，界刘禅一直没图；`zhenji_jie` 同样指向已删除的
  `zhenji_jie.webp`（新原画以 png 补入，转换后恢复）。另有 `lvmeng_mou` / `chunyuqiong_mou` /
  `zhoufei_jie` 三张原画已在库却从未登记映射，`xiaoqiao_jie` 仍与标小乔共用一张图。
- 处理：36 张 png/jpg/jpeg 逐张转 webp（Pillow；PNG 源按 q=96、已压过的 JPEG 源按 q=78~92 自动挑
  「体积不劣于原图」的最高质量），转换后回读逐像素比对，PSNR 33~44 dB；源图删除，目录 27MB → 17MB，
  303 个文件全部 webp。
- 映射：30 条路径改 `.webp`；`liushan_jie` 改指 `liushan.webp`（界刘禅的实际原画文件名）；
  `xiaoqiao_jie` 改用专属原画 `xiaoqiao_jie.webp`；补 `lvmeng_mou` / `chunyuqiong_mou` /
  `zhoufei_jie` 三条映射。
- 断言：新增 `checks/repo/_images-check.ts`（映射全部以 `.webp` 结尾、目标文件都存在、目录内只有 webp），
  接入 `npm run check`；`_checks-skills-4.ts` 的羊徽瑜原画断言同步改为 `.webp`。
  这类断言挡的正是「映射指向不存在的文件」——没有它，界刘禅这种缺图只能靠肉眼发现。
- 遗留：`wangyuanji.webp`（王元姬尚未实现）、`xiahoushi.webp`（与 `xiahoushi_jie.webp` 重复的旧图）
  仍是无引用文件，保留备查。

### 第三十九批（2026-11-26）：新增王元姬（识预 / 率俭）、SP赵云体力、三陈与戮连改写

#### F-038 王元姬缺失与【三陈】“视为未发动”实现偏差（P1，已实现）

- 新增 `wangyuanji`（王元姬，3 体力女，本仓库无「晋」势力，按晋系归魏）：
  - 【识预】每轮限一次，其他角色的回合开始时猜测其本回合使用的牌的类别；本回合结束时获得其 X 张牌、
    防止其本轮下一次对你造成的伤害（X 为猜对的类别数），然后双方各对对方造成猜错次数点伤害；
    若均猜对，本轮次数上限+1。
    猜测口径：三项类别（基本 / 锦囊 / 装备）逐项问“会 / 不会”，与凌人同一套三段询问；
    “猜错次数”= 三项里猜错的项数（3 − 猜对项数）。
    取牌由王元姬**盲选**（作者口径）：手牌对她不可见，所以只给“第 N 张（未知）”的位置选项，
    顺序先打乱，逐张取满猜对张数；手牌取空后剩下的从装备区补（装备区本来就公开）。
    取牌询问在 TURN_END 阶段，结算完必须由注入的 `advanceTurnGuarded` 接回，否则回合停住（F-024 的教训）。
    防止伤害的标记（`shiyuGuardOwner` / `shiyuGuardRound`）在互伤**之前**挂上（作者口径：卡面顺序就是
    先获得牌并防止、再各造成伤害），所以这一次对方的猜错伤害同样被防止、标记当场用掉；
    伤害钩子内联在 `damage.ts`（按轮次校验后归零并清除），不从 `brawl8-skills` 反向导入，
    避免与 `dealDamage` 成环（F-036 的教训）。
  - 【率俭】回合开始时或结束时各一次：选区域（手牌 / 装备），令该区域牌数为全场最多的角色
    弃置至“不再严格多于其他人”，然后令一名角色摸等量张牌（手牌区）/ 回复等量点体力（装备区）。
    取舍：「不为全场最多」按“不再严格大于其他人”实现——并列最多即弃不动、也不再发奖励；
    若按严格小于实现，4 张对其他人各 1 张会被一路弃空，强度明显偏离卡面意图。
    结束阶段那条是三步询问链（区域 → 目标 → 受益者），最后一步由 index.ts 注入的
    `advanceTurnGuarded` 接回收尾；准备阶段那条由 `continueFromPrepPhase` 接回。
- SP 赵云 `zhaoyun_sp` 体力上限 2 → 4。
- 【三陈】（杜预）：文本是“本技能视为未发动”，实现却给了“本阶段次数上限+1”（`sanchenBonus`）。
  改为把这次发动退回去（`sanchenUsed - 1`、`sanchenBonus = 0`），本阶段仍把该目标记入
  `sanchenForbidden`；AI 报价同步改为“本阶段已发动过就不再报价”。
- 【戮连】（势孙綝）：按新文本重述为“使用手牌中某种类别的最后一张牌结算完成后”+「乘势」，
  实现本来就是这么判的（`!general.hand.some(c => c.category === card.category)` + 两项都满足才直伤），
  本次只改文本与注释，未改结算。
  乘势是共用关键词：多分支效果里**每个分支的触发条件都满足**时触发该效果。张星彩【枪舞】同理
  （点数≤弃置牌 → 无距离且不可响应；≥ → 不计次数；两者同时满足，即点数相同 → 伤害+1）。
  两处各补了一条“只满足一支时不触发乘势”的断言。
- 池与配套表：`BRAWL_POOL_IDS` 275 → 276，流派表 275 → 276（控制 41 → 42、指纹
  `8b8ba804` → `33fed403`），`GENERAL_ROLES` / `POSITION_ROLE_BY_ID`（控制）/ 原画映射
  （`wangyuanji.webp`，本轮之前已在库但未接线）/ `docs/乱斗版武将名单.md`（276 个）同步。
- 断言：`_checks-skills-4.ts` 新增 20 条（王元姬定义与池、SP赵云体力、三陈/戮连文本、
  识预三段询问与猜测记录、盲选只给位置、逐张取牌、防止标记先于互伤、防止只挡一次、
  均猜对上限+1、率俭区域选项、弃至不再最多、受益者摸牌、三陈视为未发动可再发动 + 禁选目标、
  枪舞两支全满才加伤）；`_checks-skills-1.ts` 的戮连补 2 条（只满足一支只结算一支、不触发乘势）。
- 验证：`npx tsc -b` 通过；`npm run check` 全部通过；`npm run check:regression` 通过；
  `npm run check:selfplay:fast` games=20 failures=0 rejected=0 hashAgg=426f962bd889a5db；
  固定阵容实战（3 个种子 × 王元姬在暖/冷两侧）6/6 正常收尾，识预触发 9~15 次、率俭 12~28 次。

### 第四十批（2026-11-26）：关银屏体力上限/初始体力、马谡升级为界马谡并重做散谣

#### F-039 关银屏体力与【散谣】口径（P2，已实现）

- 关银屏 `guanyinping`：体力上限 3 → 4，初始体力 3（`maxHp: 4, startingHp: 3`）。
  `startingHp` 与界孙坚 / 星董卓 / 神甘宁同口径，由 `createGeneralInstance` 落到初始 `hp`。
- 马谡升级为界马谡：武将 id `masu` → `masu_jie`，旧 id 不再存在；技能 id 保留 `masu_sanyao` /
  `masu_zhiman`（基武将已移出池，没有需要共用的基定义，改动面最小）。
- 【散谣】重做为「出牌阶段限一次，你可以弃置任意张牌，对等量名除你以外全场体力值最大的角色
  各造成1点伤害」：
  - 目标候选 = 存活的其他角色中，体力值等于「其他角色中的最高体力值」的那些人（作者口径：
    “除你以外全场体力值最大”只看其他角色，自己打成最高也不影响候选）。
  - 弃置张数与目标数必须相等：先按候选数截断弃置张数（避免白弃），候选多于弃置张数时由玩家
    从中挑选等量名（`masu_sanyao_target`，多选）；候选不多于弃置张数时直接对全部候选造成伤害。
  - 伤害逐目标走 `dealDamage`，因此【制蛮】照常对每个目标分别询问（防止伤害换一张牌）。
- 流派：界马谡由「控制/减少手牌」改为「直伤/技能直伤」（与 `docs/乱斗版武将名单.md` 的原口径一致），
  流派表控制 42 → 41、直伤 33 → 34，指纹 `33fed403` → `b717e893`；定位表沿用 `control`。
- 配套：`BRAWL_POOL_IDS` 条目、嘲讽表、主动技按钮（`masu_jie` → 散谣）、原画映射
  （`masu_jie` → `masu.webp`）、AI 报价（按「除自己以外最高体力」的敌人数量决定弃牌张数）
  与目标选择分支、名单文档（马谡 → 界马谡）。
- 断言：`_checks-skills-4.ts` 新增 11 条（关银屏 4/3 与初始体力、界马谡改名与旧 id 消失、
  散谣文本、弃任意张发动与弃置张数、两名最高体力角色各受 1 点、出牌阶段限一次、
  候选多于弃置张数时询问选目标、候选只含最高体力者、只对所选目标造成伤害）。
- 验证：`npx tsc -b` 通过；`npm run check` 全部通过；`npm run check:regression` 通过；
  `npm run check:selfplay:fast` games=20 failures=0 rejected=0 hashAgg=426f962bd889a5db；
  固定阵容实战（2 种子 × 界马谡/关银屏分在暖/冷两侧）4/4 正常结束，散谣 0~2 次、制蛮 6~17 次。

#### F-040 自对弈复盘：AOE 斩杀保底误判与捷思清空手牌（P1，已修复）

来源：乱斗池 `selfplay:review --trace`，seed 4002 / 4003 的逐动作轨迹。

- **AOE 斩杀保底**：`local-ai.ts` 的 `aoeEstimate` 用 `killEndsGame(index)` 判断「这一发结束对局」，
  但没有校验目标体力与免疫。任何满血敌方主帅都会被当成可斩杀，万箭 / 南蛮直接获得
  `gain=120、strategic=60` 的保底分。seed 4003 step 42：敌方主帅 3 血、己方两名队友没有闪，
  万箭仍以 248 分（装备 99）入选；实际结算打伤两名队友、换两名敌人各 1 点。
  修复：`wins` 同时要求 `g.hp <= 1` 且 `!aoeImmune(state, g, kind, card)`；修复后同一决策
  万箭回落到 68 分，与防具同分，不再带「收局」加分。
- **捷思清空手牌**：`local-ai.ts` 只要 `jsUsed < jsLimit` 就报价捷思，不检查手牌是否够付弃牌。
  字样数为 X 时发动会先拿 1 张、再弃 X 张；手牌 ≤ X 时把刚拿到的牌也弃掉，净丢全部手牌。
  seed 4002 step 199-204：钟毓用【闪】【桃】【雷杀】换了一张立即被弃的牌，随后空手连发 5 次。
  修复：仅当 `hand.length >= jsWant` 时才报价；同一局复跑捷思发动 0 次。
- 断言：`_checks-ai.ts` 新增「满血敌方主帅不触发 AOE 斩杀保底」「手牌少于捷思字数时不发动」
  与「手牌足够时才报价捷思」；前者在修复前会拿到 `arrows` 候选。
- 验证：`npx tsc -b` 通过；`_checks-ai.ts` 除既有的「无属性伤害时铁索先重铸」外全部通过
  （该失败来自工作区未提交的铁索重铸降分改动，与本条无关）；`check:regression` 退出码 0；
  `check:selfplay:fast`（乱斗池）20 局 failures=0 rejected=0；乱斗池同种子配对复跑
  seed 4000-4003 胜负不变（cool 3-1），步数 361→270、291→232、145→331。

#### F-041 探乱拿超出额度的【杀】/【酒】被引擎拒绝（P2，已修复）

来源：乱斗池重排后 `check:selfplay:fast` 的 seed 1013（SP祝融 `zhurong_sp` 进入该局）。

- **症状**：AI 在同一个出牌阶段用【酒】+【杀】打完额度后，又把本回合弃置的一张【杀】用
  【探乱】拿出来再打一次，引擎以「每回合最多使用 1 张【杀】」整张拒绝；修掉出杀额度后同一处
  换成【酒】，仍被「本回合已饮过酒」拒绝。
- **原因**：`local-ai.ts` 的探乱报价只筛「本回合弃置、未被探乱用过、不是【无懈可击】」，
  不管牌本身还能不能用。探乱拿出来的牌最终走 `handleBasicCard` 结算，出杀额度、【闪】不可
  主动使用、【酒】每回合一次、【桃】满血不可用这些限制都在那一层。
- **修复**：候选改为按引擎同一套合法性过滤 —— 出杀额度用尽时的【杀】跳过（同时要求攻击范围内
  有敌人，避免无目标时把【杀】打向自己）、【闪】跳过、【酒】在本回合已饮过时跳过（酒池除外）、
  满血时的【桃】跳过。
- **验证**：`seed 1013` 复现脚本 rejected 2 → 0（步数 273 → 262）；`check:selfplay:fast`
  games=20 failures=0 rejected=0 hashAgg=c6ce62a6c862d3da；`npx tsc -b` 通过。

#### F-042 飞军的次数口径不一致导致 AI 重复发动被拒（P2，已修复）

来源：乱斗池重排后 `check:selfplay:fast` 的 seed 1007（王平进入该局）。

- **症状**：同一出牌阶段 AI 第二次报价【飞军】，引擎以「本阶段已发动过【飞军】」整张拒绝。
- **原因**：引擎按 `feijunPhaseKey`（`currentPhaseKey`，带出牌阶段实例序号）记录次数，
  AI 却只看 `skillsUsedThisTurn`；引擎发动时不写后者，AI 便以为还能再发动一次。
- **修复**：`local-ai.ts` 的飞军报价改为 `active.feijunPhaseKey !== currentPhaseKey(state)`，
  与引擎同一口径（额外的一个出牌阶段可以再用一次）。
- **验证**：seed 1007 复跑 rejected 1 → 0；`check:selfplay:fast` games=20 failures=0 rejected=0。

#### F-043 谋弈盲选只数手牌，缺收益估值与对手建模（P2，已修复）

来源：谋马超铁骑重做后的人工复盘 —— 旧实现只看「对方有装备或手牌 ≥2 就选直取」，
与对方手里的牌值、自己缺不缺牌、对方会不会挡都不相干。

- **问题**：谋弈是同选落空、异选生效的同时二选一，收益完全取决于对方的取舍。
  旧规则既不看对方亮过什么牌（连弩、桃这类被偷就完蛋的牌），也不看自己摸两张值多少，
  目标方更是直接复读同一套判断，等于双方各赌一次硬币。
- **修复**：`ai-skill-option.ts` 新增 `decideMouyi`，两边按各自的信息集算期望：
  - 收益估值：`mouyiStealWorth` 用公开信息估「直取能拿到的最好一张」—— 亮过的牌与装备区按
    实价（连弩单独抬到 100），暗牌按剩余牌池密度取桃/闪/杀/无懈/酒的至少一张概率折算，
    残血角色再加 15%；`mouyiDrawWorth` 估摸两张的价值（80 起步，空手 +35、一张 +20、
    六张以上 -10，残血 +25、2 血 +10）。
  - 发起方：`mouyiBlockGain = 1/(1+e^(-(偷牌值-摸牌值)/15))`，即对方「选直取来挡」的概率，
    再取 `偷牌值*(1-挡概率)` 与 `摸牌值*挡概率` 的较大者 —— 对方亮出【桃】时改摸两张，
    自己空手而对方没有大牌被偷时改偷牌。
  - 目标方：用发起者的公开视角重算一遍他的取舍（`guessHand` 按敌方视角只认明牌），
    折算成「他选直取的概率」，再按自己的真实手牌算两种失误的期望损失取小者，
    即「他多半会退让，我也退让让他落空」。
  - 两个分支的候选分（`mouyi_gain` / `mouyi_draw`）都写进决策记录，复盘能看到估值来源。
- **断言**：`_checks-skills-1.ts` 新增「对方亮出【桃】时谋马超改选【扰阵疲敌】」
  「被偷的一方看出对方会退让，也选【扰阵疲敌】」「空手的谋马超在对方会挡摸牌时改选
  【直取敌营】」；旧实现在前两条会选【直取敌营】。
- **验证**：`npx tsc -b` 通过；`npm run check` 全绿；`check:selfplay:fast`（乱斗池）
  failures=0 rejected=0。

### 第四十一批（2026-11-27）：shared 包更名 sgsoffline-shared、2013 池按统率三军名单重排

#### F-044 2013 分段混入界小乔、张辽归错组；shared 包仍用旧名 sgs3v3（P2，已实现）

- **文本依据**：作者口径的 2013 统率三军 32 人名单 —— 辅助 5（郭嘉、刘备、小乔、诸葛瑾-竞、司马懿）、
  牌差 7（张辽、黄盖、黄月英、孙权、甄姬、姜维、周瑜）、菜刀 6（张飞、夏侯渊、关羽、吕布、马超、庞德）、
  直伤 2（贾诩、貂蝉）、控制 5（大乔、甘宁、诸葛亮、徐晃-竞、文聘-竞）、防御 4（曹操、夏侯惇、孙策、孙坚）、
  回复 3（华佗、孙尚香、赵云-竞）。
- **修复前现象**：
  - `generals.ts` 的「2013 经典版」分段在【小乔】后紧跟【界小乔】定义，而界小乔只属于乱斗池
    （`BRAWL_POOL_IDS` 被动补牌），分段与将池口径不一致；
  - 张辽同时被放在 2013 分段与 `CLASSIC_POOL_IDS` 的「控制」组，牌差只有 6 人；
  - 牌差组内顺序为 孙权 / 黄月英 / 黄盖…，回复组内顺序为 华佗 / 赵云-竞 / 孙尚香，与名单不符；
  - shared 包名与 175 处 import 仍是 `sgs3v3-shared`，项目名已是 SGSOffline。
- **改动**：
  1. 界小乔定义移入乱斗版「被动补牌」分组（池成员不变，仍在 `BRAWL_POOL_IDS`）；2013 分段辅助组恢复 5 人。
  2. 张辽移到 2013 牌差组首位，控制组剩 5 人；`CLASSIC_POOL_IDS` 同步为
     辅助 5 / 牌差 7 / 菜刀 6 / 直伤 2 / 控制 5 / 防御 4 / 回复 3，组内顺序按名单。
  3. 文聘仍用标 `wenpin`（沿用 F-034 作者口径），乱斗池只用 `wenpin_jing`；检查未改。
  4. `sgs3v3-shared` → `sgsoffline-shared`（import、`shared/package.json`、`client/package.json`、
     `client/tsconfig.json` paths、`client/vite.config.ts` alias、`scripts/audit/skills-inventory.mjs` 与锁文件），
     根包名 `sgs3v3` → `sgsoffline`。旧 localStorage 键（`sgs3v3_pool` / `sgs3v3_deck` / `sgs3v3.resumeMatch.v1`
     与 `LEGACY_PREFIX = 'sgs3v3.'`）保持原样：它们是老浏览器里已存在的值，改名等于放弃迁移。
- **验证**：`npx tsc -b` 通过；`npm run check` 全绿；`selfplay:bug --pool=classic2013` 种子 4000..4119
  共 120 局：卡死 0 / 异常 0 / 超时 0 / 崩溃 0 / 协议 0 / 拒绝 0。
  `check:regression --check` 与 `scripts/baselines/selfplay.json` 不一致，但该基线早于 F-034
  （记录的选将里还有 `wenpin_jing`，失误分类也缺 `negate-backfire` 等现有键），属基线过期，
  与本次改动无关；需要时用 `--write` 重新生成。

### 第四十二批（2026-11-27）：徐晃-竞改名徐晃、伏完-竞改名界伏完

#### F-045 两个「竞」版武将改名后 id / 技能 id 需整体同步（P2，已实现）

- **文本依据**：作者口径 —— 「徐晃-竞」改名为「徐晃」，「伏完-竞」改名为「界伏完」。
- **修复前**：`xuhuang_jing`（4 血，断粮②「对距离 2 的角色无距离限制」）在经典 / 平衡 / 平衡扩展池，
  `fuwan_jing`（4 血，谋溃：摸一 / 弃其一 / 背水）在乱斗池；技能 id 分别为
  `xuhuang_jing_duanliang` / `fuwan_jing_moukui`。改名只改显示名会让池里的旧 id 静默丢失
  （`poolFromIds` 会过滤掉没有定义的 id，将池少人却不报错）。
- **改动**：
  1. 武将 id：`xuhuang_jing` → `xuhuang`（name 徐晃，技能 `xuhuang_duanliang`）；
     `fuwan_jing` → `fuwan_jie`（name 界伏完，技能 `fuwan_jie_moukui`）。将池、定位表、抓将 /
     布阵权重、AI 嘲讽与技能权重、主动技按钮、原画映射同步；原画 `xuhuang_jing.webp` 改名为
     `xuhuang.webp`（界伏完仍沿用 `fuwan.webp`）。
  2. 断粮的分流改为「先按形态确认界版」：`hasSkill(general, 'xuhuang_duanliang')` 按 `skillMatches`
     会同时命中界徐晃，若沿用旧的「先查基 id」写法，界徐晃也会吃到「距离 2 无限制」。
     AI 的断粮报价改为按形态返回真实技能 id —— 此前只对 `xuhuang_jie_duanliang` 报，
     徐晃-竞 的断粮从未被规则 AI 发动过。
  3. `VARIANT_ONLY_SKILL_IDS` 删掉 `xuhuang_jing_duanliang` / `xuhuang_jie_duanliang` /
     `xuhuang_duanliang`：基技能已存在，不再是「变体独有」。
  4. 定位表主分类指纹 `c80f0e75` → `238049d3`（伏完的 id 参与指纹）。
- **断言**：`_checks-skills-1.ts` 新增「徐晃断粮对距离2的角色无距离限制」「徐晃断粮把黑色牌置入
  目标判定区」；`_checks-skills-2.ts` 的「已删除基础徐晃」改为「徐晃持基础断粮，界徐晃持界版断粮」，
  经典 / 平衡池断言随 id 更新。
- **验证**：`npx tsc -b` 通过；`npm run check` 全绿；`selfplay:bug --pool=classic2013` 种子 4200..4319
  共 120 局：卡死 0 / 异常 0 / 超时 0 / 崩溃 0 / 协议 0 / 拒绝 0。乱斗池同批 120 局里 seed 4489
  出现 1 次 `use_skill` 拒绝（「每回合最多使用 1 张【杀】」，该局阵容为界贾诩 / 甘宁-竞 / 星张郃 /
  SP孟获 / 赵俨 / 谋关羽），属「视为使用【杀】」报价与出杀额度的既有分歧，与本次改名无关
  （该路径未改动，也不含徐晃 / 界伏完），未在本批修复。

### 第四十三批（2026-11-27）：荀攸拆分本体/界版、夏侯惇-竞【刚烈】改为自选目标

#### F-046 界荀攸占用了本体 id、刚烈把判定对象写死成伤害来源（P2，已实现）

- **文本依据**：作者口径 —— 平衡池、平衡扩展池只用「荀攸」，乱斗池用「界荀攸」；
  夏侯惇-竞【刚烈】为「当你受到1点伤害后，你可以选择一名其他角色并进行一次判定，
  若结果为：红色，你对其造成1点伤害；黑色，你弃置其一张牌」。同步确认：平衡池 40 人里
  本来就没有荀攸，作者选择「不加平衡版」，只让平衡扩展用本体荀攸。
- **修复前现象**：
  - 唯一一条荀攸是 `id: 'xunyou'`、name「界荀攸」，同时被平衡扩展与乱斗池引用；本体荀攸
    在将池与定位表里都无处安放，「平衡扩展用荀攸」实际仍会拿到界版（奇策+界智愚）。
  - 奇策的卡面文本写成「当【无中生有】【决斗】【过河拆桥】或【顺手牵羊】使用」，
    而 `SKILL_QICE_PICK` 的合法集合是 `VIRTUAL_TRICK_NAMES + 无中生有`（任意普通锦囊），
    文本与实现不符。
  - 夏侯惇-竞【刚烈】只能对伤害来源生效：`queueGangliePrompts` 要求 `attacker` 存活，
    `ganglie_jing` 结算读 `attackerGeneralIndex`，无源伤害（体力流失以外的无主伤害）直接跳过询问。
- **改动**：
  1. 本体重建为 `xunyou`（name 荀攸，3 血魏，奇策 `xunyou_qice` + 智愚 `xunyou_zhiyu`），
     留在平衡扩展「控制」分组；界荀攸移到乱斗版「控制」分组，id `xunyou_jie`，
     技能 `xunyou_qice`（共用）+ `xunyou_jie_zhiyu`。乱斗池 `xunyou` → `xunyou_jie`，
     平衡扩展池仍为 `xunyou`；平衡池不变（40 人无荀攸）。
  2. 智愚分流：`damage.ts` 先查 `xunyou_jie_zhiyu`（`hasSkill` 按基 id 匹配会命中界版，
     必须先按形态判定），界版无论手牌颜色都令伤害来源弃一张；本体只在颜色均相同时弃
     （`confirmCaseXunyouZhiyu` 里 `zhiyuJie || allSame` 才入队，弃牌响应按 `ctx.skillId`
     区分「荀攸获得该牌 + 奇策次数+1」只在界版发生）。
  3. 奇策文本统一为「将所有手牌当任意一张普通锦囊牌使用」（本体与界版一致，与实现对齐）。
  4. 刚烈改流程：确认后压 `SKILL_CHOOSE_TARGET|xiahoudun_jing_ganglie`（候选＝其他存活角色），
     由响应注册表新条目 `SKILL_CHOOSE_TARGET|xiahoudun_jing_ganglie`（`direct-damage.ts`）
     取 `targetIndex` 后 `performSkillJudge(..., 'ganglie_jing', ..., { ganglieJingTargetIndex })`；
     `judge.ts` 的 `ganglie_jing` 改为对选定角色结算（红→1 点伤害；黑→对其弃牌），
     选定的角色阵亡或没有牌时只写日志。`queueGangliePrompts` 不再要求伤害来源。
  5. AI：刚烈的确认条件改为「牌堆非空且有其他存活角色」；`respondChooseTarget` 新增分支，
     优先压血少的敌人（红色可斩杀），其次牌多的敌人；界荀攸的界智愚补进确认表、伤害估值
     （8）与抓将权重（10），嘲讽/定位/主动技按钮/原画映射同步；`xunyou_jie` 登记定位表
     `防御/团队保护`，定位表条数 278、防御 28、主分类指纹 `d1eb5781` → `5dcd993b`。
- **断言**：
  - `_checks-skills-1.ts` 重写竞刚烈三组：「受伤后询问是否发动」「发动后选择一名其他角色进行判定
    （候选 1,2,3,4,5，不含自己）」「红色判定对选定角色造成1点伤害（来源不掉血）」、
    「黑色判定进入选定角色的弃牌选择（targetIndex 为所选角色）」「每点伤害各询问一次（无伤害来源也可）」。
  - `_checks-skills-4.ts`：奇策用例改用 `xunyou_jie`；新增「荀攸：受伤后询问智愚」
    「荀攸：颜色不同时不让伤害来源弃牌」「界荀攸：受伤后按界智愚询问」
    「界荀攸：颜色不同也令伤害来源弃牌」「界荀攸：颜色不同时荀攸不获得弃置的牌」。
- **已知波动**：`_checks-skills-1.ts` 的「忠义：队友能出杀时 AI 会发动」「AI 谋庞统残血时会主动涅槃」
  在本批验证期间出现过一次失败，同一份代码连续复跑即恢复全绿；单独构造同一局面（关羽持无懈、
  队友持杀、麒麟弓未写 `attackRange`）时 `aiAct` 在同一二进制上反复运行也会时通时不通，
  属 AI 决策链里的既有不确定性，与本批改动无关，未调整这两条断言。
- **验证**：`npx tsc -b` 通过；`npm run check` 全绿（23 套件，0 FAIL；AI 两条波动项见上）。
  `selfplay:bug --pool=brawl` 种子 4600..4719 共 120 局：卡死 0 / 异常 0 / 超时 0 / 崩溃 0 / 协议 0，
  2 次 `use_skill` 拒绝 —— seed 4622（界张辽 / 谋马超 / 谋关羽 对 吕布-竞 / 钟琰 / 朱儁，
  钟琰【博览】拿到基础【结姻】后「需弃置2张手牌」）与 seed 4694（「每回合最多使用 1 张【杀】」，
  与 F-045 记的 seed 4489 同类）；两局阵容都不含荀攸 / 夏侯惇-竞，且上一批 brawl 4400..4519
  已有 6 次拒绝（4 局）作对照，属既有噪声，未在本批修复。
  `selfplay:bug --pool=balance` 种子 4800..4919 共 120 局：卡死 / 异常 / 超时 / 崩溃 / 协议 / 拒绝 全 0。
  `docs/audit/inventory.{json,md}` 与 `docs/audit/findings.md` 未重生成：这三份快照在本批之前
  就已落后于源码（重生成会带进 329 → 331 名武将、近 3 万行无关漂移），需要时再单独刷新。

### 第四十四批（2026-11-30）：离间决斗的队友一侧省【杀】，结算页/选将页与反制无懈表现层

#### F-047 离间把两名队友放进【决斗】时，被决斗方仍按“有杀就出”白搭一张【杀】（P2，已实现）

- **文本依据**：作者口径（自对弈 seed 3992499368，貂蝉【离间】令周瑜与庞德各出一张【杀】属浪费）。
  【离间】的双方是队友时：①被决斗方 1 血且全队无桃、之后极可能被敌方收掉时，放弃出【杀】
  让队友收人头（奖励留在队内）；②被决斗方残血而队友健康时，可以出【杀】把这一刀转给队友；
  ③其余情况放弃出【杀】、吃 1 点伤害，把牌留住。
- **修复前现象**：`respondSlashOrAoe`（`ai-respond-branches.ts`）对所有【决斗】一律
  `card` 82 / `decline` 10，不区分对手是队友还是敌人，离间双方轮流出一张【杀】。
- **改动**：`ai-respond-branches.ts` 的 `respondSlashOrAoe` 在取到可用【杀】后先判断对决对手
  （由 `initiatorGeneralIndex` / `duelTargetIndex` 推出）是否为己方：是且不满足
  「自己 ≤2 血、对手 ≥3 血、且（自己 >1 血或全队有桃）」或「主帅吃这一刀就阵亡」时直接
  `decline`（74 分，注「决斗对手是队友，留牌」）。主帅例外是模式规则要求的：统率三军 / 斗地主
  主帅阵亡直接判负，一张【杀】换不起。
  判定只读 `isEnemy`、`teamView(...).peaches` 与 `seatRole`，不引入对 `virtual_duel_` 牌 id 的字符串依赖。
- **断言**：`_checks-ai.ts` 新增
  「离间：决斗对手是队友时放弃出杀、留牌吃 1 点伤害」（4 手牌、4 血，修复前 FAIL）、
  「离间：自己残血、队友健康且队里有桃时出杀，把伤害转给队友」（关掉 `respond_rollout` 后断言）
  与「离间：主帅 1 血吃这一刀会阵亡时仍然出杀」。
- **验证**：`npx tsc -b` 通过；`npm run check` 仅 `_images-check` 的
  「原画目录只保留 webp」FAIL（工作区里 bianyue.png / jianggan_sp.png / liubei_sp.jpg / wenqin.png
  为未跟踪资源，与本批无关）；`npm run check:regression` 通过；`npm run build` 通过。

#### 同批（非台账条目，界面表现）

- **反制无懈可击的动效**：无懈响应此前只写日志、舞台没有任何特效。`respond-batch.ts` 的四个
  无懈入口（穷途 / 承启 / 据守 / 实体牌）统一经 `noteNegateFx` 发一条 `FxEvent`（`cardName = negate`，
  新增 `counter` 标记本次是反制），`use-play-fx.ts` 交给 `FxLayer.negateCast`：冷青贯穿光带
  （`canvas-fx.ts` 新增 `surge`）＋飞牌；反制时再加全屏闪白（`.fx-screen-flash`）、震屏与
  40px「反制」大字（`.fx-combo-tag.negate`）。
- **换边再战沿用种子**：`GameOverPage.tsx` 的「换边再战」改为 `startRematch({ swapSide: true, seed })`，
  同一副牌序只交换冷暖方，胜负差别可归因到座位。
- **统率三军选将可中断**：`GeneralPickPage.tsx` 的四处分区（先选/让先、选将、部署、观战部署）
  标题后新增 `ExitHomeButton`，确认后 `exitLocalMatch()` + 回 `/`。

### 第四十五批（2026-11-30）：界刘备激将、界张辽突袭改机制、奋威一次豁免己方、选将页退出口

#### F-048 界张辽突袭仍是「少摸牌」旧机制、界刘备缺激将、奋威逐个点目标会漏掉队友（P2，已实现）

- **文本依据**：作者口径。
  - 界张辽【突袭】：摸牌阶段结束时，你可以弃置至多两张手牌，选择等量名其他角色，获得其各一张手牌。
  - 界刘备【激将】：主帅技，出牌阶段限一次，你可以选择一名敌方角色，令你的边锋选择是否打出一张【杀】，
    来视为你使用一张无距离限制的普通【杀】。
  - 界甘宁【奋威】应豁免己方所有人，不应漏掉界吕布（seed 3241003642：mmx30cnjp-1hllyey.l51 / d13）。
  - 吕布-竞体力上限改为 4。
- **修复前现象**：
  - `zhangliao_jie_tuxi` 被 `hasSkillById` 归一命中 `zhangliao_tuxi` 的旧分支，走的是「摸牌阶段少摸 X 张」。
  - 界刘备只有【仁德】，没有【激将】；技能定义里也没有「主帅技」这一类。
  - 奋威的选项是「一个目标一个按钮」，逐个点很容易漏掉队友，且 AI 也只能逐个选。
- **改动**：
  1. 界张辽：`turn-phase-flow.ts` 的旧突袭分支排除界张辽；摸牌阶段结束时调
     `askZhangliaoJieTuxi`（`game-actions/classic-extra-skills.ts`），结算为
     确认 → `SKILL_PICK_CARD`（1~2 张）→ `SKILL_CHOOSE_TARGET`（等量名持牌角色，随机获得各一张）。
     摸牌阶段收尾抽成 `finishDrawPhaseTail`，由 `index.ts` 注入给该文件，避免与 turn-phase-flow 互相引用。
  2. 界刘备【激将】：`shared` 的 `SkillDefinition` 新增 `commanderOnly`，`skillBlockedReason` 统一拒绝非主帅位；
     技能经 `registerSkillHandler('liubei_jie_jijiang')` 注册（不 import index），依次询问己方边锋，
     边锋打出【杀】后由注入的 `useVirtualSlash(..., { noRange: true })` 视为刘备使用；
     `game-state.ts` 的 `activationInputsFor` 声明「先点一张能当【杀】的牌」，界面按钮按 `seatRole` 过滤。
  3. 奋威：`fenweiOptions()` 在选项首位加「令所有己方目标无效」；`applyFenweiAllFriends()` 一次豁免全部己方目标，
     AI（`ai-skill-option.ts`）对伤害类锦囊优先选它。
  4. 吕布-竞 `maxHp` 5 → 4（`generals.ts`），`_checks-skills-4b.ts` 的断言同步。
  5. 斗地主 / 欢乐成双选将页：抽出共用组件 `components/ExitHomeButton.tsx`（`GeneralPickPage` 一并改用），
     `ModePickPage.tsx` 右上角新增「回到首页」。
- **断言**：
  - `_checks-skills-1.ts`：改写「界张辽突袭少摸1张补摸1张」为
    「摸牌阶段照常摸两张」「摸牌阶段结束时询问突袭」「弃至多两张 → 选两名角色 → 各获得一张」「突袭后进入出牌阶段」。
  - `_checks-skills-2.ts`：新增「激将登记为主帅技」「非主帅位不能发动」「主帅发动后询问边锋」
    「边锋打出【杀】后视为刘备对目标使用（无视距离）」「目标放弃出【闪】后受到1点伤害」「出牌阶段限一次」。
  - `_checks-core.ts`：新增「奋威询问提供『令所有己方目标无效』」「一次豁免己方所有人（含吕布-竞与华佗）」。
  - `_checks-skills-4b.ts`：「阳球 4 体力、吕布-竞 4 体力」。
  - `_variant-check.ts`：`liubei_jie_jijiang` 登记为界版独有技能（本体刘备没有同名技能）。
- **验证**：`npx tsc -b` 通过；`npm run build` 通过；`npm run check` 仅
  `_images-check` 的「原画目录只保留 webp」FAIL（工作区里 bianyue.png / jianggan_sp.png /
  liubei_sp.jpg / wenqin.png 为未跟踪资源，与本批无关）；`npm run check:regression` 通过。
  `selfplay:bug --pool=balance` 种子 5600..5699 共 100 局：卡死 / 异常 / 超时 / 崩溃 / 协议 / 拒绝 全 0；
  `selfplay:bug` 乱斗池种子 5400..5519 共 120 局：卡死 0 / 崩溃 0 / 协议 0，6 次
  「每回合最多使用 1 张【杀】」拒绝（seed 5447 等，阵容不含界刘备，属 F-045 记的既有分歧）。
  激将报价最初漏判 `canAttack`，平衡池首轮因此多出 6 次同样的拒绝，补上判断后归零。

### 第四十六批（2026-11-30）：关羽武圣/忠义重做、界甘宁奋威改每轮、乱斗池换界甘宁

#### F-049 关羽【忠义】是旧「全队伤害+1 至本轮结束」、武圣缺方块杀无距离、界甘宁奋威仍是限定技（P2，已实现）

- **文本依据**：作者口径。
  - 武圣：你可以将一张红色牌当【杀】使用或打出；你使用方块【杀】无距离限制。
  - 忠义：限定技，出牌阶段，你可以在任意名己方角色武将上各放置一张牌，然后摸等量张牌。
    武将牌上有“忠义”牌的角色使用【杀】无视目标防具，且下一次【杀】造成的伤害+1。
    此【杀】结算完毕后，将“忠义”牌置于弃牌堆。
  - 平衡版 / 平衡扩展版的界甘宁【奋威】：每轮限一次，当目标数大于1的锦囊牌指定目标后，
    你可以令此牌对其中任意个目标无效。
  - 乱斗池的甘宁-竞改为界甘宁。
- **修复前现象**：
  - 武圣只支持红牌当【杀】，没有「方块【杀】无距离限制」；
  - 忠义是「置一张红色手牌，己方【杀】伤害+1 至本轮结束」：`loyaltyCard` 单张放在关羽身上，
    全队扫描加成（`calcKillDamage` / 冰剑 / 补牌记忆 / 出牌手册各一处），没有无视防具、
    也没有「结算完毕后进弃牌堆」；
  - 界甘宁奋威是 `SkillType.LIMITED`（`usedLimitedSkills` 判一次性），与甘宁-竞的每轮限一次不同；
  - 乱斗池用的是 `ganning_jing`。
- **改动**：
  1. 武圣：`handleSlashUse` 的距离检查新增 `wushengDiamondFree`（`slashSuitOf(card) === DIAMOND`）。
  2. 忠义：新增 `GeneralInstance.zhongyiCards`（客户端视图透传），移除 `loyaltyCard` 与四个模式文件里的
     轮末清理；主动技改为「多选己方角色 + 交出等量张牌 + 摸等量张」，每名角色最多一张。
     加成只认使用者自己的“忠义”牌（`calcKillDamage` +1、`slashDamageOpts` 无视防具）；
     `handleSlashUse` 在牌上记 `zhongyiOwnerIndex / zhongyiPending`，
     `noteSlashTargetResolved` 逐目标递减、归零时把牌置入弃牌堆。
     界面：`display-parts` 增加“忠义N”徽标，`GamePage` 放开手牌多选并只允许点己方存活角色。
  3. 界甘宁：技能文本与 `type`（LIMITED → PASSIVE）更新，可用性改读 `fenweiRound`（与甘宁-竞同口径），
     询问入口与确认结算同步；乱斗池 `ganning_jing` → `ganning_jie`，补 `ACTIVE_SKILL_IDS` 的界甘宁奇袭按钮。
  4. AI：忠义的报价改为「自己必放 + 能用出【杀】的队友」至多两名，交最没用的等量张牌。
- **断言**：
  - `_checks-skills-2.ts`：「武圣：非方块【杀】仍受攻击距离限制」「方块【杀】无距离限制」；
    「忠义：两名己方角色各有一张“忠义”牌」「交几张摸几张」「限定技只能用一次」
    「使用【杀】伤害+1」「此【杀】结算完毕后“忠义”牌进弃牌堆」「无视藤甲」；乱斗池断言改为界甘宁。
  - `_checks-core.ts`：「界奋威每轮限一次（已记录本轮）」「同轮放弃后仍可再问」「本轮已发动不再询问」
    「下一轮重新可用」。
  - `_checks-engine-rules.ts`：「忠义：队友无杀时只给自己放一张（不空放给队友）」。
  - `_checks-ai.ts`：限定技可用性用例改用 `jiaxu_luanwu`（原用 `ganning_jie_fenwei`，该技能已非限定技）。
- **验证**：`npx tsc -b`、`npm run build` 通过；`npm run check` 仅 `_images-check` 的
  「原画目录只保留 webp」FAIL（工作区里 bianyue.png 等未跟踪资源，与本批无关）；
  `npm run check:regression` 通过；`selfplay:bug --pool=balance` 种子 5700..5799 共 100 局：
  卡死 / 异常 / 超时 / 崩溃 / 协议 / 拒绝 全 0；乱斗池种子 5800..5919 共 120 局：卡死 0 / 崩溃 0 / 协议 0，
  9 次「每回合最多使用 1 张【杀】」拒绝（seed 5812 阵容不含界甘宁，属 F-045 记的既有分歧）。

### 第四十七批（2026-12-03）：谋郭嘉遗计、火攻展示、铁索传导顺序、莽伏/狭策/设伏/过河拆桥

#### F-050 谋郭嘉【遗计】①文本写作「受到伤害后」，应为「受到 1 点伤害后」（P3，已改文本）

- **文本依据**：作者口径。`generals.ts` 中谋郭嘉【遗计】①应为
  「当你受到 1 点伤害后，你可以摸两张牌，然后你可以将至多等量张手牌分配给其他角色」。
- **修复前现象**：技能文本写作「当你受到伤害后……」，与作者口径不一致；
  结算本身按单次伤害事件触发，与「1 点伤害后」逐点理解不冲突，故只改文本。
- **改动位置**：`src/engine/generals.ts` 谋郭嘉 `guojia_mou_yiji` 的 `description`。
- **验证**：`npm run check -- brawl27`。

#### F-051 谋郭嘉【遗计】②每轮首次濒死是死代码，濒死流程从不询问（P2，已修复）

- **文本依据**：「②当你每轮首次进入濒死状态时，你可以摸两张牌，然后你可以将至多等量张牌交给一名其他角色」。
- **修复前现象**：`maybeGuojiaMouYijiDying` 已实现，但 `enterDyingState` 没有调用它；
  探针：构造谋郭嘉 `hp=0` 进入濒死，队列里只有求桃，没有 `guojia_mou_yiji_dying`。
  接入后还需保证遗计②先于求桃结算，否则摸到的桃用不上。
- **改动位置**：
  - `src/engine/game-actions/dying.ts`：`enterDyingState` 末尾调用 `maybeGuojiaMouYijiDying`；
  - `src/engine/game-actions/brawl26-skills.ts`：询问与分牌都用 `unshift`，排在求桃之前。
- **断言**：`_checks-brawl27.ts`「遗计②：濒死时排上询问」。
- **验证**：`npm run check -- brawl27`。

#### F-052 【火攻】展示阶段仍出现「放弃响应」，展示手牌可被跳过（P2，已修复）

- **文本依据**：火攻结算必须展示一张手牌（除非被无懈可击），展示阶段不存在「放弃响应」。
- **修复前现象**：`FIRE_ATTACK_SHOW` 询问落进通用响应排除链之外，界面给出「放弃响应」按钮，
  玩家可跳过展示导致火攻卡在半途。
- **改动位置**：`src/pages/GamePage.tsx` 通用响应按钮的排除条件增加
  `pendingResponse?.type !== ResponseType.FIRE_ATTACK_SHOW`。
- **验证**：`npm run check`（含界面响应排除链相关检查）；手动火攻流程。

#### F-053 铁索连环传导先于濒死结算：被传导者濒死时伤害已经结算完（P2，已修复）

- **文本依据**：传导伤害是铁索连环的结算，须等当前伤害的濒死流程（求桃/涅槃等）走完，
  再处理下一名被传导角色。种子 242016336 的 a14 就是界荀攸先濒死、程昱后受传导。
- **修复前现象**：`dealDamage` 在同一调用栈里同步给所有连环角色结算伤害，
  前一名角色的濒死询问还没轮到，后一名已扣血。
  探针：火焰伤害命中 1 血连环角色，另一连环角色立刻掉血，队列中无传导待结算项。
- **改动位置**：
  - `src/engine/game-actions/damage.ts`：连环传导不再同步递归，改为入队一条
    `tie_chain_transmit` autoExecute 询问（`chainTargetIndices/chainAmount/chainCardId/chainNature/chainAttackerIndex`）；
  - `src/engine/game-actions/auto-execute.ts`：新增 `tie_chain_transmit` 处理器，逐个 `dealDamage(..., { chainTransmit: true })`；
  - `src/engine/game-actions/index.ts`：`registerAutoExecute` 签名放宽到 4 参。
- **断言**：
  - `_checks-engine-rules.ts`「铁索连环：传导先入队，不立即结算」「铁索连环只传导一轮」（原断言按新顺序改写）；
  - 「铁索：传导伤害不先于濒死结算」「铁索：濒死询问排在传导之前」。
- **验证**：`npm run check -- engine-rules`、`npm run check:regression`。

#### F-054 SP陈宫【莽伏】不问取牌张数，固定按两张取（P2，已修复）

- **文本依据**：莽伏获得牌的一方可以选「取一张」或「取两张」（取两张要额外付出体力），由被取牌者决定。
- **修复前现象**：询问只有确认/放弃，`take2` 写死；被取牌者不能选择少取。
  种子 3887930922 的 a1 直接默认两张。
- **改动位置**：
  - `src/engine/game-actions/chengong-sp-skills.ts`：询问 `options` 按受害者手牌数给出
    `take2`（手牌 ≥2）与 `take1`，处理器按 `action` 计算 `want` 并夹到现有手牌数；
  - `src/engine/ai-skill-option.ts`：AI 按「发动者是敌人」与自身体力（≥3 取两张，否则取一张）选择；
  - `src/engine/ai-respond-branches.ts`：移除已不可达的旧确认分支。
- **断言**：`_checks-skills-11.ts`「莽伏：可选取一张/取两张」「取一张只搬一张」；
  `_checks-ai.ts`「敌方陈宫发动且自己满 3 血，取两张」「体力不足 3 时只取一张」「发动者不是敌人就不给牌」。
- **验证**：`npm run check -- skills-11`、`npm run check -- 1_checks-ai`。

#### F-055 陈宫【狭策】指定自己时没有立即生效，出牌阶段次数未翻倍（P2，已修复）

- **文本依据**：狭策指定自己后，本回合使用下一张牌结算三次（种子 3887930922 的 a12/a29/l133）。
- **修复前现象**：目标处理器只把 `xiaceAwait` 置真等「下一张牌」，对目标是自己时也走同一分支，
  要等下一次别的结算才生效，出牌阶段继续时次数没有放大。
- **改动位置**：`src/engine/game-actions/chengong-sp-skills.ts`：目标是自己时立即
  `xiaceTurn = turnSerial`、清 `xiaceCardId/xiaceAwait`；目标为他人时才置等待。
- **断言**：`_checks-skills-11.ts`「狭策：指定自己立即生效」（`xiaceTurn === turnSerial && xiaceAwait !== true`）。
- **验证**：`npm run check -- skills-11`。

#### F-056 【过河拆桥】选牌面板可见但无法点击，对局卡死（P2，已修复）

- **文本依据**：过河拆桥选目标的一张牌弃置；敌方手牌不可见时仍应能选其手牌（背面）。
- **修复前现象**：目标手牌在客户端视图里是空数组而非 `null`，面板按 `hand.length` 判定候选数，
  空数组导致没有任何可点项，但面板已经弹出，表现为卡死（种子 3887930922 的 a81）。
- **改动位置**：`src/pages/GamePage.tsx` `TRICK_TARGET_CARD_PICK` 分支：
  `handLen = Math.max(pickTarget?.hand?.length ?? 0, pickTarget?.handCount ?? 0)`。
- **验证**：`npm run check`；手动过河拆桥（含手牌不可见目标）。

#### F-057 程昱/吕伯奢/SP陈宫【设伏】只覆盖出牌阶段，乱武与借刀的回合外【杀】不询问（P2，已修复）

- **文本依据**：设伏响应「其他角色使用牌」；乱武、借刀杀人里的「使用【杀】」同样属于使用牌。
  种子 242016336 的 a28：程昱设伏过【杀】，吕布-竞使用【杀】时没有询问。
- **修复前现象**：设伏只在 `handleUseCard` 统一入口挂钩；乱武与借刀绕开该入口直接结算出杀，
  询问永远不出现；且这两个入口没有可重放的 `C2S_UseCard`，放弃后无法续接原流程。
- **改动位置**：
  - `src/engine/game-actions/shefu.ts`：抽出 `enqueueNegatePrompt`，新增
    `shefuNegateOnUseWithResume` 与 `scheduleShefuResume`（`shefu_resume` autoExecute，携带
    `shefuResume` 描述符与 `shefuNegated`）；
  - `src/engine/pending-context.ts`：新增 `ShefuResumeContext` 及
    `shefuResume/shefuNegated/chainTargetIndices/chainAmount/chainCardId/chainNature/chainAttackerIndex` 声明；
  - `src/engine/game-actions/respond-simple.ts`：抽出 `resolveLuanwuSlashUse`，乱武出杀改为
    先问设伏，放弃后调用 `shefuNegateOnUseWithResume` 再续接；
  - `src/engine/game-actions/index.ts`：抽出 `resolveBorrowSwordSlashUse`，借刀出杀同样先问设伏；
    注册 `shefu_resume` 处理器分发两种续接。
- **断言**：`_checks-shefu.ts`「乱武中出杀同样询问程昱」「放弃后乱武出杀照常结算」
  「放弃后续接乱武，距离唯一直接出闪」「无效后乱武出杀不再结算」「无效后乱武继续询问下一名角色」。
- **验证**：`npm run check -- shefu`、`npm run check`、`npm run check:regression`。

#### F-058 程昱【设伏】的询问没有选项，AI 应答走默认「放弃」（P2，已修复）

- **文本依据**：程昱【设伏】②「你的回合外，当其他角色使用牌时，你可以移去一张记录名称相同的“伏兵”，
  令此牌无效并摸一张牌」——是否发动由程昱方决定。用户复盘 a28：程昱伏兵已记录【杀】，
  吕布-竞出牌阶段使用【杀】时却没有发动【设伏】。
- **修复前现象**：设伏的 `chengyu_shefu_negate` 询问只带 `description`，没有 `options`；
  AI 的 `respondSkillActivateConfirm` 对无选项询问默认 `payload.action = 'decline'`，
  于是 AI 程昱永远静默放弃（`ai-skill-option.ts` 里原有的 `chengyu_shefu_negate` 分支因为没有选项而不可达）。
  探针：吕布-竞（AI）出牌阶段使用【杀】，队列里确实排上 `chengyu_shefu_negate`，
  但 AI 应答为 `decline`，牌照常结算，日志看不出「询问过」。
- **改动位置**：
  - `src/engine/ai-respond-branches.ts`：`chengyu_shefu_negate` 并入「设伏·令此牌无效」分支，
    使用者是敌方才 `confirm`（队友的牌不去无效）；
  - `src/engine/ai-skill-option.ts`：删除不可达的 `chengyu_shefu_negate` 选项分支。
- **断言**：`_checks-ai.ts`「设伏：敌方使用【杀】时询问程昱」「设伏 AI：敌方用牌选择发动」
  「设伏 AI：队友用牌不发动」。
- **验证**：`npm run check -- 1_checks-ai`、`npm run check`、`npm run check:regression`；
  `selfplay:bug` 种子 6400..6599 共 200 局：卡死/异常/超时/崩溃/协议全 0，1 次【分敌】拒绝
  （既有噪声，2026-12-01 种子 28324 同签名）。

#### F-059 杜预未觉醒就出现【破竹】按钮（P2，已修复）

- **文本依据**：昭讨「觉醒技，准备阶段，若你发动过至少3次“三陈”，你减1点体力上限并获得技能“破竹”」——破竹只在觉醒后拥有。
- **修复前现象**：`skill-buttons.ts` 的 `ACTIVE_SKILL_IDS.duyu` 同时列了 `duyu_sanchen` 与 `duyu_pozhou`，后者不带
  `requireAcquired`，按钮栏按「武将固有技能」无条件渲染；`EXTRA_SKILL_ACTIONS.duyu` 又给了同一 id 的
  `requireAcquired` 版本，按钮重复且先渲染的那份永远可点（种子 1843282416）。
- **改动位置**：`src/pages/game/skill-buttons.ts` 的 `ACTIVE_SKILL_IDS.duyu` 只留 `duyu_sanchen`；破竹统一由
  `EXTRA_SKILL_ACTIONS.duyu` 的 `requireAcquired` 版本提供（觉醒写入 `acquiredSkills` 后才显示）。
- **断言**：`_checks-skills-1.ts`「破竹未觉醒时不出按钮（只由昭讨授予）」。
- **验证**：`npm run check -- skills-1`、`npm run check`、`npm run check:regression`。

#### F-060 三陈等按次数计的技能用完后按钮不置灰（P2，已修复）

- **文本依据**：三陈「出牌阶段限一次」；其余同类的「本阶段/本回合限 X 次」技能同理。
- **修复前现象**：按钮禁用只看 `skillsUsedThisTurn` 与几张手写特例；三陈的次数记在 `sanchenUsed` +
  `sanchenPhaseKey`（额外出牌阶段可再用、弃牌类别均不同时「视为未发动」退回次数），不写 `skillsUsedThisTurn`，
  于是用完后按钮仍可点、点下去必被引擎拒绝（种子 1843282416）。同签名还有 佐练 / 扫奸 / 蛮后 / 离论 /
  界青囊 / 破竹（失效回合）。
- **改动位置**：`src/engine/skill-state.ts` 新增 `USAGE_EXHAUSTED_BLOCKERS`（按回合序号或阶段键读各技能自己的
  计数器）并入 `skillBlockedReason`；`SkillTurnContext` 增 `phaseKey`；`legal-actions.skillUseInfo` 与
  `GamePage` 的技能按钮把 `currentPhaseKey(state)` 传进去。
- **断言**：`_checks-skills-1.ts`「三陈未发动时可用」「三陈发动成功并记账」「三陈用完后按钮置灰」。
- **验证**：`npm run check -- skills-1 legal`、`npm run check`、`npm run check:regression`。

#### F-061 别人的回合里己方手牌被压暗（P3，已修复）

- **文本依据**：界面约定「一名角色的回合外，其手牌不必调透明度，正常展示即可」。
- **修复前现象**：手牌 `dimmed` 直接取 `!canSelectCards`，而 `canInteractWithHand` 只在出牌/弃牌阶段或本人
  响应期为真，于是对方回合里己方手牌整体降透明度。
- **改动位置**：`src/pages/GamePage.tsx` 新增 `handCardDimmed`：只在「当前选牌明确不收这张」时压暗
  （如秉正/明策的牌型筛选）；回合外不再压暗，点击仍由 `handleCardClick` 拦下并提示。
- **验证**：`tsc -b`、`npm run check`；手动查看对方回合手牌。

#### F-062 界秉壹：一批弃置多张时按「弃第一张后」的手牌数定上限（P2，已修复）

- **文本依据**：界秉壹「当你的牌因弃置而置入弃牌堆后，你可以展示所有手牌……你与至多手牌数名角色各摸一张牌」——X 取弃置完成后的手牌数。
- **修复前现象**：弃置是逐张通知的（`removeCardFromHandOrEquip` → `maybeZongxuan`），慎行弃两张时第一条问询按
  「5 张手牌弃掉 1 张后还剩 4 张」定上限，第二张弃完后因已存在同技能问询而直接 return，
  于是提示「你与至多 4 名角色各摸一张牌」，实际应为 3（种子 1843282416）。颜色判定也可能停在中间态。
- **改动位置**：`src/engine/game-actions/damage-triggers.ts` `maybeBingyiDiscard`：已存在问询时按当前手牌数
  **刷新** `description` / `maxPicks`；手牌已为空或不再同色则撤销这条问询。
- **断言**：`_checks-skills-3.ts`「界秉壹：一批弃两张后的上限按最终手牌数（3）」。
- **验证**：`npm run check -- skills-3`、`npm run check`。

#### F-063 ±1 马没有牌面插画（P3，已修复）

- **文本依据**：牌堆里 7 张坐骑各有独立牌面素材（`public/image/card`）：♥5 赤兔、♦K 紫骍、♠K 大宛、
  ♣5 的卢、♠5 绝影、♦K 骅骝、♥K 爪黄飞电。
- **修复前现象**：`cardImages.ts` 里 ±1 马故意不登记（注释写「没有对应插画」），牌名只有 `plus_horse` /
  `minus_horse`，卡面只显示牌框文字。
- **改动位置**：`src/data/cardImages.ts` 新增 `HORSE_IMAGE`（键 `牌名|花色|点数`）与 `horseKey`，
  `cardImageOf(name, suit?, value?)` 对 ±1 马按花色点数取图；`display-parts.tsx` 传入 `card.suit/card.value`；
  `_images-check.ts` 的「齐全」检查改为 ±1 马单列，并断言 7 张坐骑都有图。
- **断言**：`_images-check.ts`「±1 马插画覆盖牌堆里的 7 张坐骑」「±1 马插画按花色点数区分」。
- **验证**：`npm run check -- images`。

#### F-064 询问条在矮窗口出现滚动条（P3，已修复）

- **文本依据**：界面要求询问框不出现滚动条，宁可调整宽度与字号。
- **修复前现象**：`.skill-confirm-label` 是 `nowrap`，长描述把询问条拉成一长行；按钮在
  `@container (min-width: 2100px)` 下放大到 14px/34px，矮而宽的窗口里询问条被撑高，
  `@container (max-height: 560px) .action-btns { max-height: 18cqh; overflow-y: auto }` 于是出现滚动条。
- **改动位置**：`src/pages/GamePage.css`：询问文字改为可换行（`white-space: normal`）；
  `.action-btns.action-dock` 定宽 `min(1000px, 94cqw)`；文件末尾补矮窗口适配，
  收紧按钮尺寸并把询问条高度预算提到 34/38cqh。
- **验证**：`npm run build`；手动在矮窗口查看技能询问条（选目标 / 确认发动 / 交牌）。

#### F-065 三陈只能弃手牌，不能弃装备区的牌（P2，已修复）

- **文本依据**：杜预【三陈】「令一名角色摸三张牌并弃置三张牌」（`generals.ts` 4998）——写的是「三张牌」，
  手牌与装备区的牌都应可弃。
- **修复前现象**：`runDuyuSanchen` 只把 `target.hand` 作为候选，提示语写「弃置三张手牌」；决议分支用
  `targetGeneral.hand.some(...)` 过滤，不足三张时的自动补足也只遍历手牌。目标装备区有牌时无法弃出
  （种子 1843282416）。
- **改动位置**：`src/engine/game-actions/index.ts` `runDuyuSanchen`：候选改 `handAndEquipOf(target)`、
  加 `allowEquip: true`、描述改「弃置三张牌（手牌或装备区）」；决议分支改用 `findCardInHandOrEquip`，
  自动补足遍历 `handAndEquipOf`。AI 弃牌响应池（`ai-respond-branches.ts` 的 `pool`）本就按候选把装备算进来，
  候选一变即覆盖。
- **断言**：`_checks-skills-4b.ts`「三陈：弃牌候选含装备区的牌」「三陈：可弃置装备区的牌」。
- **验证**：`npm run check -- skills-4b`、`npm run check`、`npm run build`。

#### F-066 菜单页「导出对局日志」孤悬右上角、与复盘入口不同排（P3，已修复）

- **文本依据**：菜单页要求把「导出对局日志」放到「复盘与统计」同一排的右侧，并去掉「复盘与统计」后的局数括号。
- **修复前现象**：导出按钮是绝对定位的 `.lobby-log-btn`（右上角），复盘入口单独占一行且文案带「（N 局）」。
- **改动位置**：`src/pages/LobbyPage.tsx` 去掉右上角按钮，把导出按钮放进复盘那行（`.lobby-review-row`），
  复盘文案改为「复盘与统计」；`LobbyPage.css` 用 `justify-content: space-between` 左右分置，
  导出按钮改小号 `.lobby-log-inline`，删除 `.lobby-log-btn` 相关规则。
- **验证**：`npm run build`；手动查看菜单页排版。

#### F-067 曹性【流矢】【斩腕】口径与文本不一致（P2，已修复）

- **文本依据**：流矢「①出牌阶段……视为使用一张无距离与次数限制的【杀】，目标角色的手牌上限-1；②当你受到1点伤害后，你可以令当前回合角色本回合的手牌上限-1」；斩腕「……若其本阶段弃置过牌，你摸等同于其弃牌数的牌，然后恢复其因“流矢”减少的手牌上限；否则你摸一张牌」。
- **修复前现象**：①的手牌上限-1只在「流矢的【杀】造成伤害」时才施加（`damage.ts` 的 `liushiAttackId` 分支），被【闪】抵消就不减；②完全没实现；斩腕缺少「否则你摸一张牌」分支，未弃牌时什么都不发生（种子 2191273234）。
- **改动位置**：`game-actions/index.ts` `useCaseCaoxingLiushi` 在发动成功后立即施加 `handLimitPenalty` / `liushiPenalty`，删除 `damage.ts` 的伤害时机分支；`damage.ts` 受伤结算补每点一次的 `caoxing_liushi_penalty` 询问，`index.ts` 新增 `confirmCaseCaoxingLiushiPenalty` 给当前回合角色记 `liushiTurnPenalty`；`game-state.ts` 的 `getHandLimit` 计入该项，`turn-finish.ts` 回合结束清零；`turn-finish.ts` 斩腕补「未弃牌摸一张」。
- **断言**：`_checks-core.ts`「流矢发动即令目标手牌上限-1（不看是否造成伤害）」「斩腕：本阶段未弃牌时曹性摸一张牌」「斩腕：未弃牌不恢复因流矢减少的上限」；`_checks-skills-4.ts`「流矢②：曹性受伤后询问……」「确认后当前回合角色本回合手牌上限-1」「本回合结束后手牌上限恢复」。
- **验证**：`npm run check`（74 项）、`npm run build`。

#### F-068 闪朱儁【拒降】被自动发动（P2，已修复）

- **文本依据**：拒降「每回合限一次，当你于摸牌阶段外获得牌后，**你可以**弃置之……」——是否发动由玩家决定。
- **修复前现象**：`maybeShanzhujunJujiang` 在没有询问的情况下直接消耗 `jujiangTurn`、把刚获得的牌全部弃掉并加【杀】次数，玩家没有任何选择（种子 2191273234）。
- **改动位置**：`new-brawl-skills.ts` 改为先 `askSkill('shanzhujun_jujiang')` 询问，确认分支 `confirmShanzhujunJujiang` 才置 `jujiangTurn`、弃牌并给当前回合角色加次数；AI 在 `ai-respond-branches.ts` 新增分支（当前回合角色非敌方且这些牌价值不高时才发动）。
- **断言**：`_checks-skills-4b.ts`「拒降：获得牌后询问是否弃置（不自动发动）」「拒降：确认后弃置获得的牌，当前回合角色【杀】次数+1」。

#### F-069 闪朱儁【分敌】无法点选目标手牌完成展示（P2，已修复）

- **文本依据**：分敌「当你使用【杀】指定唯一目标后，你可以展示该角色的至多X张手牌……直到此【杀】结算结束，其只能使用或打出这些牌……」——展示由闪朱儁点选，且必须先于目标的【闪】。
- **修复前现象**：询问的候选是目标手牌，但界面走通用选牌分支、只渲染操作者自己的手牌，目标手牌客户端不可见，于是永远选不中、确认始终置灰；同时"展示询问"排在了【闪】询问之后（`askPickCard` 是 push 到队尾），目标可以先用未展示的牌响应，`dodge-response.ts` 里"只能用展示过的牌"的判定形同虚设（种子 2191273234）。
- **改动位置**：`new-brawl-skills.ts` `maybeShanzhujunFendi` 的调用移到 `handleBasicCard` 之后（unshift 时才能压到【闪】询问之上），`confirmShanzhujunFendi` 直接用 `unshift` 构造 `shanzhujun_fendi_pick` 询问；`pending-context.ts` 补 `fendiTargetIndex` / `fendiMax` / `jujiangCardIds` 字段；`GamePage.tsx` 新增分敌专用悬浮窗（`createPortal` + `.fendi-board`，目标手牌按背面朝上逐张可点、限 X 张、"不展示/确认展示"），并从通用选牌分支排除该 skillId；`GamePage.css` 补 `.fendi-cards / .fendi-card / .fendi-foot` 样式；AI 在 `ai-respond-branches.ts` 新增 `shanzhujun_fendi_pick` 分支（挑价值最高的至多 X 张）。
- **断言**：`_checks-skills-4b.ts`「分敌：使用【杀】后询问是否展示目标手牌」「分敌：选牌询问给出目标手牌的候选，并记录目标下标」「分敌：此【杀】造成伤害后获得展示的牌」。
- **验证**：`npm run check`（74 项）、`npm run build`；手动触发分敌查看悬浮窗。

#### F-070 牌堆构成与 2026-12-04 新牌表不一致（P2，已修复）

- **文本依据**：用户给出的两张牌表——军争 160 张（欢乐成双、斗地主）与统率三军 156 张。
  统率 156 = 军争 161 去两张闪电、藤甲♠2、无懈♦Q、木牛流马；军争 160 = 统率 156 + 闪电♠A/♥Q + 无懈♦Q + 藤甲♠2。
- **修复前现象**（`buildTongshuai156` 与新牌表逐项比对，156/160 共用同一 base）：
  1. 火杀写成 ♦4 + ♦**10**，应为 ♦4 + ♦**5**（红 5 张 = ♦4♦5♥4♥7♥10）；
  2. 【闪】是旧军争分配（♦ 12 张 + ♥2,2,4,5,6,7,8,9,10,J,Q,K），应为 ♦17 张（2,2,3,4,5,6,6,7,7,8,8,9,10,10,J,J,J）+ ♥7 张（2,2,8,9,J,Q,K）；
  3. 【桃】是 ♥2,3,4,5,6,7,8,9,10,Q + ♦2,Q，应为 ♥3,4,5,6,6,7,8,9,Q（9）+ ♦2,3,Q（3）；
  4. 【南蛮入侵】第三张是 ♣K，应为 ♠K；
  5. 攻击范围 2 的武器：寒冰剑♠**A**、青釭剑♠**2**，应为 寒冰剑♠2、青釭剑♠6（雌雄双股剑♠2、古锭刀♠A 无误）；
  6. 欢乐成双/斗地主牌堆只有 158 张（= 156 + 2 闪电），缺无懈可击♦Q 与藤甲♠2，与「军争 160」差 2 张。
  以上错项都是纯数据，任何检查都不会报错，单局也极少正好摸到那张牌。
- **改动位置**：`src/engine/cards.ts` 的 `buildTongshuai156` 按新表重列火杀/闪/桃/南蛮/2 程武器花色点数；
  `createDeck158` 改名 `createDeck160` 并在追加段补齐无懈♦Q、藤甲♠2（新牌 id `junzheng_*`），
  调用点 `pair-match.ts`、`landlord-match.ts` 同步改名；两份模式检查里的 158/141 张数断言改为 160/143。
- **断言**：新增 `checks/repo/_deck-check.ts`（登记进 `checks-manifest.json`），把 156 与 160 的
  「每个牌名 → 全部花色点数」逐张写成期望表比对，并校验 85:47:24 / 85:50:25 的分类张数，
  多出未登记的牌名也会报出。改动前该检查会在上述 6 处全部失败。
- **备注**：新表统率「无懈可击 7」与实际列举的 6 个花色（♣Q♣K♥A♥K♠J♠K）冲突，按 156 总数取 6（用户确认 6 为准）。
  AI 的概率基准（原 `deck-meta.ts` 的单一 `DECK_SIZE = 156` / `KEY_CARD_COUNTS`）改为按本局牌堆取值：
  新增 `DeckMeta` 与 `deckMetaFromDeck` / `deckMetaOf`，建局时把实际牌堆写入 `state.deckMeta`
  （`local-match`、`pair-match`、`landlord-match`、`roguelike-battle` 四处），
  没有 `deckMeta` 的旧局面按模式回退到军争 160（欢乐成双/斗地主）或统率 156；
  `ai-memory`（未知牌池、关键牌概率）、`ai-policy`（牌堆稀薄判断）、`local-ai`（敌方杀数、奇策门槛）、
  `ai-keep-context`（血量压力）改读该基准。108 标准与肉鸽自定义牌堆因此自动按自身构成估概率，不再套 156。
- **验证**：`npm run check`（75 项）、`npm run build`。

#### F-071 张裕【命定】濒死时被自动发动（P1，已修复）

- **文本依据**：命定「限定技，当你进入濒死状态时，**你可以**将体力回复至1点……然后失去除此技能外的所有技能并随机获得三个技能」——是否交出限定技由玩家决定。
- **修复前现象**：`enterDyingState` 在函数开头直接调用 `maybeZhangyuMingding`，满足条件即自动消耗限定技、清空其余技能，玩家没有任何拒绝机会（也看不到求桃）。
- **改动位置**：`dying.ts` 删除开头的自动调用，改为在濒死询问链末尾 `unshift` 一条 `SKILL_ACTIVATE_CONFIRM/zhangyu_mingding`；新增确认回调：确认时取出现有求桃询问的上下文再 `maybeZhangyuMingding`，并用 `clearDyingRescuePrompts` 作废其余救援询问，随后按伤害来源触发受伤后被动；放弃时什么都不做，直接进入求桃。AI 在 `ai-respond-branches.ts` 补分支（手里还有【桃】就先吃桃，留住限定技）。
- **断言**：`_checks-brawl18.ts`「命定：濒死先询问是否发动，不自动接管」（修复前取不到询问且体力已被拉回 1）。
- **验证**：`npm run check -- brawl18`、`npm run check`（76 项）。

#### F-072 SP秦朗【矜谨】自动发动且替伤害来源决定弃牌数（P2，已修复）

- **文本依据**：矜谨「每回合限两次，当你造成或受到伤害后，**你可以**将手牌上限调整至体力值，令伤害来源弃置任意张牌（至多为X张……），然后你摸Y张牌」——发动与否、弃几张都由相应玩家决定。
- **修复前现象**：`maybeQinlangSpJinjin` 直接调整手牌上限、计数次数，并把伤害来源手牌/装备按价值排序后自动弃掉 X 张，玩家既没有确认窗口，也没有「弃几张」的选择。
- **改动位置**：`damage.ts` 改为 `askSkill('qinlang_sp_jinjin')`，只把 X 与来源下标放进询问；`index.ts` 新增 `confirmCaseQinlangSpJinjin`：确认后才计数、调上限，若有牌可弃则向来源发 `SKILL_PICK_CARD/qinlang_sp_jinjin_pick`（`count=X`、`minCount=1`、`allowEquip`，「放弃」视为弃 0 张），再由该分支按实际弃牌数给秦朗补摸；`pending-context.ts` 补 `jinjinSourceIndex / jinjinPickOwnerIndex / jinjinX`。AI 确认条件为「来源是敌方」，选牌分支固定放弃（弃 0 张）。
- **断言**：新增 `_checks-skill-asks.ts`「矜谨：受伤后先询问是否发动」「矜谨：放弃后手牌上限不调整」「矜谨：确认后把弃牌选择交给伤害来源」「矜谨：来源弃 0 张时秦朗摸 X 张」等 8 条。
- **验证**：`node scripts/run-engine-checks.mjs checks/engine/_checks-skill-asks.ts`、`npm run check`（76 项）。

#### F-073 骆统【进谏】自动加/减伤害（P2，已修复）

- **文本依据**：进谏「当你造成或受到伤害时，**你可以**令此伤害+1/-1，然后你本回合下一次造成/受到伤害时，你不能发动此技能且此伤害-1/+1」——第一次是否发动可选，反向修正才是强制。
- **修复前现象**：`dealDamage` 的静态修正块里直接按 `jinjianPenalty` 交替加/减，玩家没有确认机会（种子自对弈里表现为伤害无声变化）。
- **改动位置**：`damage.ts` 把进谏移到静态修正之后，先判断是否处于「反向修正」状态（是则照旧自动结算），否则 `unshift` 询问 `luotong_jinjian_atk/_def` 并 `return`，把当时的伤害参数与 `resumeOpts()` 放进 context；`index.ts` 新增 `resumeLuotongJinjian`，确认时记惩罚并按 ±1 重新调用 `dealDamage`，放弃时原值继续，两者都用 `staticApplied` 标记避免重跑。`pending-context.ts` 补 `luotong*` 字段；AI 造成伤害时只对敌方确认，受到伤害时体力≤2 才确认。
- **断言**：`_checks-skill-asks.ts`「进谏：造成伤害时先询问是否 +1」「进谏：确认后此伤害 +1」「进谏：本回合下一次伤害自动 -1」「进谏：反向修正不再询问」。
- **验证**：同上。

#### F-074 甄姬 / 界甄姬【洛神】首次判定自动进行（P2，已修复）

- **文本依据**：洛神「准备阶段，**你可以**进行判定，若结果为黑色，你获得此牌并可重复此流程」——第一次判定同样可选。
- **修复前现象**：`runTurnStart` 里直接 `state.deck.shift()` 翻判定牌；判红时这张牌白白进弃牌堆，玩家无法拒绝。
- **改动位置**：`turn-start-phase.ts` 把判定/介入/继续逻辑抽成 `beginLuoshen`，准备阶段改为只 `push` 一条 `SKILL_ACTIVATE_CONFIRM/zhenji_luoshen` 询问；确认回调（同文件 `registerSkillResponse`）再调用 `beginLuoshen`，介入与「继续判定」改 `unshift`，保证仍排在判定阶段之前。AI 有牌可判时确认。
- **断言**：`_checks-skills-3.ts`「界洛神：准备阶段先询问是否发动」（修复前没有询问且判定牌已被翻出）；`_checks-skills-3b.ts`「洛神缓释提示涵盖装备区」改为先确认洛神。
- **验证**：`npm run check -- skills-3`、`npm run check -- skills-3b`、`npm run check`（76 项）。

#### F-075 曹爽【托孤】/【擅专】①②、羊徽瑜【劝封】①自动发动（P2，已修复）

- **文本依据**：托孤「其他角色死亡时，你可以令其选择其武将牌上的一个技能……」；擅专「当你对其他角色造成伤害后，你可以将其一张牌置于其判定区」「结束阶段，若本回合未造成过伤害，你可以摸一张牌」；劝封①「其他角色死亡后，你可以失去【弘仪】……」。
- **修复前现象**：托孤直接取死亡角色技能表第一个并授予；擅专①随机取目标牌压判定区、②结束阶段自动摸牌；劝封①自动消耗限定技并失去弘仪，均无确认窗口。
- **改动位置**：`dying.ts` 托孤/劝封①改为 `push` 一条 `SKILL_ACTIVATE_CONFIRM`（托孤把候选技能做成 options，奖励在确认后才结算）；`damage.ts` 擅专①与 `new-brawl-skills.ts` 擅专②改为询问，确认回调再执行原效果；`pending-context.ts` 补 `tuoguVictimIndex / quanfengVictimIndex / shanzhuanTargetIndex`。AI 分支：托孤取第一个非限定技、劝封①确认、擅专两项确认。
- **断言**：`_checks-skills-4b.ts`「擅专①：造成伤害后先询问是否发动 / 未确认前不动目标的牌 / 确认后目标一张牌进入判定区」「擅专②：结束阶段先询问是否发动 / 确认后摸一张」「托孤：死亡结算先询问是否发动 / 未确认前不获得技能 / 确认后获得所选技能」「劝封①：死亡结算先询问是否发动」。
- **验证**：`node scripts/run-engine-checks.mjs checks/engine/_checks-skills-4b.ts`、`npm run check`。

#### F-076 谋淳于琼【领戍】②自动获得弃牌堆的牌（P2，已修复）

- **文本依据**：领戍「每回合首次造成或受到伤害后，你可以随机获得一张本回合进入弃牌堆的牌」——获得是可选的。
- **修复前现象**：`maybeLingshuDamageGain` 直接把随机一张塞进手牌。
- **改动位置**：`damage.ts` 改为先 push 询问，确认回调再随机取牌；AI 有可拿牌时确认。
- **断言**：`_checks-skills-4b.ts`「领戍②：首次伤害后先询问是否发动 / 未确认前不拿牌 / 确认后获得本回合进弃牌堆的牌」。

#### F-077 陆郁生【润微】按阵营自动代选（P2，已修复）

- **文本依据**：润微「一名已受伤角色的弃牌阶段开始时，你可以令其摸一张牌，然后其本阶段手牌上限-1；或令其弃置一张牌，然后其本阶段手牌上限+1」——选项与是否发动都由陆郁生决定，弃哪张由目标决定。
- **修复前现象**：`turn-discard-phase` 直接按友/敌自动摸或弃，且弃牌由引擎取最低价值牌。
- **改动位置**：`turn-discard-phase.ts` 新增 `askDiscardStartSkills / resumeDiscardPhase`，弃牌阶段开始先询问（options：摸/弃/不发动），弃牌选项再向目标发 `SKILL_PICK_CARD`；`brawl15-skills.ts` 的 `maybeLuyushengRunwei` 改为纯结算 `luyushengRunweiApply`。各 `enterDiscardPhase` 调用点在待响应未清空时不结束回合。
- **断言**：`_checks-brawl15.ts`「润微：弃牌阶段开始先询问是否发动」「润微：弃牌由目标自选」等。

#### F-078 星甘宁【锦帆】①引擎代选“铃”（P2，已修复）

- **文本依据**：锦帆「弃牌阶段开始时，你可以将至多三张手牌置于你的武将牌上，称为“铃”（每种花色至多一张）」——置哪几张由玩家决定。
- **修复前现象**：`maybeJinfanPlace` 自动按花色取最低价值一张。
- **改动位置**：`xingganning-skills.ts` 拆分 `jinfanCandidateCards / placeJinfanCards`；`turn-discard-phase.ts` 先询问再发 `SKILL_PICK_CARD`（候选限未占用花色的手牌），重复花色按顺序截掉，避免 AI 反复被驳回。
- **断言**：`_checks-xingganning.ts`「锦帆②：弃牌阶段开始先询问是否发动 / 未确认前不置“铃” / 确认后进入选牌 / 确认并选牌后置“铃”」。

#### F-079 诸葛亮【观星】准备阶段自动观看并排列（P2，已修复）

- **文本依据**：观星「准备阶段，你可以观看牌堆顶X张牌……」。
- **修复前现象**：`runTurnStart` 直接 `splice` 牌堆顶并推入排列询问，玩家无法拒绝。
- **改动位置**：`turn-start-phase.ts` 改为先推 `SKILL_ACTIVATE_CONFIRM/zhugeliang_guanxing`（牌暂存 context），确认后再生效并推 `SKILL_GUANXING_ARRANGE`，放弃则原样放回牌堆顶；AI 牌堆有牌即确认。
- **断言**：`_checks-skills-1.ts`「观星：准备阶段先询问是否发动 / 确认后移出牌堆顶并进入排列」；`_checks-skills-10.ts` 秘会两条改查 `context.skillId`。

#### F-080 保留值与使用值各写一套数字，机会成本与自己手牌的价值脱钩（P2，已修复）

- **文本依据**：AI 的出牌决策本质是「花掉一张牌的保留值，换回它的使用值」，两者必须同量纲。
- **修复前现象**：保留值写在 `staticKeepValue`（桃100/闪90/杀80/酒55）、装备/锦囊各一张表；使用值写在 `BASE_SCORE` 与 `EQUIP_BASE`；机会成本 `holdPenalty` 又是四个硬编码数字（桃20/闪12/无懈20/酒8）。同一张牌在「值得留」和「值得打」两处的排序不一致，转化类技能（龙胆/武圣/活墨/龙怒）换掉一张桃和换掉一张火杀扣一样多。
- **改动位置**：新建单一牌值表 `ai-keep.ts`（`keepBaseOf` / `useValueOf` / `spendCostOf`，属性杀 +6、同栏重复装备 −22）；`local-ai.equipCardValue/trickValue`、`ai-keep-context.staticKeepValue` 改为转调；`ai-policy.holdPenalty` 改为 `spendCostOf`（(保留值−使用值)×0.2，保留最后一张桃/闪/无懈/酒的旧下限）。
- **断言**：`_checks-ai.ts`「属性杀的保留值高于普通杀」「桃与闪的使用值低于保留值」「最后一张桃的机会成本最高，危机中折价」「同栏已是同级装备时下调保留值」「装备栏为空时不下调」；`ai-config` 新增 `keep.*` 四条参数登记。
- **验证**：`npm run check`（76 项全过）。

#### F-081 火杀/雷杀进弃牌堆不扣减「剩余杀数」（P2，已修复）

- **文本依据**：`KEY_CARD_COUNTS.slash = 44` 是全部杀（普通30+雷9+火5），`deck-meta` 的牌名映射本来就是全口径。
- **修复前现象**：`ai-memory.ts` 另有一份「只认普通杀」的映射，弃牌堆里的火杀/雷杀不计入已见牌，`left('slash')` 到中局仍按 44 起算，对手「下一张是否杀得出来」被系统性高估。
- **改动位置**：`deck-meta.ts` 导出 `keyKindOf` 作为唯一口径；`ai-memory` 的牌池扣减、明牌统计、`predictEnemyTurn` 的明牌杀数统一改用它。
- **断言**：`_checks-ai.ts`「弃牌堆里的火杀也扣减剩余杀数」；`_repo/_deck-check.ts`「基线：统率 156 的统计口径与牌堆一致」仍然守住 44。
- **验证**：`npm run check`。

#### F-082 团队桃/无懈概率按各自独立连乘（P2，已修复）

- **文本依据**：同一阵营的存活角色手牌是从**同一个未知牌池**里一次性抽出来的，不是各自独立地抽同一个池子；「暖二连时冷色方共 N 张牌多大概率有桃」应是一次无放回抽样。
- **修复前现象**：`teamResource`、`lethal.rescueChance`、`enemyNegateChance` 都用 `1 - Π(1-p_i)`。牌堆密度低时差别不到 1 个百分点，但残局牌池收缩到二三十张时连乘会明显低估救援/无懈概率（30 张牌 6 张桃、敌方共 15 张时：连乘 0.905，联合 0.993）。
- **改动位置**：`ai-memory.groupAtLeastOne`（总未知张数一次无放回抽样，权重按各人未知张数加权）；`teamResource` 与 `lethal` 的两个函数改调它。
- **断言**：`_checks-ai.ts`「团队桃概率按同一牌池联合估计，高于各自连乘」「团队联合概率仍在 [0,1]」；既有「团队桃概率高于任一单人」「阵亡队友的桃不计入团队资源」保持通过。
- **验证**：`npm run check`。

#### F-083 卖血将的留牌倾向把郭嘉写成「留闪留桃」（P2，已修复）

- **文本依据**：郭嘉【遗计】「每受到 1 点伤害后，可以摸两张牌」——受击本身有收益，郭嘉不该像其他人那样靠【闪】躲；但必须活着继续卖，【桃】要留。文本是权威（`generals.ts`）。
- **修复前现象**：`hand-tendency` 的「卖血/受击收益」规则把 `guojia_yiji` 与曹操/夏侯惇/孙策并列，统一 `{dodge:1.15, peach:1.15}`，等于让 AI 认为郭嘉最想留闪。
- **改动位置**：`hand-tendency.ts` 拆出 `guojia_*_yiji` 规则 `{peach:1.3, dodge:0.85}`，与曹操/夏侯惇/孙策的「先保命再卖血」区分。
- **断言**：`_checks-ai.ts`「郭嘉留桃不留闪：桃权重 > 1，闪权重 < 1」「普通武将没有花色偏好」。
- **验证**：`npm run check`。

#### F-084 手牌模型没有花色维度，倾国/龙胆的替代闪也不计入（P2，已修复）

- **文本依据**：甄姬【倾国】「你可以将一张黑色手牌当【闪】使用或打出」；赵云【龙胆】「你可以将一张【杀】当【闪】…使用或打出」。猜「这个人闪不闪得住」只数实体【闪】会系统性低估她们。
- **修复前现象**：`HandTendency` 只有杀/闪/桃/无懈/其它五个维度，`ai-determinize` 与 `ai-memory` 各写一份牌型映射（且一份认火杀、一份不认）；甄姬被当成「只有 24 张闪可数」的普通武将。
- **改动位置**：`hand-tendency.ts` 增加 `red/black` 两个维度与统一分类器 `cardTendencyKind/cardColorWeight/cardTendencyWeight`（闪/桃在牌堆里全是红牌，不叠花色）；`DODGE_ALIAS_RULES` 登记倾国（黑牌，willingness 0.6）/龙胆（杀，0.7）；`ai-memory` 把替代牌并成「等效张数+等效权重」走同一套无放回模型；`ai-determinize` 的发牌权重改调同一分类器。`deck-meta` 补 `DECK_BLACK_RATIO` / `KIND_BLACK_SHARE`，`poolView` 由此反推未知池黑牌数。
- **断言**：`_checks-ai.ts`「甄姬留黑牌：黑牌权重 > 1，红牌权重 < 1」「倾国让甄姬的闪避估计显著高于普通武将」；`_repo/_deck-check.ts`「统率 156 / 军争 160：黑牌占比与基准一致」「每类关键牌的黑牌占比与牌堆一致」。
- **验证**：`npm run check`。

#### F-085 弃牌阶段的「超量弃置」是公开信息，但没有进入手牌模型（P3，已修复）

- **文本依据**：弃牌阶段被迫弃牌，说明手里这类牌不止一张（弃桃则大概率还有桃）；弃无懈说明整手牌的质量都在无懈之上（牌很好）。推理单向：只抬高「仍有这类牌」，不做反向推断。
- **修复前现象**：`handleDiscard` 只把牌送进弃牌堆，AI 侧只有 `poolView` 的牌数扣减与「没出牌」的折减，没有任何正向证据。
- **改动位置**：`public-events.ts` 新增 `noteSurplusDiscard / surplusOf / surplusWeightOf / exportSurplus / importSurplus`（有效窗口 1 回合、空手即作废）；`turn-discard-phase.handleDiscard` 记录弃掉的桃/无懈/闪；`hand-tendency.SURPLUS_BOOST` 给出抬高系数（弃桃 peach +0.55；弃无懈 negate +0.4、闪 +0.2…）；`ai-memory` 与 `ai-determinize` 都把它乘进权重（估计与采样同一个模型），`ai-mcts` 的世界克隆携带该台账。
- **断言**：`_checks-ai.ts`「弃过桃抬高“仍有桃”的估计」「弃过无懈抬高“牌很好”的闪估计」「弃牌证据两个回合后失效」。
- **验证**：`npm run check`。

#### F-086 同一装备栏的重复装备按原值计（P3，已修复）

- **文本依据**：装备栏同一格只能穿一件，手里第二张八卦阵只有「换装料」价值。
- **修复前现象**：`staticKeepValue` 只看装备本身强弱，手里两张八卦阵都被算成 95，弃牌阶段会先丢【闪】。
- **改动位置**：`ai-keep.duplicateEquipPenalty`（同栏已穿着同级或更强装备时 −22），在 `ai-keep-context.contextualKeepValue` 的 `duplicateModel` 分支里生效。
- **断言**：`_checks-ai.ts`「同栏已是同级装备时下调保留值」「装备栏为空时不下调」。
- **验证**：`npm run check`。

#### F-087 陷阵无视防具，AI 仍把八卦阵当【闪】打（P2，已修复）

- **文本依据**：陷阵（高顺）「此【杀】无视防具」；八卦阵是防具，靠判定成功「视为使用一张【闪】」——被无视防具的【杀】指向时不能再用它响应。
- **修复前现象**：`selfplay:bug` 种子 4200–4399 批次里，seed=4372 在响应窗口选了「八卦阵」，引擎拒绝：`respond：【陷阵】无视防具，无法使用八卦阵`。
- **只读探针输出**：`npm run repro -- --seed=4372 --pool=brawl --fast --dump=.batch/repro-4372.json`，dump 的 `rejected.reason` 即为上面那句（栈顶 `handleRespond`）。
- **根因**（已确认）：候选层只判了青釭剑（`qinggang`），没有判陷阵。结算层 `handleDodgeResponse` 里两条都写了「八卦阵不能用」，候选层只覆盖了其中一条——属 AGENTS 分类里的「AI 与引擎合法性不一致」。
- **改动位置**：`ai-respond-branches.ts` 把 `qinggang` 合成 `armorIgnored = qinggang || xianzhenIgnoresArmor(state, attacker, target)`，八卦阵候选的守卫改用它；`xianzhenIgnoresArmor` 直接复用引擎同一份判定（自带回合序号与目标校验）。
- **断言**：`_checks-ai.ts`「陷阵：候选层不把八卦阵列为【闪】来源」+「对照：未发动陷阵时八卦阵仍是候选」（后者防「本来就没候选」造成的假通过）。
- **验证**：`npm run repro -- --seed=4372 --pool=brawl --fast` → `rejected=0`；`npm run check` 76 项全过。

#### F-088 神鲁肃的用牌候选带着过期距离（P2，已修复）

- **文本依据**：一张牌能否指定目标，取决于**结算时**的攻击范围与距离；目标刚获得 +1 马、或自己武器离场，范围会变。
- **修复前现象**：同批次 seed=4251，AI 选了 `use_card` 被拒：`【神鲁肃】距离太远（距离2（基础1，目标+1马+1），攻击范围1）`——候选层认为在范围内，结算层算出超距。
- **只读探针输出**：`npm run repro -- --seed=4251 --pool=brawl --fast --dump=.batch/repro-4251.json`，dump 的 `rejected.reason` 同上。
- **根因**：不是候选层缓存过期，而是 `handleSlashUse` 把距离校验放在「指定目标后」技能钩子之后，钩子改完体力/装备（`目标+1马` 这类距离修正随之变化）再判范围，与候选层的口径必然分叉。详见 F-094。
- **改动位置**：与 F-094 同一处（`game-actions/index.ts` 的 `handleSlashUse`：枪舞 + 距离校验上移到追击/誓仇/威风之前）。
- **断言**：F-094 的三条（`_checks-ai.ts`）直接覆盖「目标 +1 马后原候选失效」这一场景。
- **验证**：`npm run repro -- --seed=4251 --pool=brawl --fast` → `ok=True steps=268 rejected=0`；同批种子段（4000–4199、5200–5399）复跑无该签名。

#### F-089 流派表只覆盖乱斗池 330 名，「类型基线」对经典池 47 名不生效（P2，已修复）

- **文本依据**：留牌倾向的第一层是「按武将类型给的基线」（菜刀留杀、防御留闪桃、回复留桃）。类型基线查的是 `general-archetypes.ts`，查不到表就没有基线，只剩技能个案修正。
- **修复前现象**：`general-archetypes.ts` 有 330 行，`generals.ts` 有 377 名武将，缺 47 名全部落在 2013 经典（32）、平衡版新增（6）、拓展版新增（9）。这 47 名在对手手牌模型里默认全维度为 1，只有技能个案规则能改——例如曹操的【闪】权重不吃「防御」基线，刘备的【桃】不吃「辅助」基线。`_archetypes-check.ts` 只 `console.log` 未覆盖名单，不算失败，缺口一直静默存在。
- **只读探针输出**：按 `GENERAL_ARCHETYPE_LIST` 与 `GENERALS` 求差集，未覆盖 47 名；`handTendencyOf(caocao)` 在旧版本只有奸雄规则（闪/桃 1.15），补表后叠上「防御」基线为闪 1.265 / 桃 1.242。
- **改动位置**：`general-archetypes.ts` 表尾「基础池补齐（2013/平衡/平衡拓展，47 名）」块，主分类沿用 `generals.ts` 的版内类型注释、子流派取最贴近的一档；`_archetypes-check.ts` 同步各档人数（4/65/85/72/44/58/37/12 = 377）、指纹 `53505e8d`，并把「每名武将都有流派登记」改成硬断言。
- **验证**：`node scripts/run-engine-checks.mjs checks/engine/_archetypes-check.ts`、`npm run check`。
- **遗留**：这 47 名只写了主分类 + 子流派，没有副标签（`ARCHETYPE_EXTRA_TAGS` 仍是 82 名 / 126 标签），等 `docs/武将标签/generals-tags.xlsx` 的权威口径再补。

#### F-090 空城诸葛的无懈方向搞反了：留牌本身就是破空城（P2，已修复）

- **文本依据**：空城「若你没有手牌，你不能成为【杀】或【决斗】的目标」。手里留一张无懈就破掉空城；但无懈的价值不只在自保——队友被【乐不思蜀】【决斗】压着时，这张无懈能解掉整个团队的麻烦。作者口径：看他本人是不是团队被集火对象，队友嘲讽更高就该留。
- **修复前现象**：`TENDENCY_RULES` 把 `zhugeliang_kongcheng` 与黄月英/荀攸并列在「锦囊流」，`{negate: 1.25, other: 1.15}`，等于认为空城诸葛更可能留无懈；`docs/keep-tendency.md` 上一版把它标为存疑。自打牌一侧同样没有对应取舍，弃牌阶段不会为了空城主动打空。
- **只读探针输出**：`handTendencyOf(zhugeliang_kongcheng).negate = 1.25`；新增 `focusMargin` 后，`build(['sunquan','huatuo','caocao'], ['zhugeliang','lvbu','zhangfei'])` 里 `focusMargin(诸葛亮) < 0`、`focusMargin(吕布) = -7`（张飞咆哮的主动能力最高，两人都排在他后面）。
- **改动位置**：`ai-taunt.focusMargin`；`hand-tendency.TendencyContext` 与规则 `focus` 分支（空城从锦囊流拆出：`weight {peach:1.05}`，`sheltered {negate:1.3, slash:1.1, peach:1.2, other:1.05}` / `focused {negate:0.8, other:0.95, peach:1.05}`）；`ai-memory.guessHand` 与 `ai-determinize` 发牌传同一份 focus 上下文；`ai-keep-context.teamFocus` + `kongchengFocusDelta`（被掩护：无懈 +8 / 桃 +6 / 杀 +4 / 散牌 +2；集火：无懈 −10 / 散牌 −6 / 杀 −4 / 桃 +2）。
- **第二轮补充（作者口径）**：留牌不只无懈——被掩护时桃是团队资源、杀是下回合的行动力，都要留；只有被集火时才先打空，但桃仍留最后一张（空城只挡【杀】和【决斗】）。
- **断言**：`_checks-ai.ts`「空城：队友嘲讽更高时留无懈」「空城：本人被集火时压低无懈」「空城：没有集火上下文时退回中性」「空城：被掩护时桃也留」「空城：被掩护时留杀保下回合行动」「空城：被集火时散牌比被掩护时更早出，但桃仍不压低」；`kongchengFocusDelta` 的无懈/桃/杀三条与「不对其他武将生效」；`focusMargin` 的正负语义两条。
- **验证**：`npm run check`。

#### F-091 AI 在【分敌】的响应窗口里打了未展示的牌（P2，已修复）

- **文本依据**：闪朱儁【分敌】——「你可以展示该角色的至多X张手牌…直到此【杀】结算结束，其只能使用或打出这些牌」；结算层校验里明确写了「只能使用或打出展示过的牌」。
- **修复前现象**：`selfplay:bug` 种子 4400–4599 批次 seed=4581 被拒：`respond：【分敌】：只能使用或打出展示过的牌`。同一句在上一批（2026-12-03，seed 4131）也出现过，属既有问题，不是「类型基线/空城」那批改动引入。
- **只读探针输出**：`npm run repro -- --seed=4581 --pool=brawl --fast --dump=.batch/bug-20261204-034032/repro-4581.json`，dump 的 `rejected.reason` 即上面那句（栈：`handleRespond <- finishRespond <- aiRespond`）。
- **根因**（已确认，两条并列）：①候选层 `pickDodge` 从整手牌里挑闪，不认识展示集合；②展示期间 AI 还会选八卦阵这类**不带牌的动作**，而结算层 `handleDodgeResponse` 把「有动作但没 cardId」也判成违规（`!giveUp && !data.cardId`）——所以只过滤闪的来源还不够。
- **改动位置**：`ai-respond-helpers.fendiDodgeLimit(state, targetIndex, attackCardId)` 与引擎同一条口径（攻击方 `fendiSlashId === attackCard?.id`、`fendiTargetIndex === 本人`，返回允许的牌 id 列表或 `null`）；`pickDodge(state, index, allowed?)` 只在允许集合里挑（含倾国/龙胆/龙魂的转换路径）；`ai-respond-branches` 在分敌期间不把八卦阵列为候选；`local-ai.aiRespond` 在各分支产完 payload 后统一收口——分敌生效时凡不是「放弃」的 payload 一律降级成 `decline`。
- **断言**：`_checks-ai.ts`「分敌：只从展示过的牌里挑【闪】（未展示的那张留在手里）」「分敌：展示期间不拿八卦阵这类不带牌的动作顶」「对照：没有分敌限制时 pickDodge 照常返回【闪】」「对照：攻击牌对不上分敌标记时不加限制」「对照：对不上标记时不显示别人的展示牌」。
- **验证**：`npm run repro -- --seed=4581 --pool=brawl --fast` → `rejected=0`；200 局（种子 4600–4799）0 拒绝；`npm run check` 76 项全过。
- **遗留**：结算层把「不带牌的动作」一律当违规，语义上八卦阵并不算「使用或打出牌」。本轮按引擎现状对齐 AI（不动规则）；若作者认为八卦阵应当可用，需要改 `dodge-response.ts` 的分敌判定并对调断言。

#### F-092 AI 在次数已满时仍提交【杀】候选（P2，已修复）

- **文本依据**：出牌阶段「每回合限用一张【杀】」（咆哮/连弩/陷阵等技能才放宽）。候选层若按放宽后的口径给候选，结算层仍按当前配额判，就会对不上。
- **修复前现象**：`selfplay:bug` 种子 4600–4799 批次 seed=4783 被拒：`use_card：每回合最多使用 1 张【杀】`。本批新增暴露，前两批（4000–4199、4400–4599）未出现。
- **只读探针输出**：`npm run repro -- --seed=4783 --pool=brawl --fast --dump=.batch/repro-4783.json`，`rejected.reason` 即上面那句（栈：`handleUseCard <- use <- aiPlayOne <- aiAct`）。放宽 `_batch-game.ts` 的 `engineOutput` 记录条件后取得两行证据：
  `[slash-deny] {"gid":"luxun_mou","used":1,"quota":1,"cardId":"card_15","ignoresQuota":false,"targets":[1]}`
  `[use-deny] {... "info":{"usable":true,"targets":[0,1,2,3,4]}, "quota":1,"used":1, "reason":{"error":"每回合最多使用 1 张【杀】"}}`
  即：报价层说可用、结算层说超限，同一张、同一时点。
- **根因**：逐北（谋陆逊）这类「不计次数」豁免是**看目标**的（`targets.some(t => t.damageTakenThisTurn > 0 || t.handEmptiedTurn === turnSerial)`）。`legal-actions.cardUseInfoCore` 把**全部候选目标**一起喂给 `slashIgnoresQuota`，只要有一个目标享受豁免就整张牌报「可用」；玩家随后选了另一个目标，结算层只拿实际目标算 → 判超限。同类的目标相关豁免还有雄乱 / 立牧 / 文灿 / 武圣② / 掠城 / 陷阵 / 陇骁。
- **改动位置**：
  - `client/src/engine/legal-actions.ts` 的 `cardUseInfoCore` 的 `isSlashLikeCard` 分支：先按距离/目标规则算出 `targets`，次数还有剩就直接全给；次数用完则**逐目标**问 `slashIgnoresQuota(state, active, card, [state.generals[i]])`，只保留真享受豁免的目标，筛空才回「本回合使用【杀】的次数已用完」。旧的「整组判一次豁免」分支删除。
  - `client/src/engine/local-ai.ts` 的 `canAttack`：同样改成 `inRangeFoes.some(f => slashIgnoresQuota(..., [f.g]))`，避免「只有一个敌人受豁免」时误判为这一回合还能出杀。
- **断言**：`client/checks/engine/_checks-ai.ts` 末尾三条 —— 谋陆逊 `attackUsedThisTurn=1`，同一张【杀】的 `cardUseInfo` 只剩「本回合受过伤」的 target（原来会连同没受伤的队友一起报价）；对没受伤的目标 `handleUseCard` 回「每回合最多」；对受过伤的目标照常出杀。前两条在修复前必失败。
- **验证**：`npx tsc --noEmit` 通过；`node scripts/run-engine-checks.mjs checks/engine/_checks-ai.ts` 三条通过；`repro --seed=4783` → `rejected=0`；`npm run check` 76 项通过（345.7s）。
- **遗留**：~~`index.ts` 的 `handleWushengAttack`（约 3786 行）另写了一份 `maxAttacks` 求和，口径与 `base.slashQuota` 不同源~~ —— 已统一，见 F-100。


#### F-093 候选层把「需要两名目标」的【借刀杀人】只报一名目标（P3，已修复）

- **文本依据**：借刀杀人 = 指定一名持械角色，令其对另一名你指定的角色使用【杀】——目标必须两名。
- **修复前现象**：`selfplay:bug` 种子 5200–5399 批次 seed=5343 被拒：`use_card：借刀杀人需要指定两名目标`（栈：`handleUseCard <- use <- offer.kind <- aiPlayOne <- aiAct`）。
- **根因**（已取证，两处叠加）：
  1. 借刀在 `legal-actions` 里既不在 `ENGINE_TARGET_TRICKS` 也不在 `OTHER_TARGET_TARGET_TRICKS`，落到 `cardUseInfoCore` 文末兜底「未列入的锦囊 → usable:true, targets:[]」，`use()` 里 `info.targets.length > 0` 的子集校验永远为假，报价必被放行。
  2. 报价确实报了两名目标（探针：`key=borrow_sword`、`targets=[4,3]`），但【流转】（刘巴：其他角色于摸牌阶段外获得的牌无法对其使用）在 `card-use.ts` 的结算分支里用 `targets.splice` **静默剔掉刘巴**，两名剩一名，触发 `handleTrickCard` 的 `if (targets.length !== 2) return { error: '借刀杀人需要指定两名目标' }`。
- **只读探针输出**：文件探针（`console.*` 在 `_batch-game.ts` 被劫持，只能 `appendFileSync`）确认候选 `targets=[4,3]`、引擎收到 `[3]`；dump idx4=`liuba`（持冰剑、手牌含 borrow_sword），idx3=华雄。
- **改动位置**：
  - `legal-actions.ts` 新增 `liubaBlocks(state, active, card, index)`（`card.liubaBlockTurn === state.turnSerial` + 目标有 `liuba_liuzhuan` + 非自己），`cardUseInfoOutsideAction` 改为 `info.targets.filter(i => !liubaBlocks(...))`；新增导出 `trickTargetAllowed` 与 `borrowSwordPairOk(state, active, card, holderIndex, victimIndex)`（非借刀牌先 spread 成借刀形，帷幕同形；校验两人存活互异、非同自己、持刀者有武器、双目标过 `trickTargetAllowed`、被杀者在持刀者 `getAttackRange(...).inRange` 内）。
  - `cardUseInfoCore` 新增 `BORROW_SWORD` 分支：只报持刀者（存在 `j≠i` 使 `borrowSwordPairOk` 成立），空则 `usable:false / reason:'没有可被借刀的持武器角色'`——借刀不再落兜底。
  - `local-ai.ts` 的 `use()` 新增 `borrowLike`（`card.name === BORROW_SWORD || extra?.weimu === true`）：目标数必须 2 且 `borrowSwordPairOk` 通过，跳过「目标必须在 `info.targets` 内」的子集校验；`borrow_sword` / `weimu_borrow` 两处报价改调 `borrowSwordPairOk`。
- **断言**：`client/checks/engine/_checks-ai.ts` 新增四条 —— 被流转封锁的刘巴不出现在借刀候选里；同局面去掉封锁标记后刘巴照常被报；`borrowSwordPairOk` 与封锁状态同口径；带 `[3,4]` 直调 `handleUseCard` 仍回「两名目标」（证明结算层会剔人，候选层必须先扣）。第一条在修复前必失败（旧实现 targets 恒为空）。
- **验证**：`npm run repro -- --seed=5343 --pool=brawl --fast` → `ok=True steps=206 rejected=0`；`_checks-ai.ts` 全文件通过。

#### F-094 界华佗出牌时把「攻击范围外」的角色当合法目标（P3，已修复）

- **文本依据**：【杀】只能指定攻击范围内的角色；`handleSlashUse` 的距离校验必须以**指定目标时**的状态为准，不能等「指定目标后」的技能钩子改完状态再算。
- **修复前现象**：同批次 seed=5239 被拒：`use_card：【界华佗】距离太远（距离2（基础2），攻击范围1）`；dump 的 step 585 `chosen: slash` / `plan: burst`。
- **只读探针输出**：引擎侧打点（`before-dispatch` / `slashuse-entry` / `after-zhuiji` / `range-check`）显示进入 `handleSlashUse` 时 hp 数组 `[2,5,1,4,2,2]`，跑完「指定目标后」的钩子链后变 `[2,5,1,4,3,2]`——目标体力在**距离校验之前**就被改了；AI 候选侧同一回合 `machao_sp`(hp2) 对 `huatuo_jie`(hp2) 因【追击】「目标体力 ≤ 自己」缩到距离 1、`inRange:true`，结算侧却按改后状态算出 `distance 2 / range 1`。
- **根因**：`handleSlashUse` 把攻击距离校验放在「指定目标后」技能钩子（追击 / 誓仇 / 威风 / 枪舞）**之后**。这些钩子会改目标体力/装备，用改后状态判范围，就出现「候选层说在范围内、结算层说超距」。
- **改动位置**：`game-actions/index.ts` 的 `handleSlashUse`——`applyQiangwuOnSlash`（只改牌面标记）与整段攻击距离检查上移到 `maybeMachaoSpZhuiji` / `noteShichouSlash` / `maybeZhangliaoXingWeifeng` 之前；顺序变为 空城/謇谔/陷阵/冲阵 → 枪舞 → 距离校验 → 追击/誓仇/威风，并加注释说明为什么按声明时状态判范围。
- **断言**：`client/checks/engine/_checks-ai.ts` 新增三条 —— 目标挂 +1 马时本张杀本来超距（`getAttackRange` 给出 `distance 2 / range 1`）；`handleUseCard` 回「距离太远」（追击拆掉同花色 +1 马也不能让这张杀变合法，修复前会通过）；去掉这匹马时同一张杀照常可用（排除「本来就用不了」的假通过）。
- **验证**：`npm run repro -- --seed=5239 --pool=brawl --fast` → `ok=True steps=286 rejected=0`（步数由 594 降到 286 是修复后选择序列变化所致）。
- **同类合并**：F-088（神鲁肃 seed=4251）走的是同一条路径（`距离2（基础1，目标+1马+1）`），同一处改序后复跑 `ok=True steps=268 rejected=0`，F-088 一并关闭。

#### F-095 謇谔免疫的角色仍被报成用牌目标（P3，已修复）

- **文本依据**：謇谔②（陆凯）「当你抵消牌后，你本回合不能再成为所有角色使用牌的目标」。
- **修复前现象**：`selfplay:bug` 种子 5600–5799 批次 seed=5709 被拒：`use_card：【陆凯】发动【謇谔】，本回合不能成为牌的目标`（栈：`handleUseCard <- use <- offer.kind <- aiPlayOne <- aiAct`）。
- **只读探针输出**：`npm run repro -- --seed=5709 --pool=brawl --fast` 的 `rejected[0].reason` 即上面那句；同一步 AI 报出的是指向陆凯的【杀】目标。
- **根因**：结算层三处（`handleSlashUse` 约 3108、`handleTrickCard` 约 4561、`duelTargetBlockReason` 约 960）都会拒绝指向 `jianEImmuneThisTurn === true` 角色（自己除外）的牌，但候选层 `legal-actions.targetAllowed` 没有对应过滤——少一条与结算层同源的判据。
- **改动位置**：`legal-actions.ts` 的 `targetAllowed`，在 `forbiddenTargetIndex` 之后新增 `if (target !== active && target.jianEImmuneThisTurn === true) return false`（注释标明与 F-095 同源）。
- **断言**：`client/checks/engine/_checks-ai.ts` 新增三条 —— 免疫标记下【杀】的候选目标不含陆凯；去掉标记后照常报；带该目标直调 `handleUseCard` 回「謇谔」（证明结算层确实会拒）。第一条在修复前必失败。
- **验证**：`npm run repro -- --seed=5709 --pool=brawl --fast` → `ok=True steps=371 rejected=0`；`_checks-ai.ts` 全文件通过。

#### F-096 纠思（刘衿刘佩）在【杀】配额用完后仍被报价，且拒绝前已先付翻面代价（P3，已修复）

- **文本依据**：纠思 =「翻面，视为使用一张【杀】」；视为使用的【杀】与实体【杀】同占每回合次数上限。代价（翻面 + 本回合限一次）只能在本张【杀】真正成立时付出。
- **修复前现象**：`selfplay:bug` 种子 6000–6199 批次 seed=6111 被拒：`use_skill：每回合最多使用 1 张【杀】`（栈 `handleUseSkill <- useSkill <- aiPlayOne <- aiAct`）。
- **只读探针输出**：四个候选拒绝点（激将 / 透髓 / 娴婉 / 通用杀路径）逐个打点，只有通用路径命中；栈为 `handleSlashUse <- handleBasicCard <- useVirtualSlash <- runLiujinJiusi`，`used=1 quota=1`。即扣了次数的是纠思，不是任何一个具名技能。
- **根因**（两层，同属「AI 与引擎合法性不一致」）：
  1. `local-ai.ts` 的纠思报价只判「能斩杀 + 本回合没发动 + 未翻面」，没有判 `canAttack`，额度用完仍照报。
  2. `brawl3-skills.ts` 的 `runLiujinJiusi` 先写 `flipped = true` / `jiusiTurn = turnSerial` 再调 `useVirtualSlash`；被引擎拒绝时状态不回滚，翻面白付、本回合这一次也作废。
- **改动位置**：`game-actions/brawl3-skills.ts`（`runLiujinJiusi` 记住 `prevFlipped / prevTurn`，`useVirtualSlash` 报错时回滚再返回该错误）；`local-ai.ts`（纠思报价条件追加 `&& canAttack`）。
- **断言**：`client/checks/engine/_checks-skills-4b.ts` 新增三条 —— `attackUsedThisTurn=1 / slashQuota=1` 时 `handleUseSkill('liujin_liupei_jiusi')` 回「每回合最多使用 1 张【杀】」；被拒后 `flipped` 仍为 false；被拒后 `jiusiTurn` 不等于本回合序号。后两条在修复前必失败。
- **验证**：`npx tsc --noEmit` 通过；`_checks-skills-4b.ts` 全文件通过；`repro --seed=6111` → `ok=true steps=397 rejected=0`。

#### F-097 求援（界伏皇后）追加的目标仍按使用者自选目标校验距离，导致整张牌反复重试、自对弈卡死（P2，已修复）

- **文本依据**：求援 =「你可以令另一名其他角色也成为此牌的目标」——追加目标由伏皇后指定，使用者既没选择它、也不该按自己的攻击范围筛掉它；【短兵】的「额外目标须在距离1以内」同理只约束自选。
- **修复前现象**：同批次 seed=6087 单局超时 30s，日志尾部是「【界伏皇后】可发动【求援】→【界黄盖】成为额外目标 →【求援】【短兵】额外目标须在距离1以内」无限循环。
- **只读探针输出**：`repro --seed=6087` 退出码 1、dump 里 `final.log` 尾部同一组三行重复上千次；改成直接检查第二条 `handleSlashUse` 距离分支后，日志出现 `【求援】【华佗】距离太远（距离3（基础3），攻击范围1）`——追加目标同时被「攻击范围」和「短兵」两道校验拦下。
- **根因**：`resumeXuanqiuUse` 把追加目标塞回 `dispatchCardUse` 再走一次 `handleSlashUse` 的完整校验；校验层不认识「这个目标是求援强加的」，按自选目标判距离/短兵，整张牌被拒后牌留在手里，AI 下个决策又重试同一次用牌。
- **改动位置**：`transient-marks.ts` 新增 `GeneralInstance.xuanqiuForcedTarget`（记录本次用牌被求援强加的目标下标）；`game-actions/index.ts` 的 `resumeXuanqiuUse` 在 dispatch 前后设置/清理该字段，并在报错时**退回原目标再结算一次**作为兜底（保证用牌一定前进）；`handleSlashUse` 的攻击范围循环与【短兵】距离校验都对 `xuanqiuForcedTarget` 放行。
- **断言**：`client/checks/engine/_checks-engine-rules.ts` 新增三条（丁奉持短兵、杀伏皇后、华佗在距离3且无同类牌可交）——用牌后压入求援询问；选中华佗并拒交后，`distance>1` 的华佗仍拿到 DODGE 询问；该【杀】离开手牌不再重试。后两条在修复前必失败（旧实现直接回「距离太远」）。
- **验证**：`repro --seed=6087` → `ok=true steps=297 rejected=0`；`_checks-engine-rules.ts` 全文件通过。

#### F-098 义烈（周处）在完杀回合里仍拿红色牌对【闪】（P3，已修复）

- **文本依据**：完杀（SP贾诩）「你的回合内，除濒死角色外，所有其他角色的红色基本牌均视为【杀】」——被改写的是**牌**，不只是手牌：义烈/赈赡这类「注入一张虚拟基本牌再走原响应分支」的技能，变出来的牌继承所选牌的颜色，红色的一对变出的【闪】同样是红色基本牌，不能当【闪】打出。
- **修复前现象**：`selfplay:bug` 种子 6200–6399 批次 seed=6264 被拒：`respond：【完杀】：红色基本牌视为【杀】，不能当【闪】使用`。
- **只读探针输出**：`dodge-response.ts` 与 `local-ai.ts` 双打点后，dump 的 `data` 为 `{"cardIds":["card_52","card_57"],"cardId":"yilie_15_2_255"}`，`hand` 里唯一匹配的是 `yilie_15_2_255:dodge:diamond7`——拒绝对象是义烈注入的**虚拟【闪】**，不是手牌里的实体【闪】。
- **根因**：`ai-respond-helpers.ts` 的 `pickYiliePair` 只按「最便宜的同色对」挑，不看这个颜色变出来的牌在当前状态下还是不是【闪】；红色那对进入结算层就被完杀改写。
- **改动位置**：`pickYiliePair` 增加颜色过滤——`name` 为 `dodge`/`peach` 且 `wanshaSpApplies(state, g)` 时只挑黑色对（黑色基本牌不被完杀改写）；当【杀】用（`name='sha'`）不受影响。
- **断言**：`client/checks/engine/_checks-ai.ts` 新增两条（SP贾诩在 0 号位当回合角色、周处 3 号位，手里红/黑各一对）——义烈当【闪】只报黑色对（修复前会报红色对）；同一局面只留红色对时当【杀】照常可用（排除「一律禁红」的假通过）。
- **验证**：`npx tsc --noEmit` 通过；`_checks-ai.ts` 全文件通过；`repro --seed=6264` → `ok=true steps=204 rejected=0`。

#### F-099 分敌（闪朱儁）把八卦阵一并挡掉，且纯 cardId 响应绕过展示校验（P3，已修复）

- **文本依据**：分敌 =「当你使用【杀】指定唯一目标后……直到此【杀】结算结束，其只能使用或打出这些牌」——被限制的是**手牌**。八卦阵是「打出【闪】」时进行判定，不交任何手牌；傲才/嚣翻读牌堆、卫境/镇御/娴婉这类不带手牌的动作同理，不受分敌约束（作者口径 2026-12-04）。
- **修复前现象**：`dodge-response.ts` 的分敌守卫写成「任何非放弃动作 + 无 cardId 一律拒」，八卦阵响应被引擎驳回；AI 侧 `ai-respond-branches.ts` 的八卦阵候选条件是 `fendiLimited === null`，分敌期间根本不会报价，玩家与 AI 两侧都变成「分敌必中」。同一处守卫的 `giveUp` 判定还把「只带 cardId」的响应当成放弃，跳过了展示校验（反向漏洞）。
- **只读探针输出**：分敌局面下 `handleRespond({action:'eight_trigrams'})` 返回 `{error:'分敌：只能使用展示过的手牌'}`；对照局面（`fendiCardIds` 为空、目标手里有未展示的【闪】）交该手牌返回 `ok`。
- **根因**：守卫用「有没有 cardId」代替「有没有交手牌」，把「不使用手牌的响应」与「非法响应」混为一谈；`giveUp` 的判定条件同样只看了 `action` 与 `cardId`，漏掉 `cardIds` 数组。
- **改动位置**：
  - `game-actions/dodge-response.ts`：`giveUp = !action && !data.cardId && (data.cardIds ?? []).length === 0`；带 `cardId` 时校验在 `fendiCardIds` 内；`action === 'yilie'` 时要求 `cardIds` 全部在展示集合内；其余不带手牌的动作（八卦阵/傲才/嚣翻/卫境/镇御/娴婉/饰非等）放行。
  - `ai-respond-branches.ts`：八卦阵候选条件删除 `fendiLimited === null`，分敌期间先判八卦。
  - `local-ai.ts`：分敌收口守卫改为只清掉「cardId/cardIds 不在展示集合」的 payload，不再把整个响应改成 decline。
- **断言**：`client/checks/engine/_checks-skills-4b.ts` 新增两条 —— 分敌中 `handleRespond({action:'eight_trigrams'})` 不被拒；对照局面交未展示的手牌仍被拒（守住「手牌确实受限」）。`client/checks/engine/_checks-ai.ts` 原「分敌期间不拿八卦阵顶」断言翻转为「展示期间八卦阵仍是候选」。
- **验证**：`npx tsc --noEmit` 通过；`_checks-skills-4b.ts`、`_checks-ai.ts` 全文件通过；`npm run check` 76 项通过（271.8s）；`selfplay:bug` 种子 6400–6599（200 局）0 拒绝 / 0 超时 / 0 崩溃（`.batch/bug-20261204-153850/summary.txt`）。

#### F-100 武圣当【杀】自算次数口径，与其它【杀】路径不同源（P3，已修复）

- **文本依据**：武圣「你可以将一张红色牌当【杀】使用或打出」——当【杀】使用就是一张【杀】，次数限制与普通【杀】同一口径（`cannotSlashTurn`、怀兵减额、连弩/咆哮放宽、影标记等都要一起算）。
- **修复前现象**：`game-actions/index.ts` 的 `handleWushengAttack` 自己求和 `maxAttacks`（基础 1 / 连弩咆哮不限 / 加减项），缺 `cannotSlashTurn`、`huaibingCount`、`yingMark`：本回合被禁止出杀时，武圣红牌当杀仍被放行。
- **只读探针输出**：`cannotSlashTurn` 局面下 `handleUseCard({extra:{wusheng:true}})` 返回 `ok` 并进入【闪】询问；改用其它【杀】路径的同一局面返回「本回合不能使用【杀】」。
- **根因**：同一条规则在 `base.slashQuota` 与 `index.handleWushengAttack` 各写一份，后者是早期实现，后续新增的禁用/减额项没有同步。
- **改动位置**：`game-actions/index.ts` 的 `handleWushengAttack` 改为 `const maxAttacks = slashQuotaThisTurn(state, general)`，保留 `slashIgnoresQuota` + `slashQuotaApplies` 两个判据，注释标注 F-092/F-100。
- **断言**：`client/checks/engine/_checks-engine-rules.ts` 新增两条（关羽手牌放红色【闪】当杀、目标相邻距离 1）——`cannotSlashTurn` 时被拒（修复前放行）；同局面去掉 `cannotSlashTurn` 后照常进入【闪】询问（排除「一律拒绝」的假通过）。
- **验证**：`npx tsc --noEmit` 通过；`_checks-engine-rules.ts` 全文件通过；`npm run check` 76 项通过（271.8s）；`selfplay:bug` 种子 6400–6599（200 局）0 拒绝 / 0 超时 / 0 崩溃。

#### F-101 统率三军将池重排（32 / 48 / 60）后，池成员、文档人数与段头各自漂移（P2，已修复）

- **文本依据**：作者 2026-12-04 给出的三份名单 —— 经典 32 / 平衡 48 / 平衡拓展 60，组内顺序即名单顺序；乱斗池沿用原 323 名。
- **修复前现象**：平衡池仍是 40 名（缺 孙乾 / 凌统 / 荀攸 / 邓艾 / 王异 / 程普 / 关羽 / 夏侯渊），拓展池仍带 李通 / 严颜；`README.md`、`docs/keep-tendency.md`、`docs/opponent-hand-model.md` 仍写「平衡版 40」；`generals.ts` 乱斗段头写 302（30 个分组头求和本来就是 323）；`docs/audit/inventory.md` 的池列与池规模行是旧快照（关羽只记经典、孙乾只记拓展、李通 / 严颜记拓展）。
- **只读探针输出**：`git show HEAD:client/src/engine/generals.ts` 与工作区逐池求差 —— 经典 32 无差；平衡 40 → 48（+sunqian +lingtong +xunyou +dengai +wangyi +chengpu +guanyu +xiahouyuan）；拓展 60 → 60（+guanyu +xiahouyuan，−litong −yanyan）；乱斗 323 无差。
- **根因**：池名单是手写数组，只有「人数 = N」断言，成员级没有约束 —— 拓展池 60 → 60 的等价换人完全不报错；文档人数、段头、自动生成的盘点表又各自写死，没有单一来源。
- **改动位置**：`generals.ts` 三套池按名单重排，定义块归到「最早出现该武将的池」，其余写「同 X」占位，李通 / 严颜 收进拓展版末尾「已移出将池（保留定义）」；乱斗段头 302 → 323；`position-roles.ts` 分档标题去掉写死的人数（表内本体与界/竞版混排，逐段行数与定位值不同源）；`docs/position-scores.md`、`docs/audit/inventory.{json,md}` 按新池重新生成。
- **断言**：`client/checks/engine/_checks-core.ts` 新增「平衡版含重排后新增的 8 人」「平衡扩展版已移出李通 / 严颜（定义保留）」两条；原有「32 / 48 / 60 人」与「无重复 / 有定义 / 有定位」循环沿用（经典池此前未纳入，本次一并纳入）。
- **验证**：`npx tsc -b` 0 错误；`npm run check` 76 个检查文件全部通过（350.8 秒），两条新断言均 ok。

#### F-102 五谷丰登选牌面板压住无懈可击面板，无懈点不到、选牌也被引擎拒（P2，已修复）

- **文本依据**：无懈可击是「在锦囊生效前响应」的牌，结算完才轮到该目标的锦囊效果。引擎口径正是这条：`handleRespondImpl` 第一步就是 `if (state.negateWindow) return { error: "等待无懈可击结算" }`——窗口没关之前，五谷丰登的选牌（HARVEST_PICK）与南蛮/万箭的出闪、出杀一律不成立。
- **修复前现象**：截图（2026-12-05 12:12，统率三军）小乔使用【五谷丰登】，上方「⚡【五谷丰登】→小乔 是否使用无懈可击？」的按钮整块被下方操作坞的「从五谷丰登中选一张牌」盖住，无懈点不到；而那张选牌面板就算点下去也会被引擎拒，回合停在原地。
- **只读探针输出**：新增检查里手工摆出「HARVEST_PICK 在队首 + negateWindow 打开」的局面，`handleRespond({ cardId })` 回 `{"error":"等待无懈可击结算"}`；把 `negateWindow` 清掉后同一张牌照常入手。也就是说：选牌面板被画出来的那一刻，它一定发不出去。
- **根因**：两套提示同时渲染，且层级反了。`myPendingResponse` 只判「队首询问是不是本方」，没判无懈窗口；而它的宿主 `.action-btns.action-dock` 是 `z-index: 36`，无懈面板所在的 `.game-center.ask-overlay` 只有 `z-index: 35` —— 选牌这种大面板从下方把无懈按钮整块压住。
- **改动位置**：新增 `client/src/pages/game/respond-prompt.ts` 的 `respondPromptAllowed`（观战 / 无懈窗口 / 是否本方三个条件）；`GamePage.tsx` 的 `myPendingResponse` 改为经它计算。无懈窗口期间响应提示一律让位，交互只留给无懈面板。层级本身没动：窗口打开时操作坞只剩一行「无懈可击结算中…」，不再有可重叠的大面板。
- **断言**：`client/checks/engine/_checks-engine-rules.ts` 新增 6 条 —— 无懈窗口下选牌被引擎拒；关窗后同一选牌成立（对照，排除「本来就选不了」）；三条门禁的真假；以及防回退：`GamePage.tsx` 的 `myPendingResponse` 必须经由 `respondPromptAllowed` 且带上 `negateWindow`（绕过去两套面板又会叠一起）。门禁与防回退这几条在修复前必失败。
- **验证**：`npx tsc --noEmit` 通过；`_checks-engine-rules.ts` 全文件通过；`npm run check` 全部通过（75 项）。

#### F-103 红颜的♠判定牌没有按♥结算，小乔被自己的乐不思蜀跳过出牌阶段（P2，已修复）

- **文本依据**：小乔 红颜「锁定技，你的黑桃牌视为红桃牌」，界小乔 红颜①「你的♠牌均视为♥牌」。判定牌在判定过程中按判定者的牌结算，所以判定结果（红黑、♥、♠2~9）都要先走花色转换。
- **修复前现象**：种子 2905229466（mmx97jd3l-1c1p5ei.l337）日志「小乔的♥6【乐不思蜀】判定：♠Q【丈八蛇矛】，小乔乐不思蜀生效，跳过出牌阶段」——♠Q 没有按♥判读，乐不思蜀错误生效。
- **只读探针输出**：判定链路里 `turn-judge-phase.resolveJudge` 直接用 `judgeCard.suit` 判 `isHeart/isClub`、`judge.ts` 的 `resolveSkillJudge` 各分支同样读牌面花色；红颜的转换只存在于天香/流矢的 4 处 inline 判据（`c.suit === HEART || (c.suit === SPADE && hasSkill(..., 'xiaoqiao_hongyan'))`），没有统一入口，所以判定牌完全不走转换。
- **根因**：「红颜改变牌的花色」这条规则散在 4 个 inline 表达式里，只服务于天香/流矢；判定结果判读这条路径从未接过它，属于同一规则多处各写一份。
- **改动位置**：`game-actions/base.ts` 新增 `hongyanSuit(general, suit)` / `isHongyanHeart(general, card)`（经 `generalHasSkill` 的形态归一，界小乔同样命中）；`turn-judge-phase.ts` 的 `resolveJudge` 改用 `judgeSuit`（乐不思蜀/兵粮寸断/闪电），转换时写一条【红颜】日志；`judge.ts` 的 `resolveLuoshenJudge` 与 `resolveSkillJudge` 十余个结果判读改用 `judgeSuit`（刚烈/铁骑/八卦阵/雷击/恢拓/悲歌/筹策/尊嫡/恪守/弘仪/飘零/定品等）；铁骑同花色选牌、悲歌「弃置牌与判定牌花色相同」、谋天妒花色表仍按牌面花色（那是比较实体牌，不是判读结果）；`index.ts` 天香/流矢、`damage.ts` 天香候选改用 `isHongyanHeart`。
- **断言**：`_checks-engine-rules.ts` 新增「判定：红颜把♠判定牌视为♥」段落 4 条 —— 小乔 ♠ 判定后乐不思蜀解除；不再出现「乐不思蜀生效」；界小乔同样解除；对照组（孙权）♠ 判定照常生效，排除「♠一律判♥」的假通过。
- **验证**：`npx tsc --noEmit` 通过；`_checks-engine-rules.ts` 全文件通过；`npm run check` 全部通过（75 项）（225.6s）；`npm run check:regression` 通过。

#### F-104 求桃从濒死者的座位开始问，而不是从当前回合角色开始（P2，已修复）

- **文本依据**：濒死求桃由当前回合角色开始，按行动顺序（逆时针）依次询问；濒死者本人只在自己的座位位置被询问（除非当前回合角色就是他）。
- **修复前现象**：种子 2332822376（mmx98k5q1-12kwh9k.a171）郭嘉濒死，求桃顺序是「郭嘉 → 司马懿 → 小乔 → 华佗」，而正确顺序应先问当前回合角色司马懿。
- **只读探针输出**：`game-actions/dying.ts` 里询问队列的起点是 `const targetPos = aliveGenerals.indexOf(target)`，循环 `(targetPos - i + len) % len`，注释也写着「从濒死者自己开始」——座位顺序本身是逆时针，起点选错了对象。
- **根因**：起点用了濒死者的座位，而不是当前回合角色的座位；过滤规则（完杀/赍志）没问题。**方向另算**——座次表按逆时针排列（下标递增），原循环写死递减，这一半在本条之外单独修，见 F-107。
- **改动位置**：`game-actions/dying.ts` 先取 `getActiveGeneral(state)`，`startPos = activePos >= 0 ? activePos : targetPos`，循环改用 `startPos`；`activeGeneral` 的声明上移到队列构建之前（完杀判定沿用同一对象）。
- **断言**：`_checks-engine-rules.ts` 「濒死询问」段落改为显式断言首问是当前回合角色（姜维，索引 5）而不是濒死的张飞，并断言放弃后按逆时针轮到张飞（索引 0，濒死者在自己座位被问，指向 F-107）；`_checks-skills-1b.ts` 的救援用例改为「依次让排在前面的角色放弃，直到轮到濒死者」，不再假设濒死者第一个被问。
- **验证**：`npx tsc --noEmit` 通过；`_checks-engine-rules.ts`、`_checks-skills-1b.ts` 通过；`npm run check` 全部通过（75 项）（225.6s）；`npm run check:regression` 通过。

#### F-105 决斗中打出红色【杀】不询问明哲（P3，已修复）

- **文本依据**：明哲「当你于回合外因使用、打出或弃置而失去一张红色牌时，你可以摸一张牌」——决斗里响应出【杀】属于「打出」，回合外打出红牌就该询问。
- **修复前现象**：种子 899954750（mmx9834vs-evt5j2.a18）诸葛瑾-竞在决斗中打出红色【杀】，没有出现明哲询问。
- **只读探针输出**：`grep checkMingzhe` 全部调用点里没有 `duel-response.ts`；对照同一批路径，出【闪】（`dodge-response.ts`）、南蛮/万箭（`index.ts`）、拆牌弃牌（`options.ts` 等）都接了钩子。且 `handleDuelResponse` 在出杀后会 `shift()` + `unshift()` 换人，询问若插在牌离手处会被这次 shift 顶掉。
- **根因**：决斗的出杀响应是独立分支，没接统一的明哲钩子；三处「实体牌当杀」的分支（普通【杀】、镇胆、乘变）各自少一次调用。
- **改动位置**：`game-actions/duel-response.ts` 在三条实体牌路径的队列整理之后调用 `checkMingzhe`（普通【杀】在 `if (playedSlash)` 收尾处；镇胆/乘变在换人 `unshift` 之后），领戍已走 `removeCardFromHandOrEquip` 自带钩子，不重复加。
- **断言**：`_checks-skills-4.ts` 新增 4 条 —— 决斗中诸葛瑾-竞打出红【杀】后队列出现 `zhugejin_jing_mingzhe` 询问；黑【杀】不询问（排除「决斗出杀一律询问」）；红【杀】确实进入弃牌堆；出杀结算成功。
- **验证**：`npx tsc --noEmit` 通过；`_checks-skills-4.ts` 全文件通过；`npm run check` 全部通过（75 项）（225.6s）；`npm run check:regression` 通过。

#### F-106 xlsx 读取把自闭合空单元格吞进下一格，武将标签整列右移（P2，已修复）

- **文本依据**：`docs/武将标签/generals-tags.xlsx` 是十维与 13 个位置权重的唯一来源；「武将标签」表里大量空单元格是自闭合的 `<c r="L3" s="3"/>`，R 维单元格在 Q 列。读取器必须按单元格 ref 定位，不能依赖单元格在字符串里的先后顺序。
- **修复前现象**：`pair-selfplay-calib.mjs` 的 `parseSheetRows` 与新建的 `scripts/lib/xlsx-read.mjs` 都写成 `<c([^>]*)r="([A-Z]+)\d+"([^>]*)>(.*?)<\/c>`，自闭合单元格匹配不上，正则于是把**下一格**的内容并进上一格的 ref：Q 列的真实值被记到 O 列，Q 本身丢失。表现是校准 `calibration.csv` 里 66 名武将的「现有 R」为空（其余维度恰好未被波及），生成器首版也把张裕的 R 写成 0。
- **只读探针输出**：原始 XML `张裕` 行：`<c r="L3" s="3"/><c r="M3" s="3"/><c r="N3" s="3"/><c r="O3" s="3"/><c r="Q3" s="2"><v>6</v></c><c r="R3" s="2"><v>6</v></c>…`。旧解析器得到 `['', '6','6','6','6','0','7','6','8','10']`（Q 空、A 起右移），新解析器得到 `['6','6','6','6','6','0','7','6','8','10']`。
- **根因**：用「`<c …>…</c>` 成对」假设解析单元格，而 xlsx 允许空值单元格自闭合；一旦撞上，匹配会跨到下一个单元格，ref 与值错位。`pair-selfplay-calib.mjs` 与新生成本地读取器各写一份，复制了同一个错误。
- **改动位置**：
  - `client/scripts/lib/xlsx-read.mjs`：单元格正则改为 `/<c([^>]*?)(?:\/>|>(.*?)<\/c>)/gs`，自闭合按空值处理。
  - `client/scripts/pair-selfplay-calib.mjs`：删除自带 `decodeXml` / `readZipEntries` / `parseSheetRows`，`readTagsTable` 改走 `lib/xlsx-read.mjs` 的 `readXlsx`（按列字母重建 cells），两份解析器收成一份。
- **断言**：`client/checks/engine/_position-check.ts` 新增「张裕十维与表一致（自闭合空单元格不吃下一格）」（`6,6,6,6,6,0,7,6,8,10`）；修复前生成数据里 R=0，断言必失败。
- **验证**：`node scripts/gen-general-tags.mjs` → 323/323 行对齐、仅「暖色先动边锋适配性」整列缓存偏差告警；`node scripts/pair-selfplay-calib.mjs --reuse=.batch/pair-calib-run3 --out=.batch/pair-calib-reader-fix` 逐行比对 `calibration.csv`：66 格「现有 R」由空变正确值，其余 1872 格不变；`npm run check` 76 项通过。


#### F-107 求桃把「逆时针」写死成下标递减，座次表其实是逆时针排列（P2，已修复）

- **文本依据**：濒死求桃「从当前回合角色开始，按逆时针顺序依次询问」。座次表本身就是按逆时针排的：统率三军 0→5 号位（冷前A→冷主→冷前B→暖前B→暖主→暖前A）、欢乐成双 1→4 号位（`modes/HappyPair/pair-match.ts` 注释「固定桌面座次（逆时针）」）、斗地主 1→3 号位，行动顺序也都是号位递增（`pair-turn.ts` / `landlord-turn.ts` 取 `index > cur`）。因此逆时针 = 下标递增。
- **修复前现象**：F-104 只改了起点，方向仍写死成 `(startPos - i + len) % len`。4 人局（欢乐成双）里当前回合角色 0 号位、2 号位濒死时，询问顺序是 0→3→2→1，本该第二问的 1 号位被排到最后；3v3 同样反着走（姜维 5 之后问华佗 4，正确应轮到张飞 0）。种子 2332822376 那一局（司马懿/郭嘉/小乔/华佗）是 4 人局：起点修正后首问是司马懿，但后三位仍按反方向轮转。
- **只读探针输出**：临时探针（`createPairMatch` 选将后 `activeGeneralIndex=0`、2 号位 `hp=0` → `enterDyingState`）输出 `askOrder=0→3→2→1`；同一牌桌的回合顺序是 0→1→2→3。
- **根因**：把「逆时针」当成了固定的下标递减，而座次表按逆时针排列（下标递增）。同口径的既有实现（`nextJudgeReceiver` 的闪电下传、`seatOrderFrom` 的五谷选牌顺序）本来就取递增，只有求桃这一处写反。
- **改动位置**：`game-actions/dying.ts` 的 `askOrder` 循环改为 `(startPos + i) % aliveGenerals.length`；`game-state.ts` 的 `getSeatDistance` 注释补明「座次表按逆时针排列」。没有引入按模式分支的步长——所有模式的座次表同为逆时针。
- **断言**：`_checks-engine-rules.ts` 两条——「求桃从当前回合角色开始」保持（姜维 5 而不是张飞）；「放弃后按逆时针轮转」由华佗 4 改为张飞 0（濒死者在自己座位被问）。另加「欢乐成双：求桃从当前回合角色开始，按 1→2→3→4 号位的逆时针方向」（0 号位当前回合、2 号位郭嘉濒死，顺序必须 0,1,2,3）。修复前实测 3v3 走 5→4、4 人局走 0→3→2→1。
- **验证**：`npx tsc --noEmit` 通过；`_checks-engine-rules.ts`、`_checks-pair.ts`、`_checks-skills-4.ts` 通过；`npm run check` 全部通过（75 项）（239.7s）；`npm run check:regression` 通过。

#### F-108 AI 对「探锋 / 奋剑 / 颂词」零报价，三个技能在 AI 手里等于少一个技能（P1，已修复）

- **文本依据**：探锋「出牌阶段限一次，你可以视为使用一张不计入次数限制且无视防具的【杀】」；奋剑「出牌阶段每项限一次，你可以视为对一名角色使用一张不计入次数限制的【杀】」；颂词「每阶段每名角色限一次，出牌阶段，你可以选择一名手牌数不等于体力值的角色…」。三者都是出牌阶段的**主动报价**，不是等引擎弹询问。
- **修复前现象**：`docs/audit/inventory.json` 这三个技能 `aiRefs=0`；含该武将的固定阵容对局里 AI 全程不发，日志里没有「探锋/奋剑/颂词」。玩家侧能点，AI 侧是白板。
- **只读探针输出**：`grep -n` 在 `ai-*.ts` / `local-ai.ts` 里对该三个 id 全部 0 命中；同一 id 在 `game-actions/index.ts` 有 `registerSkillHandler(...)` 与完整结算，所以缺的只是 `aiPlayOne` 的 offer。另用探针确认座位序：`buildMatch(humanIds, aiIds)` 的 AI 在 0..2 号位，目标武将必须放在第二个数组里才会被枚举到。
- **根因**：这三个技能的入口是「出牌阶段主动技注册表」（`registerSkillHandler`），而 `aiPlayOne` 只对逐个写死的老技能 `offer`；没有 offer 的主动技根本不会被枚举。`decideUnregisteredSkill` 只处理「已经弹出的选项」，接不住这种入口。
- **改动位置**：
  - `src/engine/local-ai.ts`（仁德报价之前）新增三段 offer：探锋（不占杀额，按 `tanfengPhaseKey` 同口径避重复）；奋剑（每阶段只打第一次——攻击范围口径（武器/距离修正）只在引擎里有，AI 不复刻，重复报价会撞「该项已使用」被整条拒绝；换目标时按引擎口径带上弃牌代价，没牌可弃就不发）；颂词（敌方手牌 > 体力令其弃两张，否则队友手牌 < 体力令其摸两张，按 `songciUsedSeats` 跳过本阶段已发动的座位）。
  - `src/engine/ai-respond-branches.ts` 的 `respondChooseTarget` 新增 `lujing_zu_tanfeng_target` 分支（残血敌人优先），不再落到通用兜底按座位顺序挑人。
- **断言**：`_checks-ai.ts` 新增「白板技能：探锋 / 奋剑 / 颂词」12 条——每个技能断言 ①本阶段未发动时进入候选；②`runPlayOption` 真能执行（不是死候选）；③执行后落到正确后续询问（`lujing_zu_tanfeng_target` / `chentai_zu_fenjian_choice` / `chenlin_songci_discard`）。探锋、奋剑再回执一次并断言询问被消化（防「问了没人接」）；颂词断言引擎已记下发动座位。
- **验证**：`npx tsc -b` 通过；`_checks-ai.ts` 全文件通过；`npm run check` 全部通过（75 项）（224.8s）；`npm run check:selfplay:fast` 20 局 0 失败 / 0 rejected；`_pair-calib-game.ts --seed=7101 --lineup=chenlin,xushao_jie,liushan_jie,guojia_jie` 跑通（ok=true、rejected=0）。

#### F-109 「逆时针」口径分裂：目标顺序 / 改判询问 / UI 方向标签与座次表相反（P2，已修复）

- **文本依据**：座次表按逆时针排列，逆时针 = 下标递增（F-107）。群体锦囊、焚城、薪传、乱武、判定介入都应从起点按这一方向依次处理。
- **修复前现象**：`getDirectionalTargets` 在 3v3 里对 `counterclockwise` 取递减——乱武（贾诩 3 号位）先问上一家孙权 2，而不是下家关羽 4；`findJudgeIntervenor` 从判定者递减遍历，华佗（2）判定时先问张角（4）；`GamePage` 把「下标 +1」标成「顺时针」，`ai-mcts.pickDirection` 按同一套旧口径取名；焚城、薪传靠「名字反着传」在 3v3 凑出递增，切到欢乐成双/斗地主就反了。
- **只读探针输出**：临时把 `getDirectionalTargets` 与 `findJudgeIntervenor` 还原成旧写法后，两条新断言都失败（乱武首问 2、改判首问 4）；改回新写法后分别得到 4、3。
- **根因**：方向命名与座次表约定脱节，调用方用反向名字去抵消引擎的反向步长；单个模式看似正常，换个模式或换条流程就露馅。
- **改动位置**：`game-actions/index.ts` 的 `getDirectionalTargets` 改为 `step = ccw ? 1 : -1`；三处群体锦囊与 `respond-batch.ts` 的缺省方向改 `counterclockwise`（欢乐成双仍固定逆时针、忽略 `extra.direction`，既有断言守这一点）；焚城、薪传改传 `counterclockwise`；`turn-judge-phase.ts` 的 `findJudgeIntervenor` 改 `(judgingIdx + i) % n`；`ai-mcts.ts` 的 `pickDirection` 与 `pages/GamePage.tsx` 的 `aoeDirectionLabels` / 默认方向同步（下标 +1 = 逆时针，按钮标签与实际结算方向一致）。
- **断言**：`_checks-skills-1b.ts` 新增「乱武从下家开始按逆时针（贾诩 3 → 关羽 4）」；`_checks-engine-rules.ts` 新增「改判询问从判定者下家开始逆时针（华佗 2 → 司马懿 3）」；`_checks-pair.ts` 既有的「按 1→2→3→4 逆时针结算」继续覆盖欢乐成双的固定逆时针（传 `clockwise` 也会被模式覆盖）。
- **验证**：`npx tsc --noEmit` 通过；`npm run check:regression` 通过；清单里除 `_checks-ai` 外的 75 片全部通过。`_checks-ai` 当前卡在「手牌足够时才报价捷思」，是同一工作区里并行进行的 AI 报价改造，与本条无关（把 `getDirectionalTargets` 步长临时还原成旧写法，铁索用例照样失败；改回新写法铁索即通过）。

#### F-110 铁索连环只按 enemyTargetScore 选目标，满血郭嘉被优先连（P2，已修复）

- **文本依据**：【铁索连环】的作用是把属性伤害传给其他横置角色；郭嘉【遗计】「当你受到伤害后，你可以摸两张牌，然后交给任意角色」——连满血郭嘉再打属性伤害，等于替对面摸牌。
- **修复前现象**：敌方 AI 持【铁索连环】+【火杀】时，排序把主帅 +40 的满血郭嘉顶到第一，日志为 `【甄姬】使用♠3【铁索连环】：郭嘉、华佗`（用户实测种子 1568478628）。
- **只读探针输出**：临时把排序还原成 `enemyTargetScore(state, b.g) - enemyTargetScore(state, a.g)` 后，`_checks-ai.ts` 新断言失败，日志复现「郭嘉、华佗」；改回新写法后为「华佗、马超」。
- **根因**：铁索候选只用了基础目标分，既没扣 `damageBackfire`（集火评分走 `enemyRankScore` 时是扣了的），也没排除满血卖血将；主帅 +40 足以盖过卖血惩罚。
- **改动位置**：`src/engine/local-ai.ts` 铁索候选生成（约 1264–1272 行）：新增 `chainScore = enemyTargetScore - damageBackfire(非 1 血时)`，并过滤掉「非濒死且 `damageBackfire>0`」的目标（满血郭嘉/曹操/司马懿/夏侯惇不再进连）。连不到两人时照旧走重铸。
- **断言**：`_checks-ai.ts` 新增「铁索不连满血卖血主帅（郭嘉），先连边锋」——固定阵容（华佗/郭嘉主帅/马超 对 曹操/界赵云/甄姬），断言铁索日志不含郭嘉且含边锋。
- **验证**：`npm run check` 全部通过（75 项）（`.batch/check-full-6.log`）；`npm run check:regression` 通过。

#### F-111 无懈面板把己方打出的无懈写成「对方打出」（P3，已修复）

- **文本依据**：面板是给本地玩家看的方位提示；己方黄月英打出【无懈可击】抵消时，操作来自玩家本方，不能写成对手。
- **修复前现象**：`【决斗】→ 黄月英（已被无懈）` 下面写「对方打出【无懈可击】！现在可以用无懈可击反制」，而实际是玩家侧的黄月英打的（用户实测种子 1568478628 `.a39`）。
- **只读探针输出**：引擎侧 `NegateWindow.lastNegateByIdx` 本来就记录了最后一名响应者（`respond-batch.ts` 四个分支都写入），但 `NegateWindowClientView` 与 `projectState` 没带这个字段，`GamePage.tsx` 约 1709 行只能写死「对方」。
- **根因**：服务端已脱敏的窗口视图漏投影 `lastNegateByIdx`，UI 拿不到方位，只能硬编码文案。
- **改动位置**：`shared/src/types/state.ts` 的 `NegateWindowClientView` 增加 `lastNegateByIdx`；`client/src/engine/game-state.ts` 的投影补该字段；新增 `client/src/engine/negate-alert.ts` 的 `negateAlertText`（按最后响应者阵营写「己方/对方 + 武将名」）；`pages/GamePage.tsx` 无懈面板改用它，不再硬编码。
- **断言**：`_checks-engine-rules.ts` 新增 3 条：己方座位 →「己方【黄月英】…」、对方座位 →「对方【司马懿】…」、`GamePage.tsx` 必须含 `negateAlertText(` 且不再出现「对方打出【无懈可击】」。
- **验证**：`npm run check` 全部通过（75 项）。

#### F-112 黄月英打出【无懈可击】不触发【集智】摸牌（P2，已修复）

- **文本依据**：黄月英【集智】「当你使用一张非延时类锦囊牌时，你可以摸一张牌」；【无懈可击】是普通（非延时）锦囊，响应时使用也应触发。
- **修复前现象**：黄月英用【无懈可击】抵消【决斗】后没有摸牌，也没有「发动【集智】」日志（用户实测种子 1568478628 `.a39`）。
- **只读探针输出**：`_checks-skills-1.ts` 新用例在修复前输出 `hand=`（空）`log=【黄月英】打出【无懈可击】，抵消了…`；修复后手牌多出牌堆顶那张，日志含「发动【集智】摸 1 张牌」。
- **根因**：集智只写在 `handleUseCard` 的普通锦囊分支；【无懈可击】走 `respond-batch.ts` 的独立无懈响应分支，`handleCard` 被整体绕开，同一段触发逻辑没有第二份。
- **只读探针输出**：把 `dispatchCardUse` 入口的询问条件临时加 `false &&` 还原成旧行为，`_checks-skills-1.ts` 立刻 `FAIL 界黄月英使用普通锦囊先询问集智`、`FAIL 基础黄月英使用普通锦囊也询问集智`、`FAIL 放弃集智后锦囊照常结算且不摸牌`（旧行为是直接摸牌、没有询问，也没有「放弃」这条路）；去掉探针后同文件重新「检查全部通过」。
- **改动位置**：`game-actions/damage.ts` 拆出 `jizhiDrawOnce`（摸 1 + 日志 + 界黄月英摸到基本牌压集智②询问）与 `askJizhiOnTrickUse` / `askJizhiAfterNegate` 两个询问入口；`game-actions/index.ts` 的 `dispatchCardUse` 入口在无懈窗口之前压①询问、`resumeJizhiUse` 负责答后续接本次用牌，`handleTrickCard` 的摸牌改调 `jizhiDrawOnce`；`respond-batch.ts` 实体牌无懈分支在弃牌入堆后压 `jizhiDrawAsk`（看破/龙魂视为 `virtual`，界黄月英不触发）。穷途/据守/承启等技能视为无懈的分支仍不触发——发动者没有集智。
- **断言**：`_checks-skills-1.ts` 集智段 10 条：普通锦囊先弹①询问且牌仍在手、界版①确认后摸到基本牌弹②、②确认后弃牌且手牌上限+1、基础版确认后摸 1 张且无②、放弃①后锦囊照常结算且不摸牌；无懈段：`jizhiDrawAsk` 先询问且未摸牌 → 窗口关闭后确认 → 基础版摸 1 张 / 界版弹②。`_checks-engine-rules.ts` 增「集智①使用锦囊时先询问摸牌」。
- **验证**：`npm run check` 全部通过（75 项）；`npm run check:regression` 通过。

#### F-113 「出牌阶段限一次」的额度标记不随阶段重置：扫奸整局只能用一次、佐练额外出牌阶段拿不到第二次（P1，已修复）

- **文本依据**：扫奸（阳球，[generals.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts)）「出牌阶段限一次，你可以观看一名其他角色的手牌…」；佐练（蔡瑁）同为「出牌阶段限一次」。
- **修复前现象**：`general.saojianUsed` 全仓只有 `game-actions/brawl2-skills.ts:559` 一处写成 `true`，没有任何重置点——阳球整局只能发动一次扫奸，第二次点技能直接「本阶段【扫奸】已发动」。`general.zuolianUsesPhase` 只在 `turn-start-phase.ts:288`（回合开始）清零，殿军/贵相/观微这类**额外出牌阶段**读到的是上一阶段留下的 1。
- **只读探针输出**：`Select-String src/engine/**/*.ts -Pattern saojianUsed` 只有 `skill-state.ts:183` 的 reason、`brawl2-skills.ts:554/559` 的判定与写入，`turn-action-phase.ts` 0 命中。把修复行注释掉后重跑 `_checks-skills-4b.ts`：`FAIL 扫奸：进入新的出牌阶段后额度复位 / saojianUsed=true`、`FAIL 佐练：额度按出牌阶段重置 / uses=1`。
- **根因**：阶段限一次的额度用裸布尔/计数器记，但重置点散在「回合开始」而不是「出牌阶段入口」；扫奸彻底漏了重置。额外出牌阶段属于同一回合，回合开始的重置覆盖不到它。
- **改动位置**：`src/engine/turn-action-phase.ts` 的 `beginActionPhase`（`yirongUsesPhase = 0` 之后）新增 `general.saojianUsed = false` 与 `general.zuolianUsesPhase = 0`；同时删掉 `src/engine/turn-start-phase.ts:288` 的 `general.zuolianUsesPhase = 0`，避免同一额度有两个归属点。
- **断言**：`_checks-skills-4b.ts` 新增 8 条——扫奸观看候选按手牌顺序给出且记下 `saojianTargetIndex`；指定第 2 张弃 2 张；指定末位封顶弃 5 张；新出牌阶段额度复位；同一回合第二个出牌阶段可以再发动；佐练阶段入口复位；伪溃失 1 体力 + 询问 `weikuiTargetIndex`；被指定那张进弃牌堆。
- **验证**：`npx tsc -b` 通过；`_checks-skills-4b.ts` 全通过；`npm run check` 全部通过（75 项）；`npm run check:selfplay:fast` 20 局 0 失败 0 rejected；`npm run check:regression` 通过。

#### F-114 AI 对「扫奸 / 伪溃」零报价，两处「看别人手牌再指定」的询问还会落进通用兜底必 decline（P1，已修复）

- **文本依据**：扫奸「出牌阶段限一次，你可以观看一名其他角色的手牌，然后秘密选择其中一张牌，令其弃置…」；伪溃（SP曹仁）「出牌阶段限一次，你可以失去 1 点体力，观看一名其他角色的手牌：若其中有【闪】，你视为对其使用一张【杀】；否则你弃置其一张手牌」。两者都是出牌阶段的**主动报价**。
- **修复前现象**：这两个技能在 `ai-*.ts` / `local-ai.ts` 里 0 命中（盘点 `aiRefs=0`），固定阵容对局里 AI 全程不发。更隐蔽的一半是后续询问：`yangqiu_saojian_pick` / `caoren_weikui_pick` 的候选牌在**目标**手里，而 `respondSkillPickCard` 的 `pool` 只从自己手牌+装备里按 `candidateCardIds` 过滤，交集为空 → 默认 `decline`。所以只补报价会变成「发完技能、弃 0 张」。
- **只读探针输出**：修复前把报价手动加进候选后，询问里 `candidateCardIds.length=6`，`aiRespond` 之后目标手牌仍是 6 张、`disc=0`、队列里的询问靠 `decline` 消化。
- **根因**：①主动技没有 `offer`（同 F-108）；②选牌应答分支按「候选一定在我手里」写，`fendi`/`dengfeng` 那类「候选在别人手里」的已各自开分支，这两条没有。
- **改动位置**：
  - `src/engine/local-ai.ts`（仁德报价之前）新增两段 offer：扫奸挑手牌最多的敌人、`!active.saojianUsed`；伪溃要求 `hp ≥ 2`（自伤到 0 会直接进濒死）、`!onceUsed('caoren_weikui')`，目标按残血优先。
  - `src/engine/ai-respond-branches.ts` 的 `respondSkillPickCard` 新增两个分支：`yangqiu_saojian_pick` 取候选第 `min(4, len-1)` 张——引擎从 `target.hand[0]` 依次弃到指定那张（封顶 5），指定越靠后弃得越多，所以「越末位越好」跟牌本身价值无关；`caoren_weikui_pick` 从目标手牌里按 `keepValue` 挑最高（桃/闪优先）。
- **断言**：`_checks-ai.ts` 新增「白板技能第二批」9 条（进候选 / 能执行 / 落到询问 / `aiRespond` 后弃 5 张 / 弃掉最值钱的桃 / 体力 1 不报价）；`_checks-skills-4b.ts` 的结算断言见 F-113。
- **验证**：同 F-113。

#### F-115 捷思报价硬报 3 字，牌堆里没有该字数牌名时被引擎拒（P3，已修复）

- **文本依据**：捷思（钟毓）「出牌阶段限一次，你可以选择一个不大于 5 的正整数，随机获得一张此牌名字数的牌」——选的字数必须在牌堆里真实存在。
- **修复前现象**：自对弈 `_selfplay.ts 20 --fast` 在 seed 1011 出现 `rejected=2`，样本 `use_skill：牌堆中没有牌名字数为3的牌`，拒绝率回归预算 0 次被击穿，`check:selfplay:fast` 失败。
- **只读探针输出**：把 `jsWant` 还原成旧写法后重跑 `_checks-ai.ts`：`FAIL 捷思：牌堆只剩 1 字牌名时报 1 字，报价能被引擎接受`（`runPlayOption` 返回 false）。
- **根因**：`local-ai.ts` 里捷思的字数只判 4 与 2，兜底写死 3，没检查牌堆里有没有 3 字牌名；引擎 `brawl3-skills.ts:416` 找不到就返回 error，这种「报价被拒」在自对弈里算违规。
- **改动位置**：`src/engine/local-ai.ts` 捷思块改成在 `[4, 2, 3, 1, 5]` 里取第一个「牌堆中存在该字数」的值，全都没有就不报价（`jsWant` 可能为 `undefined`）。
- **断言**：`_checks-ai.ts` 新增 2 条（牌堆只剩 1 字牌名时报 1 且能执行；牌堆为空时不报价）；同时修正原有夹具「手牌足够时才报价捷思」——它把 `deck` 置空却期望报价，属于旧口径，改成牌堆留一张 4 字牌名。
- **验证**：`_checks-ai.ts` 全通过；`npm run check:selfplay:fast` 复跑 20 局 0 失败 0 rejected（hashAgg 5421519bee68b556）。

#### F-116 【集智】改成询问式后与既有②处理器撞键，使用中的锦囊被当作②弃掉（P2，已修复）

- **文本依据**：集智（黄月英）「当你使用一张非延时类锦囊牌时，你可以摸一张牌」——「可以」意味着每次使用锦囊都应询问是否摸牌，不能自动摸（用户要求「基础版也弹询问」）；界黄月英的②是另一段（弃置摸到的基本牌，本回合手牌上限+1）。
- **修复前现象**：①询问压入 `pendingResponseQueue` 后，回答被 `UNCLASSIFIED_RESPONSES['SKILL_ACTIVATE_CONFIRM|huangyueying_jizhi']` 截走（`resolveSkillResponse` 先于 `handleSkillActivateConfirm` 的 switch），该处理器只认 `jizhiCardId`，于是把「正在使用的那张锦囊」当成②要弃的牌，直接弃进弃牌堆并 +1 手牌上限，锦囊本身没结算；日志出现「【黄月英】【集智】弃置♠3【无中生有】」。
- **只读探针输出**：`_checks-skills-1.ts` 修复前 `FAIL 界黄月英集智②确认后弃牌并提高手牌上限 hand=jcd1 delta=undefined`、`FAIL 放弃集智后锦囊照常结算且不摸牌 hand= discard=jc3`（确认后手牌里仍留着②该弃的牌，弃牌堆里却是那张锦囊）。
- **根因**：同一 `类型|skillId` 只能登记一个处理器，②的处理器早已注册在响应表里，①的询问复用了同一个 `SKILL_ACTIVATE_CONFIRM|huangyueying_jizhi` 键却没有区分「哪一段在问」——字符串契约层面的键复用（AGENTS「响应链重复入队」同类）。
- **改动位置**：`game-actions/index.ts` 的 `UNCLASSIFIED_RESPONSES` 里该处理器先判 `ctx.jizhiPrompt / ctx.jizhiDrawAsk`：confirm → `resumeJizhiUse(state, ctx, false)` / `jizhiDrawOnce`，decline → 日志「放弃发动【集智】」并 `resumeJizhiUse(state, ctx, true)`；两者都不是才走原②（`findCardInHandOrEquip` + `removeCardFromHandOrEquip` + `handLimitDelta+1`）。`handleSkillActivateConfirm` 里临时加的集智 case 与放弃拦截一并删除（注册处理器优先，留着是死代码）。
- **断言**：见 F-112 的 10+3 条；其中「放弃集智后锦囊照常结算且不摸牌」「集智②确认后弃牌并提高手牌上限」在修复前必定失败（分别为锦囊被弃、②弃不到牌）。
- **验证**：`_checks-skills-1.ts`、`_checks-engine-rules.ts`、`_checks-ai.ts` 单跑全通过；`npx tsc --noEmit` 无报错；`npm run check` 全部通过（75 项）。




#### F-117 AI 对「清忠 / 秉正」零参与：确认永远放弃，二选一落到「选项顺序第一项」（P1，已修复）

- **文本依据**：清忠（鲁芝）「出牌阶段开始时，你可以摸两张牌，然后本阶段结束时，你与一名全场手牌数最少的角色交换手牌」；秉正（董允）「出牌阶段结束时，你可以选择一名手牌数不等于体力值的角色并选择一项：1.令其弃置一张手牌；2.令其摸一张牌。然后若该角色的手牌数等于体力值，你摸一张牌，且可以交给其一张牌」。
- **修复前现象**：三处都没人接。①清忠的 `SKILL_ACTIVATE_CONFIRM` 走 `respondSkillActivateConfirm` 的默认 `decline`，AI 拿到鲁芝等于少一个技能；②清忠阶段末的 `SKILL_CHOOSE_TARGET`（并列最少时选交换对象）落到通用兜底「按座位序挑第一个敌人」，等于主动把手牌喂给敌人；③秉正完全没有 offer，二选一由 `pickSkillOption` 的 `safeSkillFallback` 取选项顺序第一项（`discard`），不看目标是敌是友、也不看手牌该往哪边推。
- **只读探针输出**：`Select-String src/engine/ai*.ts -Pattern 'dongyun_bingzheng|luzhi_qingzhong|qingzhongActive'` 0 命中；修复前构造「鲁芝手牌最少」的出牌阶段入口，`aiRespond` 之后 `qingzhongActive` 仍为 `undefined`、手牌没动。
- **根因**：这两个技能都不是「出牌阶段主动报价」，而是阶段边界弹询问 + 选项；AI 的两张表（confirm 分支表、option 规则表）都没登记它们。
- **改动位置**：
  - `src/engine/ai-respond-branches.ts` 的 `respondSkillActivateConfirm`：清忠在「自己是（并列）手牌最少」或「手牌最少的人是队友」时确认——前者换不出去纯赚，后者等于把牌送给队友；最少的是敌人且自己手牌富余时放弃。
  - 同文件 `respondChooseTarget`：清忠并列最少时优先队友（等于送牌），只能选敌人时挑血最少的（低血敌人手里更容易压着桃/闪）。
  - `src/engine/ai-skill-option.ts` 的 `pickSkillOptionRaw` 新增 `case 'dongyun_bingzheng'`：目标是己方且手牌少于体力时选「摸一张」，否则选「弃一张」——两种方向都把手牌数推向体力值，好触发董允自己的摸牌。
  - `src/engine/local-ai.ts`（仁德报价之前）新增秉正 offer：优先挑「手牌与体力差 1」的队友（推满后自己白摸一张还能塞张废牌），其次挑「手牌比体力多 1」的敌人（弃一张正好归位，自己净赚一张）。
- **断言**：`_checks-ai.ts` 新增「白板技能第三批」12 条——清忠：自己并列最少时确认、最少者是敌人且自己富余时放弃、出牌阶段入口的询问真被确认并摸 2 张 + 挂上 `qingzhongActive`、并列最少时选队友；秉正：差 1 队友进候选、报价能执行、弹出二选一、AI 选「弃一张」把队友推回体力值且自己摸 1 张、触发给牌询问并被消化、无人「差 1」时不报价。
- **验证**：`npx tsc -b` 通过；`_checks-ai.ts` 全通过；`npm run check` 全部通过（75 项，250.0s）；`npm run check:selfplay:fast` 20 局 0 失败 0 rejected（hashAgg 5421519bee68b556）。

#### F-118 秉正的发动时机与文本不符：文本写「出牌阶段结束时」，引擎允许出牌阶段内任意时点发动（P2，待作者确认）

- **文本依据**：秉正（董允）「**出牌阶段结束时**，你可以选择一名手牌数不等于体力值的角色…」。
- **现状**：`client/src/engine/game-actions/index.ts`（`case 'dongyun_bingzheng'`，约 8395 行）把它注册成 `handleUseSkillImpl` 的普通主动技分支，`useCaseDongyunBingzheng` 只校验「每回合一次 + 目标手牌数不等于体力值」，因此出牌阶段任何时点都能点，不限于阶段末。
- **影响**：玩家/AI 可以先发动秉正再继续出牌，多了一次「先调手牌数、再决定怎么打」的时序优势；与文本口径不一致。改动牵动阶段末询问链（end-of-action-phase 触发点 + 目标选择 + 二选一三段），本批未动。
- **建议**：要么照清忠的做法在 `turn-discard-phase.ts` 入口改成阶段末询问（`SKILL_CHOOSE_TARGET` 选目标 → `SKILL_ACTIVATE_CONFIRM` 二选一），要么把 `generals.ts` 的文本改成「出牌阶段限一次」，由作者确认口径。

#### F-119 「出牌阶段限一次」的阶段标记只读不写：探锋、孤城可无限连发（P1，已修复）

- **文本依据**：探锋（族陆景）「**出牌阶段限一次**，你可以视为使用一张不计入次数限制且无视防具的【杀】」；孤城（族陆康）「**出牌阶段限一次**，你可以与一名其他角色依次拼点…」。
- **修复前现象**：两条技能的守卫都写成 `if (general.tanfengPhaseKey === currentPhaseKey(state)) return { error }` / 同形的 `guchengPhaseKey`，但这两个字段全仓**只有读、没有写**（`Select-String -Pattern '<字段>PhaseKey'` 命中 3 处全在守卫与 AI 门槛里）。标记永远是 `undefined`，守卫恒不成立 ⇒ 同一出牌阶段可以把探锋的【杀】和孤城的拼点一直点下去，额度形同虚设。AI 侧的门槛 `active.tanfengPhaseKey !== currentPhaseKey(state)` 也基于同一条不存在的写入，等于没门槛。
- **只读探针输出**：临时撤掉写入后跑 `_checks-skills-4b.ts`，5 条断言同时失败：`孤城：发动后…记下本阶段已发动 → err=undefined queue=skill_choose_target/lukang_zu_gucheng_target key=undefined`、`孤城：同一出牌阶段第二次发动被拒 FAIL`、`探锋：发动后记下本阶段已发动 → key=undefined`、`探锋：同一出牌阶段第二次发动被拒 FAIL`。
- **根因**：字符串契约型的「半截实现」——守卫按阶段标记写好了，写入漏在别的改动里（同一类问题见 F-113 的 `saojianUsed` / `zuolianUsesPhase`）。
- **改动位置**：`client/src/engine/game-actions/index.ts` 的两个入口函数各加一行写入：`useLujingTanfeng` 在确认有候选后写 `general.tanfengPhaseKey = currentPhaseKey(state)`；`useLukangGucheng` 同理写 `general.guchengPhaseKey`。写入放在「问目标之前」而不是「结算之后」——这两条的目标询问都是一次性消费，先写才能防住同一阶段连续点击；探针确认目标询问的结算不走这两个函数（`pindianStart` 由 `respondSkillChooseTarget` 之外的通路发起），因此不会把生效中的一次发动挡住。
- **断言**：`_checks-skills-4b.ts` 新增「孤城 / 周旋」段 3 条（孤城：发动后写入标记且落到选目标、同阶段第二次被拒、新的出牌阶段额度复位）与「探锋」段 3 条（写入标记、同阶段第二次被拒、新阶段可再发）。
- **验证**：`_checks-skills-4b.ts` 全通过；`npm run check` 75 项全通过（251.4s）。

#### F-120 孤城的「本阶段拼点次数」从不清零，X 会累积成整局的拼点总数（P1，已修复）

- **文本依据**：孤城「…然后你摸X张牌（**X为本阶段你拼点的次数**）。若X为1，你弃置其一张牌，然后本回合你使用【杀】不计入次数限制」。
- **修复前现象**：`game-actions/pindian.ts` 每次没赢都执行 `initiator.guchengCount = (guchengCount ?? 0) + 1`，全仓没有任何地方清零。于是第二轮、第三轮再发动孤城时 X 直接接着上一阶段往上加（例如上阶段 3 次，这阶段第一次拼点就是 X=4，白摸 4 张）；而「X 为 1」的奖励（弃对方一张＋【杀】不计次数）只在整局第一次拼点出现，之后再也拿不到。
- **只读探针输出**：探针里把 `guchengCount` 预置为 5、进新的出牌阶段再发动，修复前 `count=5` 原样保留；修复后 `count=0`。
- **根因**：同 F-119 的「阶段作用域字段漏了另一侧」——写了累加，没写作用域边界。`currentPhaseKey` 已经把 `actionPhaseSerial` 纳入键值（同回合的第二个出牌阶段算不同阶段），所以只要在入口清零即可，不需要额外挂 `beginActionPhase`。
- **改动位置**：`client/src/engine/game-actions/index.ts` 的 `useLukangGucheng`，与阶段标记同一处写 `general.guchengCount = 0`。
- **断言**：`_checks-skills-4b.ts` —— 「孤城：进入新的出牌阶段后额度与拼点次数都复位」（预置 `guchengCount=5` 后应为 0）；「孤城：X=1 时摸 1 张并弃对方一张，本回合【杀】不计次数」；「孤城：第二次拼点 X=2，只摸 2 张且不再弃对方牌」。
- **验证**：同 F-119。

#### F-121 AI 对「孤城 / 周旋」零参与：拼点挑牌按「想赢」算、周旋的记录与成本牌都没人决定（P1，已修复）

- **文本依据**：孤城（族陆康）见上；周旋（陈登）「出牌阶段限一次，你可以弃置一张牌并选择一名敌方角色，记录其一种非基本牌类别或一种基本牌牌名，其下一次使用或打出对应牌时，你观看牌堆顶三张牌并将其分配给任意角色」。
- **修复前现象**：`Select-String src/engine/ai*.ts -Pattern 'lukang_zu_gucheng|chendeng_zhouxuan'` 零命中。①孤城没有 offer，AI 拿到族陆康等于少一个技能；②`lukang_zu_gucheng_target` 的选目标落到通用兜底「按座位序挑第一个敌人」，与「想输」的策略无关；③拼点选牌沿用通用的「点数×6 − 保留价值×0.8 取最大」——孤城的奖励全在**没赢**上，挑大点等于把 X=1 的弃牌与【杀】不计次数主动让掉；④周旋的记录询问落到 `safeSkillFallback`，固定取 `ZHOUXUAN_OPTIONS` 第一项（记录类别：锦囊牌），与「自己手里有没有牌能逼出来」无关。
- **只读探针输出**：修复前构造「陈登手牌=桃＋小点闪＋大点杀、敌人各一张」的出牌阶段，`aiRespond` 之后 `zhouxuanRecord=attack`（因为成本牌按「最不值钱的非桃」把闪弃了，手里只剩桃，于是退回记【杀】）；孤城拼点则始终选点数最大的那张。
- **根因**：与前三批同源——报价表、选目标表、选项表三处都没登记这两个技能；孤城还多一层「通用拼点策略的方向是反的」。
- **改动位置**：
  - `src/engine/local-ai.ts`（仁德报价之前）新增两段 offer：孤城在「本阶段未发动 ＋ 自己有牌 ＋ 有手牌的敌人」时报价（手里有【杀】时分数更高，因为 X=1 后【杀】不计次数才用得上）；周旋在「本回合未发动 ＋ 手里有非【桃】牌 ＋ 有敌人」时报价，成本牌取保留价值最低的非【桃】。
  - `src/engine/ai-respond-branches.ts` 的 `respondChooseTarget` 新增 `lukang_zu_gucheng_target`：挑**手牌最多**的敌人——他更容易压着大点，也就更容易让我「没赢」。
  - 同文件 `respondSkillPickCard` 新增「`mode='pindian'` 且 `state.pindian.skillId='lukang_zu_gucheng'`」分支：按点数**从小到大**挑（同点数先弃不值钱的），【桃】尽量不拿去拼。
  - `src/engine/ai-skill-option.ts` 的 `pickSkillOptionRaw` 新增 `case 'chendeng_zhouxuan_record'`：手里还留着【杀】就记【闪】（本阶段自己就能逼出来）；否则记【杀】（敌人自己回合基本要出）；再退到锦囊类别，最后才用兜底。
- **断言**：`_checks-ai.ts` 新增「白板技能第四批」11 条——孤城：进候选、报价能执行、落到选目标、选的是手牌最多的敌人、拼点挑点数最小的牌、没赢后 `guchengCount=1` 且 `extraSlashCount ≥ 99`；周旋：进候选、报价能执行、弃小点【闪】且留下【桃】和【杀】、有【杀】时记【闪】、只剩【桃】时不报价。
- **验证**：`_checks-ai.ts` 全通过；`npm run check` 75 项全通过；`npm run check:selfplay:fast` 20 局 0 失败 0 rejected（hashAgg 5421519bee68b556，与上批一致——固定种子 1000–1019 未覆盖这两名武将，故 hash 不变属预期）；`npm run check:regression` 通过（日志 `.batch/regression-p1-4.log`）。

#### F-122 戚乱的「本回合死亡数/击杀数」从不清零，X 累积成整局死亡总数（P1，已修复）

- **文本依据**：戚乱（何太后）「一名角色的回合结束时，你可以摸X张牌（X为你**本回合**杀死的角色数的两倍加**本回合**死亡的角色数）」。
- **修复前现象**：`game-actions/dying.ts` 每次死亡都做 `state.turnDeathCount += 1`、并把 `state.turnKillCounts[凶手] += 1`，但 `state.turnDeathCount` / `state.turnKillCounts` 全仓没有任何重置点（`Select-String 'state.turnDeathCount = '` 只有这一处自增）。于是第一个回合以后的 X 一直累加整局的死亡与击杀，戚乱从「摸 0~4 张」变成「越到后期摸得越多」。
- **只读探针输出**：预置 `turnDeathCount=9`、`turnKillCounts=[4,0,…]` 后跑 `runTurnStart`，修复前 `deaths=9 kills=[4,0,0,0,0,0]` 原样带进新回合；修复后 `=0` / `undefined`。
- **根因**：同 F-120 的「阶段作用域字段漏了另一侧」——累加写了、复位没写。这次作用域在 `state` 上而不在武将上，所以先用 `state.turn*` 字段做了一次全扫（除 `turnSerial/turnPhase` 两个本来就该单调的量外，只有这两个计数缺复位）。
- **改动位置**：`client/src/engine/turn-start-phase.ts` 的 `runTurnStart`，紧跟 `state.attackUsedThisTurn = 0` / `state.slashUsedThisTurn = 0` 之后补 `state.turnDeathCount = 0`、`state.turnKillCounts = undefined`。
- **断言**：`_checks-skills-4b.ts` 新增「戚乱 / 罪论」段——「新回合开始时死亡数与击杀数都复位」（预置 9 / 1×4）；「本回合 1 杀 1 死时 X=3（1×2+1）」（`triggerQiluan` 的 `qiluanCount`）。
- **验证**：`_checks-skills-4b.ts` 全通过；`npm run check` 75 项全通过（174.6s）；`check:selfplay:fast` 20 局 0 失败 0 rejected；`check:regression` 通过。

#### F-123 罪论的「本回合未弃置过牌」恒成立：`discardedCardThisTurn` 只复位、从不置位（P2，已修复）

- **文本依据**：罪论（诸葛瞻）「结束阶段，你可以观看牌堆顶的三张牌，获得其中X张（X为你满足的选项数）：1.本回合造成过伤害；2.本回合未弃置过牌；3.手牌数为全场最少」。
- **修复前现象**：`turn-start-phase.ts` 每次回合开始把 `general.discardedCardThisTurn = false`（两处），但全仓没有任何地方把它置为 `true`。于是选项 2 永远满足，X 至少为 1；实际「弃过牌」的角色也照样白拿一张。
- **只读探针输出**：同一名角色弃置一张牌后跑 `runEndPhaseSkills`，修复前 `zuilunMet=["本回合未弃置过牌"]`；修复后 `zuilunMet=[]`（描述转为「你未满足任何选项」）。
- **根因**：同 F-119 的「只读未写」的镜像形态——只复位、不置位。全仓 `*Used/*UsedThisTurn` 类字段做一次配对扫描后，只有它命中（其余 `sijianUsed`、`juhuoUsed` 等都同时有复位与置位）。
- **改动位置**：`client/src/engine/game-actions/base.ts` 的弃牌原语 `discardCardsOf`（弃牌批次唯一收口处，17 个调用点）里补 `general.discardedCardThisTurn = true`。只判弃置者本人：别人的牌被别人弃置走的是 `removeCardFromHandOrEquip` + `state.discard.push`，不经此原语。
- **残差（未改，已知）**：少数技能成本直接 `removeCardFromHandOrEquip` + `state.discard.push`（如本批刚写的周旋），不经过 `discardCardsOf`，因此那类弃置不会让罪论的选项 2 失效——属于「弃置」原语不统一的遗留，记在此处备忘。
- **断言**：`_checks-skills-4b.ts` —— 「没弃过牌时「本回合未弃置过牌」成立」与「弃置过牌后不再成立」两条，前者锁行为、后者是修复前必失败的那条。
- **验证**：同 F-122。

#### F-124 阶段额度字段的读写配对体检脚本（P3，工具，无行为改动）

- **背景**：F-119～F-123 五个 bug 全是同一类形态——字段声明了、守卫读了，但写入（或复位）漏在别处，`tsc` 与既有断言都不报。
- **新增**：`client/scripts/audit/phase-marks.mjs`（`node scripts/audit/phase-marks.mjs`）。从 `shared/src/types` 取字段声明，扫 `client/src/engine` 的点访问，按写入形态分成 置位 / 复位 / 累加 / 读，输出四段：A 只读未写、B 只有复位没有置位、C 只加不减、D 声明后从未引用。
- **当前基线**（修复 F-119～F-123 之后）：A 只剩 1 个误报（`liyuGainCount` 只以对象字面量写进 `pending.context`，脚本按点访问判定看不到）；B 为 0；C 4 个均为设计如此（`zhangyuGainedCount`、`anranCount` 是整局累计且文本没写作用域；`shiyuUsedCount` 由 `shiyuUsedRound` 配对；`skillUses` 是战斗统计）；D 6 个死声明：`zhongjiUses`、`dongxuPhaseKey`、`zhengbinPhaseKey`、`xianzhuPhaseKey`、`daqiaoMouGuoseUses`、`jianliUses`（对应技能各自的额度由 `skillsUsedThisTurn` / `zhengbinCount` / `xianzhuCategories` 执行，未见破坏，故本批不删，留给结构清理单独提交）。

#### F-125 藤甲只挡伤害不挡结算：普通【杀】照样要求出【闪】，命中类武器还会跟着触发（P1，已修复）

- **文本依据**：藤甲——锁定技，【南蛮入侵】、【万箭齐发】和普通【杀】对你无效。「无效」是整张牌不产生效果，不是「受到伤害时减为 0」：既不该询问【闪】，也不该给寒冰剑、麒麟弓这类命中后才发动的武器留触发点。
- **修复前现象**：种子 1568478628 的 a126（借刀杀人令郭嘉对诸葛亮出普通【杀】）之后紧跟 a127「诸葛亮没有出【闪】」——诸葛亮当时装着♣2【藤甲】，引擎却按正常流程推了 DODGE，出完闪再进伤害层把伤害清零，寒冰剑照样弃掉了藤甲。
- **只读探针输出**：把 `index.ts` 里新增的藤甲分支临时改成 `if (false && …)`，`_checks-engine-rules.ts` 立刻 `FAIL 藤甲：普通【杀】不询问【闪】（修复前会推 DODGE）`、`FAIL 藤甲：日志写明【杀】无效、目标未受伤、【闪】仍在手里`；还原后同文件「检查全部通过」。
- **根因**：藤甲的「杀无效」只写在 `damage.ts` 的伤害入口（`if (nature normal && 藤甲) return 0`），属于结算末端；`handleSlash` 的目标循环里只处理了仁王盾，没有在推 DODGE 之前判藤甲。归到「引擎机制：牌的无效判定放在错误阶段」。
- **改动位置**：`game-actions/card-play.ts` 的【杀】目标循环（原 `index.ts`，同期重构后移入该文件），仁王盾分支之前新增藤甲分支：`nature === 'normal'` 且 `ignoresArmor`（青釭剑 / 忠义 / 陷阵）都为假时，记日志「【X】的【藤甲】使普通【杀】无效」、`noteSlashTargetResolved` 后 `continue`，不再推 DODGE，也不调 `compensateGreenDragon`（没有【闪】，青龙不该补刀）。
- **断言**：`_checks-engine-rules.ts` 新增「藤甲：普通【杀】不询问【闪】」「藤甲：日志写明【杀】无效、目标未受伤、【闪】仍在手里」「藤甲不挡火【杀】（仍询问【闪】）」「青釭剑无视藤甲（仍询问【闪】）」四条。
- **验证**：`_checks-engine-rules.ts` 全部通过；`npx tsc --noEmit` 无新增报错。

#### F-126 求桃按「顺时针」问了：吕布回合诸葛亮濒死，实际 2→3→4→5→0，应为 2→0→5→4→3（P1，已修复）

- **文本依据**：濒死求桃从当前回合角色开始，按逆时针顺序依次询问。
- **修复前现象**：种子 1568478628 的 a176 起，吕布(2) 回合把诸葛亮(3) 打进濒死，询问顺序是 吕布→诸葛亮→郭嘉→黄月英（2→3→4→5→0），把逆时针走反了；用户实测正确顺序为 吕布→赵云-竞→黄月英→郭嘉→诸葛亮（2→0→5→4→3）。
- **只读探针输出**：`_checks-engine-rules.ts` 新增「3v3 吕布回合诸葛亮濒死」用例前，旧实现给出 `2,3,4,5,0`（与实战日志一致），新用例断言 `2,0,5,4,3` 时失败。
- **根因**：`dying.ts` 的询问顺序用 `(startPos + i) % len`（下标递增）。座次表在桌面上的排列是顺时针的，逆时针应取下标递减；F-107 当时按代码注释「0→1→… 为逆时针」把方向写反了。
- **改动位置**：`game-actions/dying.ts` 的 `askOrder` 循环改为 `(startPos - i + len * 2) % len`，并更正文件顶部注释。
- **断言**：`_checks-engine-rules.ts` 三条：「放弃后按逆时针轮转（姜维 5 → 华佗 4）」「欢乐成双：求桃从当前回合角色开始，按 0→3→2→1 号位的逆时针方向」「求桃逆时针：吕布 2 → 赵云-竞 0 → 黄月英 5 → 郭嘉 4 → 诸葛亮 3」。
- **验证**：`_checks-engine-rules.ts` 全部通过。
- **回归说明**：`check:regression --check` 报 `pair-warm: 胜方 warm → cool`。把求桃方向临时改回下标递增、pair 7000 仍判冷方胜（162 步），说明这处漂移来自同期重构/其它改动，不是本条目；基线归该批改动更新。

#### F-127 单文件版音效与语音整片静音：写死 `/audio/...` 且 file:// 下没有 HEAD 探测（P1，已修复）

- **文本依据**：素材说明要求「播放 `public/audio` 下的音效与语音」；单文件版是双击 html 用 file:// 打开的离线形态。
- **修复前现象**：用户实测「音效和语音没有正常播放」：按钮、摸牌、受伤、判定、胜负音全无，武将台词也没有。只有 Web Audio 合成的提示音能响（且单文件版里也听不出素材音）。
- **只读探针输出**：浏览器本地存储里该对局的 origin 是 `_file://`（`sgsoffline.matchLogs.v1` 落在 file:// 下）；同目录 `http://localhost:5174/audio/system/button-down.ogg` HEAD 返回 `200 audio/ogg`，说明素材本身没问题，是 file:// 下 `/audio/...` 被解析到盘符根目录、且 `fetch(HEAD, file://)` 被浏览器拒绝。
- **根因**：两处叠加——(1) `sfx.ts` / `voice.ts` 把路径写死成 `/audio/...` 绝对路径；(2) 单文件构建脚本既不内嵌音频清单、也不把 `audio/` 复制到 html 旁边，构建出的 html 身边根本没有素材。
- **改动位置**：
  - 新增 `client/src/audio/audio-source.ts`：`audioUrl(rel)` 用 `new URL('.', document.baseURI)` 按页面所在目录拼 `audio/<rel>`，file:// 与 http 都成立；`audioManifest()` 读构建内嵌的 `window.__SGS_AUDIO_MANIFEST__`。
  - `sfx.ts`：素材 id 改为相对（`system/button-down.ogg`），有内嵌清单时按清单判可用，没有才退回 HEAD 探测；`Audio` 的 `error` 事件把该 id 标为不可用。
  - `voice.ts`：目录前缀改为 `skill` / `card` / `equip`，播放时 `new Audio(audioUrl(path))`。
  - `scripts/build-standalone.mjs`：构建后生成 `audio/` 素材清单（8706 个 .ogg 相对路径）内嵌进 html，并把 `dist/audio` 复制到 html 旁边（同名同大小跳过，避免每次重搬 376MB）。
  - `.gitignore` 忽略根目录 `/audio/`（与 `client/public/audio/*` 同口径，素材不入库）。
- **断言**：`_checks-engine-rules.ts` 新增三条源码级断言——`audio-source.ts` 用 `new URL('.', href)` 且拼 `audio/${rel}`；`sfx.ts`/`voice.ts` 不再出现 `'/audio/'` 字面量；`build-standalone.mjs` 含 `__SGS_AUDIO_MANIFEST__` 与 `join(outDir, 'audio')`。
- **验证**：`_checks-engine-rules.ts` 全部通过（修复前三条断言必然失败：旧代码全是 `/audio/` 绝对路径，构建脚本也没有清单与复制）。
- **打包验证**：`npm run build:standalone` 已重跑——`SGSOffline.html` 34.81 MB、内含 `__SGS_AUDIO_MANIFEST__` 清单，根目录生成 `audio/`（8706 个文件，含 `system/button-down.ogg`、`skill/jianxiong1.ogg`、`system/BGM/front-bgm.ogg`）；`npm run check` 全部 75 项通过。

#### F-128 国色（谋大乔）在 AI 侧完全空转：两次额度整局不用，零成本的「拆乐」也没人动（P1，已修复）

- **文本依据**：国色——出牌阶段限两次，你可以选择一项：1.将一张牌当【乐不思蜀】使用；2.弃置场上的一张【乐不思蜀】。选择结束后，你摸一张牌。
- **修复前现象**：`daqiao_mou_guose` 在 `local-ai.ts` / `ai-*.ts` 里零字面引用，谋大乔整局只出【杀】和装备；其中「拆乐」不用弃自己的牌、反而摸一张，是纯赚，也被空过。
- **根因**：技能从未接入报价列表。另需注意 `skillBaseId` 只归一 `_jie_` / `_jing_`，`daqiao_mou_guose` 与界大乔的 `daqiao_jie_guose` 互不匹配，既有界版国色分支不会「顺带接管」谋版，所以这不是接线遗漏而是压根没有入口。
- **改动位置**：`client/src/engine/local-ai.ts`，紧接界大乔国色块之后新增两块报价：
  - 拆乐：自己或队友判定区有【乐不思蜀】→ 72 分（主帅 +8、自己 +6），`useSkill('daqiao_mou_guose', [目标])` 不传 `cardIds` 即走该模式。
  - 放乐：敌人判定区干净 + 手里有非【桃】且 `keepValue ≤ 85` 的牌 + 手牌 ≥ 3 → 58 + 目标防御权重，垫最便宜的那张。
- **断言**：`client/checks/engine/_checks-ai.ts` 新增六条——拆乐进入候选 / 可执行 / 判定区清空且手牌 2→3；放乐进入候选 / 可执行 / 乐落进敌人判定区且手牌数不变；另加「本阶段两次用完不再报价」。临时在两处 `knowsSkill(...)` 前加 `false &&` 后这六条全部 FAIL。
- **验证**：`_checks-ai.ts` 全部通过；`tsc -b` 通过。

#### F-129 荐言（界徐庶·潜心觉醒衍生技）：类别/颜色五个选项一律被兜底放弃（P1，已修复）

- **文本依据**：荐言——出牌阶段各限一次，你可以选择一种类别或颜色，随机亮出牌堆中一张此类别或颜色的牌，然后令一名角色获得之。
- **修复前现象**：`xushu_jianyan` 是 `grantedSkills`（觉醒后获得），AI 侧零引用；觉醒后五种 kind（基本/锦囊/装备/红/黑）全部空过，`xushu_jianyan_kind` 的选项落到 `decideUnregisteredSkill` 兜底。
- **根因**：缺两处——(1) 没有报价，技能永远不进候选；(2) `ai-skill-option.ts` 没有该 skillId 的 case，不知道按什么维度挑类别。
- **改动位置**：
  - `local-ai.ts`：按**牌堆第一张符合该 kind 的牌**的 `keepValue` 排序，最高者 ≥55 才报价，分数 48 + 价值/4。口径与引擎一致——引擎是 `state.deck.find(jyMatch)`，亮的就是第一张，所以按类别平均价值挑会为了「基本牌好」去拿一张实际是【闪】的牌。
  - `ai-skill-option.ts`：新增 `case 'xushu_jianyan_kind'`，逐项 `state.deck.find` 取第一张，选价值最高的 kind。
  - `ai-respond-branches.ts` 的 `respondChooseTarget`：新增 `xushu_jianyan_target`——只给己方，血量最低优先，同血主帅优先（原兜底按座次可能把牌发给敌人）。
- **断言**：`_checks-ai.ts` 新增五条——进入候选 / 可执行 / 落到选类别 / 类别选「红色」而非「基本牌」/ 牌给 1 血队友。同 `false &&` 探针，五条全 FAIL。
- **验证**：同 F-128。

#### F-130 P1 剩余白板清单复核：8 条真缺 AI，其中 1 条还缺引擎结算（P3，记录）

- **复核方式**：脚本按 `^ {16}id:` 锚定技能对象（武将对象缩进 8 空格，早先版本把武将 id 混进了清单），排除 `generals.ts` 自身与 AI 文件后分「无实现 / 仅缺 AI」两档，再按 `skillBaseId` 逐条回查基础 id。
- **结论一（扫描口径的坑）**：变体与衍生技会复用基础 id，字面 id 扫描必然误报。界华佗【青囊】走经典 `huatuo_qingnang` 的 handler 与 `local-ai.ts:1401` 的报价；界姜维【挑衅】、界陈宫【明策】分别挂在 `jiangwei_tiaoxin` / `chengong_mingce` 上且 AI 已有分支。这三条不是白板，早先清单里的「无实现」判断作废。
- **结论二（真白板 8 条）**：密诏（刘协）、爵制（裴秀）、极略（神司马懿）、威抚（牵招）、定州（**神鲁肃**，此前误记为界鲁肃——`lusu_jing_dingzhou` 挂在 `lusu_shen` 的技能表里）、佐练（蔡瑁）、谏立（桓阶）、募讨（鲍信）——基础 id 在 AI 侧同样零引用。
- **结论三（引擎缺口的更正）**：
  - 威抚：**此前记「额外目标没有落点」是错的**。`slashMaxTargets`（`index.ts`）里已有该分支：判定牌类别相同的下一张牌目标数上限 +1，`card-use.ts` 里同时给 `card.noRange`。所以威抚引擎是完整的，缺的是 AI——而且缺的不只是一个报价：AI 的出杀候选是 `offer('slash', …, targetIndices: [slashTarget.index])`，只会挑一个目标，也不会利用「无距离」。只加报价等于净亏一张，必须**先做 AI 的多目标/无距离出杀规划**再接它。
  - 定州：`runLushuJingDingzhou` 只发 `askGiveCards` 询问交牌，`SKILL_GIVE_CARDS` 的通用结算里没有该 skillId 的后续分支，「获得其场上的所有牌」没有结算——这条已在 F-131 修掉。
- **结论四（净亏牌，AI 不该报价）**：爵制（弃至少两张换随机一张，无点数偏好时纯亏一张）、密诏（全手牌交出换一次拼点，自己被清空防御）。这两条建议保持不报价，等作者确认是否要改成条件式报价。
- **剩余待评估**：极略、佐练、谏立、募讨——都涉及二次确认或复合结算，需先定口径（同 F-118 的处理方式）。

#### F-134 极略（神司马懿）不是白板，但其中的「鬼才」在 AI 侧没人动（P1，已修复）

- **文本依据**：极略（拜印觉醒获得的衍生技）——你可以移去 1 枚“忍”，于对应时机发动下列一项技能：“鬼才”、“放逐”、“集智”、“制衡”或“完杀”。
- **修复前现象**：`turn-judge-phase.ts:403` 早就承认「有“忍”且手里有牌」的神司马懿可以介入判定；但 AI 的 `JUDGE_INTERVENE` 分支只认 `simayi_guicai` / `simayi_jing_guicai`，`simayi_shen_guicai` 不在名单里，候选为空，一律放弃。
- **只读探针输出**：带 `JUDGE_INTERVENE`（盟友的【乐不思蜀】判到♠7、神司马懿手里有♥9【闪】、忍=1）跑 `_checks-ai.ts`。修复前该断言 FAIL（`chosen=judge_intervene:decline`）；把 `isShenGuicai` 接回 `isGuicai` 之后 `chosen=judge_intervene:card`，忍从 1 变 0。
- **根因（清单口径的第三次修正）**：F-130 按 `simayi_shen_jilue` 单个 id 扫描判白板，但极略是衍生技，实际能力落在五个子技能 id 上。逐条复核：制衡有分支（`local-ai.ts:1417`）、集智 3 处、放逐 2 处、完杀是锁定技（无需 AI 决策），**只有鬼才缺失**。
- **改动位置**：`ai-respond-branches.ts` 的改判分支，新增 `isShenGuicai = knowsSkill(asker, 'simayi_shen_guicai') && (asker.renjieMarks ?? 0) > 0` 并入 `isGuicai`。取牌池本来就只取手牌，与引擎「极略·鬼才只能用手牌」一致；“忍”的扣除在引擎侧（`respond-simple.ts:659`），AI 只负责不报付不起的价。
- **断言**（`_checks-ai.ts`，1 条）：极略·鬼才——盟友的【乐不思蜀】判到黑桃时，会移去“忍”改判（同时校验 `renjieMarks` 从 1 归 0）。
- **验证**：`_checks-ai.ts` 全过（含本条）；`tsc -b` 通过；`npm run check` 75 项全通过（169.3s）；`check:selfplay:fast` 20 局 0 失败 0 rejected（hashAgg `2d36b1aaae503514`，与上一批一致——这 20 局里没有神司马懿）；`check:regression` 退出码 0。
- **仍未覆盖（写进决策清单）**：佐练（蔡瑁）、谏立（桓阶）、募讨（鲍信）三条要作者先定口径——佐练是把随机牌换成牌堆里的【火杀】（数量不变、可能给对手一张攻击牌），谏立是给牌换一次出牌且自己可能挨 1 点，募讨是多段延迟结算；爵制、密诏维持不报价（净亏牌）。



#### F-132 威抚（牵招）：AI 从不报价，而且「无距离 + 多指一名」在引擎里根本走不通（P1，已修复）

- **文本依据**：威抚——出牌阶段限一次，你可以弃置一张牌并判定。若判定牌与你弃置的牌类别相同，你摸一张牌；本回合你的下一张与此判定牌类别相同的牌无距离限制且可以多指定一个目标。
- **修复前现象**：
  - AI 侧 `ai-*.ts` 对 `qianzhao_weifu` 零引用，整局不发动。
  - 更关键的是**就算报价也没用**：AI 的出杀只报 `targetIndices: [slashTarget.index]`（单目标），候选又只取 `inRangeFoes`，威抚的两项收益一项都兑现不了——单加报价等于净亏一张。
  - 引擎侧也不再是 F-130 记的「完整」。`card-use.ts` 里给 `card.noRange` 的那段发生在**「指定目标后」**，而目标数 / 距离是在 `handleSlashUse` 里**先校验**的；`legal-actions.ts` 的 `cardUseInfo` 候选列表同样只认呼枭。于是「范围外的第二个目标」在候选层就被判不可用，在结算层被距离循环拒掉。
- **只读探针输出（修复前）**：牵招 0 号位、敌人 3/4/5、0 号位只与 5 相邻。`opts1 = ['slash']`（没有 `skill:weifu`）；手动补上报价后 `weifu run true`、`mark basic`，但紧接着 `slash run false`，日志里只停在威抚那几条，**没有「使用【杀】」**，体力不变——也就是多目标那一手被引擎拒了。把 `card-play.ts` 与 `legal-actions.ts` 的放行补上之后同一条探针变成 `slash run true`、日志「【牵招】对【郭嘉】、【孙权】使用了♠7【杀】」、响应队列里两条 `dodge`。
- **根因**：威抚的「无距离」只写在了结算的**后段**（指定目标后），没有参与目标合法性判定；AI 也没有多目标出杀的能力。两个原因叠在一起，才让「引擎看起来是完整的」。
- **改动位置**：
  - `local-ai.ts` 出杀段：`slashMaxTargets(state, active, slash) ≥ 2` 时从「其余敌人」里补一个 `secondFoe`（范围外的敌人也进候选，靠威抚的无距离够到），收益里加第二目标的期望伤害，`offer('slash', …, { targetIndices: slashTargets })` 传两名。
  - `local-ai.ts` 结姻之前新增威抚报价：`hand ≥ 3` 且有【杀】、没有同回合同类别的标记时报价 50（够不到任何人时 +12），代价取一张非【桃】的低价值牌。标记口径与 `card-use.ts` 一致（同一 `turnSerial` 且类别非空），避免连发两次把判定类别覆盖掉。
  - `game-actions/card-play.ts` 的距离循环：新增 `weifuNoRange`（同 `turnSerial` + 同类别 + 是【杀】类牌）并入放行条件。
  - `legal-actions.ts` 的 `cardUseInfo`：同一口径并入【杀】候选列表——候选层不跟上的话，AI 点出的范围外目标会在 `use()` 里被 `info.targets.includes` 挡掉。
- **断言**（`_checks-ai.ts`，6 条）：
  - 威抚：手里有【杀】、有废牌、手牌≥3 时进入候选；
  - 威抚：报价能真正执行；
  - 威抚：判定后记下本回合的类别标记（判定牌是基本牌）；
  - 多目标杀：有标记时一杀打两名敌人（其中一名原本在范围外）——看「问了几个闪」，空手敌人没有闪，伤害还挂在队列上；
  - 多目标杀：没有标记时只打一名（护栏，防止「多目标」被无条件放宽）；
  - 多目标杀：短兵的额外目标只取距离1以内（第二个目标要按「+1」的来源分别约束：陷阵只能点拼点对手、短兵要求距离1、其余来源超距仍会被引擎拒）。
- **验证**：`_checks-ai.ts` 6 条全部通过；`tsc -b` 通过；`npm run check` 75 项全通过（186.2s）；`check:selfplay:fast` 20 局 0 失败 0 rejected（hashAgg `2d36b1aaae503514`）；`check:regression` 退出码 0。
- **并发干扰记录（第三次）**：这一批验证先后被另一会话的中间态挡住三次——`_checks-engine-rules.ts` 第 141 行把 `const s = build(...)` 并进注释行；`game-actions/index.ts` 出现 `Cannot assign to 'rejectedMuted' because it is an import`；`responses/support.ts` 的 `xianfuHealDepth` 重复声明；最后是 `_checks-skills-1b.ts` 里慷忾的断言（对方随后把语义从「自己也询问」改成「不询问」）。都不是本批改出来的，也没有动他人的半成品，每次都等对方补完、`tsc` 回 0 才继续。中途本机还掉线过一次，`check:regression` 因此重跑了两轮才有结论。




#### F-131 定州（神鲁肃）只结算了「交牌」这一半：交完之后「获得其场上的所有牌」没有实现（P1，已修复）

- **文本依据**：定州——出牌阶段限一次，你可以交给一名场上有牌的其他角色 X 张牌（X 为其场上的牌的数量），然后你获得其场上的所有牌。
- **修复前现象**：`runLushuJingDingzhou` 校验完「目标场上有牌、自己手牌够付」就发 `askGiveCards`，`SKILL_GIVE_CARDS` 的通用结算里只有弘援、恩怨、谦雅、逆固这类 skillId 分支，没有 `lusu_jing_dingzhou`——于是对方场上那 X 张牌**留在原地**，自己白送 X 张手牌。AI 侧也从未报价（`lusu_jing_dingzhou` / 基础 id `lusu_dingzhou` 在 `ai-*.ts` 零引用）。
- **改动位置**：
  - `game-actions/index.ts` 的 `SKILL_GIVE_CARDS` 结算，在交牌日志之后新增定州分支：逐个装备槽 `clearEquipSlot`（顺带 `triggerXiaoji` / `checkTuntian`），再把目标判定区的牌整段 `splice(0)`，合并后 push 进发动者手牌。按「获得」进手牌，不用 `applyFieldMove`（那是移动到自己的装备区，判定区的乐/兵粮到手本来就能用）。
  - `local-ai.ts` 新增报价：只挑「场上牌最值钱」的敌人（武器 +10、防具 +10、±1 马各 +5、判定区每张 +8），要求手牌数 > X（留着底牌），并在付出去的那几张均价超过 78 时按差额扣分；分数 46 + 场上价值 + min(10, X×2) − 扣分，≥58 才报。
- **断言**：
  - `_checks-skills-4b.ts` 两条：交牌询问按 X=2 弹出；交牌后发动者手牌里出现对方的武器与判定区【乐不思蜀】、对方装备区与判定区清空、对方拿到交出去的两张牌。
  - `_checks-ai.ts` 三条：进入候选；报价能执行并弹出交牌询问；AI 交牌后拿到对方的武器与防具。
- **验证**：`_checks-skills-4b.ts`、`_checks-ai.ts` 均「检查全部通过」；`tsc -b` 通过；`npm run check` 75 项全通过（314.1s）；`check:selfplay:fast` 20 局 0 失败 0 rejected；`check:regression` 退出码 0。
- **探针没跑成，说明一下**：本来要在定州分支前加 `false &&` 让断言 FAIL，但那一刻主树被另一会话的重构打断（见下），编译不过，探针作废。修复前的证据因此是代码路径而非探针：`SKILL_GIVE_CARDS` 的 `if/else` 里原本没有任何 `lusu_jing_dingzhou` 分支，交完牌即 `shift()` 结束，对方场上牌不可能移动。
- **并发干扰记录**：探针期间另一会话把 `resolveNegateWindow` / `resolveXiantuCost` / `GOUDE_KINGDOM` / `applyShize` 从 `index.ts` 抽到**新建但未纳入版本控制**的 `game-actions/skill-core.ts`，新文件没有 `export`，`index.ts` 仍按旧方式 import 与 re-export；另有一处 `equippedCount` 应为 `equipCountOf`。这些不属于本批改动，没有擅自修他人的半成品——等对方补完、`tsc` 恢复 0 之后才复跑验证。




#### F-133 魏延【奇谋】只能失去 1 至（当前体力值-1）点，与「任意点体力」不符（P2，已修复）

- **文本依据**：`generals.ts`：限定技，出牌阶段，你可以失去任意点体力，摸X张牌，然后你本回合计算与其他角色的距离-X、使用【杀】的次数上限+X（X 为你以此法失去的体力数）。
- **修复前现象**：`useCaseWeiyanQimou` 把上限写成 `general.hp - 1`，体力 3 的魏延只能选 1/2 点，永远换不到「失去全部体力」。另外 `respond.ts` 的 `SKILL_QIMOU_HP` 在 `loseHp` 之后立刻摸牌并写加成——上限一旦放开，失去全部体力会当场进濒死，濒死角色却先摸到了牌（甚至可能是自己要用的【桃】），与「先结算濒死、再继续技能效果」相反。
- **改动位置**：
  - `game-actions/index.ts` 的 `useCaseWeiyanQimou`：`maxLoss = general.hp - 1` → `general.hp`（体力 1 点时也能失去 1 点、进濒死）。
  - `game-actions/respond.ts` 的 `SKILL_QIMOU_HP`：`loseHp` 后若 `targetGeneral.hp <= 0`，改推一条 `autoExecute` 的 `SKILL_ACTIVATE_CONFIRM`（`skillId: 'weiyan_qimou_finish'`，`context.qimouAmount` 带 X），把摸牌与距离/杀次数加成排到抢救之后；未进濒死仍走原来的同步结算。
  - `game-actions/auto-execute.ts` 新增 `weiyan_qimou_finish` 处理器（救回后摸 X 张、写 `qimouDistanceReduce` / `qimouSlashBonus` 并记日志）。
  - `pending-context.ts` 新增 `qimouAmount?: number`。
  - 客户端面板（`GamePage.tsx`）与 AI 取值（`ai-respond-branches.ts`）本来就按 `ctx.maxHpLoss` 渲染/取值，自动跟随；AI 报价仍是 `hp >= 3` 且最多失 2 点，不会把自己送进濒死。
- **断言**（`_checks-engine-rules.ts`，4 条）：体力 2 时 `maxHpLoss` 为 2（修复前为 1，会 FAIL）；选 2 点后体力为 0、手牌未增加、队列首条是求桃；用【桃】救回到 1 点后仍在队列里等自动结算；自动结算后摸 2 张且距离-2、杀次数上限+2。
- **验证**：`_checks-engine-rules.ts` 全片通过；`npx tsc --noEmit` 干净；`npm run check` 75 项全通过（`.batch/check-full-12.log`，174.3 秒）。
- **回归对照**：`npm run check:regression -- --check` 报 `pair-warm: 胜方 warm → cool`，与 F-126 记录的是同一处既有漂移。A/B 已核实与本改动无关：pair 7000 在「`maxLoss = general.hp`」与临时还原成「`general.hp - 1`」两次都判 `winner=cool steps=162`，且 AI 侧奇谋取值为 `min(2, maxLoss)`，两种上限下所选点数完全相同。基线文件 `client/scripts/baselines/selfplay.json` 未改动。
- **并发干扰记录（第三次）**：本轮开工前本机两次掉线（环境 `offline`），落盘前一度只完成定位；恢复后按现状重读 `useCaseWeiyanQimou` / `SKILL_QIMOU_HP` / `qimou_finish` 相关代码再改，未覆盖他人写入。

#### F-135 牌名竖排被拆成两列（P3，已修复）

- **文本依据**：牌面牌名是单列竖排书法字，四字牌名（【过河拆桥】【无懈可击】【兵粮寸断】等）应与两字牌名一样整串落在一列。
- **修复前现象**：悬停/选中显示纸签牌名时，四字牌名在第三字后换列——`过`/`河`/`拆`一列、`桥`单独一列（截图 2026-12-05 09:12）。
- **根因**：`.cf-name` 用 `max-height: 74%` 限制竖排列长，但竖排书写模式下这个百分比按**牌宽**解析（76×108 的牌只给到约 5.2em），四字牌名正好压线换列。
- **改动位置**：
  - `client/src/pages/game/card-face.css` 的 `.cf-name`：去掉 `max-height`，加 `white-space: nowrap` 锁死单列，字号改成 `min(1.96em, 6.2em / var(--cf-name-len))` 按字数收。
  - `client/src/pages/game/display-parts.tsx`：把 `--cf-name-scale` + `cardNameScale()` 换成 `--cf-name-len`（牌名字数），字号规则只留 CSS 一处。
- **验证**：无头 Chrome 渲染 1–5 字牌名 × 108/130/157px 牌高，全部单列且不出框（`.rebon/nametest/test-card-name4.html`）；`tsc -b` 通过；`npm run build:standalone` 产物已包含新规则。

#### F-136 文档口径与盘点脚本的 testRefs 盲区（P1，已修复）

- **修复前现象**：`docs/DEVELOPMENT.md` 仍写「乱斗版 252 名」「options.ts 68 条」并引用不存在的 `docs/skill-implementation-plan.md`；`README.md` 写「三种模式」「268 张 webp」；`ui-polish-plan.md` 以「73 项通过」为当前口径；`AI决策链路/01..03` 的行号与 HEAD `1f268aa` 绑定且整体漂移 90–840 行，还引用已删除的 `docs/武将定位校验/`；`general-calibration.md` 参数表缺 5 个实际存在的开关；`position-scores.md` 头部混入 3 行 npm banner。另：`scripts/audit/skills-inventory.mjs` 的 `testRefs` 恒为 0。
- **根因**：文档没有「最后核对 + 生成命令」头，生成物与手写内容混在一起；盘点脚本只扫 `src/engine` + `src/modes`，`isTestFile` 又按文件名 `_` 前缀判定，而 engine 里没有 `_` 开头文件，`client/checks/` 根本没进扫描。
- **改动位置**：
  - `docs/DEVELOPMENT.md`：头部写核对口径（377 将 / 746 技能 / 75 片）；252→323；68→59（注明其余仍在 `index.ts`）；删 `skill-implementation-plan.md` 引用；目录树补 `fx/`、`pages/game/`，模式补 Roguelike；模块表补 5 个 AI/标签模块。
  - `README.md`：三种→四种玩法（补肉鸽行、`modes/` 说明、check 注释）；268→347 张 webp。
  - `docs/ui-polish-plan.md`、`docs/selfplay-validation.md`、`docs/AI决策链路/*`：加「文中数字/行号是当时快照」口径头（不篡改历史验证记录）；AI 链路另注明行号漂移实测值与 `docs/武将定位校验/` 的去向。
  - `docs/general-calibration.md`：补齐 `--max-steps` / `--out` / `--patch` / `--tags` / `--reuse`，`--lineup-seed` 写默认值。
  - `docs/position-scores.md`：去掉 npm banner，保留生成命令。
  - `client/scripts/audit/skills-inventory.mjs`：扫描根加 `checks/`；测试判定改为「路径以 `checks/` 开头 或 旧文件名规则」；口径注释同步。
  - `docs/AI决策链路/03-技能发动与手牌管理.md` 的 D-06：补「2026-12-05 复核，御策缺陷仍在（只有 +5 记账，没有响应分支）」。
- **验证**：`node scripts/audit/skills-inventory.mjs` 重跑 → 377 将 / 746 技能，`zeroImpl=2`、`baseOnly=10`、`normalizationGaps=0`；`testRefs>0` 的技能从 **0 → 516/746**，`implRefs>0` 744、`aiRefs>0` 603。文档改动不影响引擎，`npm run check` 无需重跑（上一批 75/75 结论仍有效）。
- **口径说明**：`noAi=143` 含被动技，和报告里「27 个可主动决定技能零引用」不是同一口径，不要混用。

#### F-137 SKILL_SCORE 覆盖不足：界/竞形态不继承基分，乱斗池近四成技能落到默认 6（P1，已修复）

- **修复前现象**：`scoreGeneral` 用 `SKILL_SCORE[skill.id] ?? 6`（`ai-draft.ts` 的 `score +=` 行）。探针统计乱斗池 323 名武将共 **678 个技能 id**，直接命中 250 个（37%），剩余 392 个全部按 6 分计：主动 87、限定 21、觉醒 7、锁定 75、被动 202。界/竞形态（`<武将>_jie_<技>` / `_jing_`）即使基技能有登记也不继承——`guanyu_jie_wusheng` 拿 6 分，`guanyu_wusheng` 是 16 分，等于「界关羽」在首抓里和一个没有技能的武将同权。
- **只读探针输出**（`checks/engine/_probe-skill-score.ts` 等临时探针）：
  - `brawl ids=678 direct=250 viaBase=36 missing=392 { passive: 202, locked: 75, active: 87, limited: 21, awakened: 7 }`
  - 表内死键 2 条：`xujing_yuxu`、`xujing_shijian`（许靖技能已改名为 `xujing_boming` / `xujing_ejian`，旧键永远命中不到）。
- **根因**：两处。① 取值只有一个「整 id 精确匹配 + 默认 6」的路径，没有按 `skillBaseId` 归一；② 表是按「哪个武将先参战就补哪个」长出来的，不是按池覆盖率补齐的，界将上线时也常只补基技能。
- **改动位置**：
  - `client/src/engine/local-ai.ts`：`SKILL_SCORE` 325 → 513 条；新增 `DEFAULT_SKILL_SCORE = 6` 与 `skillScoreOf(skillId)`（显式登记 → `skillBaseId` 继承 → 6）；删 `xujing_yuxu` / `xujing_shijian` 两条死键。新增条目按档位分组带注释：主动/限定/觉醒 115 条（8–18 分），锁定技 75 条（6–18 分，6 只给纯负面：中流、寸目、止息、崩坏等）。
  - `client/src/engine/ai-draft.ts`：`scoreGeneral` 改用 `skillScoreOf(skill.id)`；`scoreGeneralForRole` 的前锋位同步加 `FLANK_SKILL_SCORE[skill.id] ?? FLANK_SKILL_SCORE[skillBaseId(skill.id)] ?? 0`。
  - `client/checks/engine/_checks-ai.ts`：新增「[技能权重覆盖]」段四条断言。
  - `docs/design/AI决策链路/01-选将与战略目标.md`：`SKILL_SCORE` 条数与行号、`base` 公式改为 `skillScoreOf`；D-03 追加「2026-12-05 更新（已修）」。
  - `docs/log/doc-engine-review-2026-12-05.md`：新增 §16。
- **断言**（`_checks-ai.ts`，均带总量输出）：
  - 「乱斗池非被动技都有差异化评分」：遍历乱斗池 `skills + grantedSkills`，非被动技必须能解析到登记值（直接或基继承），缺口非 0 即 FAIL。修复前实测 392 个缺口；补齐后 0/476。
  - 「技能权重表没有死键」：每个键必须是某个已定义技能 id 或某个 id 的 `skillBaseId`；修复前 2 条，现 0。
  - 「未登记的被动技落到默认分」：`skillScoreOf('xujing_boming') === 6`，确认表只给有收益的技定价。
  - 「界形态未单列时继承基技能分」：`skillScoreOf('guanyu_jie_wusheng') === SKILL_SCORE['guanyu_wusheng']`。已做修复前必失败探针：临时把 `skillScoreOf` 的继承行摘成 `return DEFAULT_SKILL_SCORE`，该断言 FAIL（输出 `6`），还原后通过。
- **验证**：`tsc -b --pretty false` 通过；`npm run check` **76/76，222.8s**；`check:selfplay:fast`（固定种子 1000–1019）20 局 `failures=0 rejected=0`，`hashAgg` 由 `2d36b1aaae503514` → `7a59f139033820d2`、warmWins 12→9（选将不同导致，属预期漂移，非结算回归）；`check:regression` 见 `.batch/regression-skill-score.log`。
- **影响面**：139 名乱斗武将的 `base` 变化（单将最高 +22：`caomao_sp`、`wangyun_zu`、`liyan`、`duyu`），`base` 极差由 32 扩大；末抓/首抓排序因此更偏向「技能确实强」的武将。
- **残留**：202 个被动技仍落默认 6 分（被动技按类型分档，不逐条定价）；`COMMANDER_FIT` 与 `PRESSURE_COMMANDERS`/`SUPPORT_COMMANDERS` 的覆盖率仍不足（D-03 的另一半，未在本批处理）。
#### F-138 202 个被动技全落默认 6 分，且主帅适性先验（COMMANDER_FIT）至今没有调用点（P1，已修复）

- **修复前现象**：① `SKILL_SCORE` 里 202 个被动技全部未登记，`skillScoreOf` 一律返回 `DEFAULT_SKILL_SCORE = 6`，等于「有被动技的武将」和「没技能的武将」同权；② `scoreGeneralForRole` 至今没有调用点（`grep` 只有定义与 import），`COMMANDER_FIT` / `FLANK_SKILL_SCORE` / `PRESSURE_COMMANDERS` / `SUPPORT_COMMANDERS` 四张表无人读，布阵走 `positionScore` 的标签层；③ `COMMANDER_FIT` 里 `wolong` / `lusu` / `taishici` 三条是死键（真实 id 为 `wolong_jie` / `lusu_jie` / `taishici_jie`）。
- **只读探针输出**（`checks/engine/_probe-passive.ts`、`_probe-role3.ts`，临时文件，验证后可删）：
  - 被动技缺口 202 条，按武将导出 `id / 武将 / 技能名 / 描述`；
  - `COMMANDER_FIT` 缺口 293/323，其中定位含 `support`/`tank` 的 **76** 名（`caocao_jie`、`sunshangxiang_sp`、`lusu_mou`、`guojia_mou`、`xiahoushi`、`luotong`…）；
  - 60 组随机三人阵叠加上下文见「改动位置」第 3 条的权重实验。
- **根因**：① 补表只按「非被动技」分档，被动技被当成「按类型给固定分」；② 角色先验是独立一套口径（`COMMANDER_FIT` + 定位加减 + 前锋技能分），从未接进布阵回调，与标签层 `ROLE_SLOT_BIAS`/`SLOT_OVERRIDE` 双轨；③ 表内三键是旧 id。
- **改动位置**：
  - `client/src/engine/local-ai.ts`：`SKILL_SCORE` 513 → **715** 条，新增「被动技补齐」59 行块（按触发频率 × 单次收益分 6/8/10/12/14/16 六档，6 只给纯负面如 `caocao_jie_shuzhi`、`wuban_zu_muyin`，16 给 `ganning_shen_jieying`、`diaochan_sp_mihui`、`shenzhaoyun_longhun`、`lvboshe_qingjun`）。
  - 同文件 `COMMANDER_FIT` 71 → **147** 条：补 76 名乱斗池 support/tank 武将（`guojia_mou: 18`、`lusu_mou: 14` … `huaxiong_jie: 2`），修 3 条死键（`wolong_jie` / `lusu_jie` / `taishici_jie`）。
  - `client/src/engine/ai-draft.ts`：`scoreGeneralForRole` 拆成 `roleFitOf`（适性增量）+ `scoreGeneralForRole`（整将分）；新增 `ROLE_FIT_WEIGHT = 0.25` 与 `deployRoleTerm(def, position, faction) = clamp(roleFitOf/4, ±6) × 0.25`；`aiDraftRaw` 的 DEPLOY 回调改为 `positionScore(...).total + deployRoleTerm(...)`。
  - 权重取值依据（60 组随机三人阵主帅变化组数）：原始先验 ×0.6 → 43、×0.35 → 33、×0.2 → 26、×0.1 → 19；归一化 `clamp(±6)` ×1 → 27、×0.5 → 21；**归一化 ×0.25 → 6（采用）**。原始先验量级 ±40 远大于席位差，直接叠加等于用未校准表覆盖已校准的标签结果。
- **断言**：
  - `_checks-ai-b.ts`「[技能权重覆盖]」四条改口径：乱斗池技能（含被动）全部登记（678/678）、表内无死键、未登记 id 落默认分、界形态继承基分。
  - `_checks-ai-b.ts` 新增「[主帅角色先验]」五条：乱斗池主帅候选无缺口 / 适性表无死键 / 支援将主帅先验 > 输出将 / 前锋位与主帅位互补 / 折算不超 ±1.5 分；前两条在修复前会失败（缺口 76、死键 3）。
  - `_checks-ai.ts` 新增「布阵采纳角色先验（主帅换支援位）」（`zhanghe_xing/wuxian_zu/daqiao_mou` → 主帅 `daqiao_mou`）与「角色先验只做近似并列的取舍」（同组只用 `positionScore` 时主帅仍为 `zhanghe_xing`），两条一起证明先验进了回调且不是空挂。
  - 修夹具：`唯一核心时先选` / `先选池不退让` 的池由 `dengai/fazheng_jie/xunyu/wolong_jie` 改为 `dengai/zhangliao/wenpin/sunqian`——被动技补齐后前者变成 2 个并列核心（合理的让先，不是缺陷）。
- **验证**：`tsc -b --pretty false` 通过；`npm run check` **77/77，235.8s**；`check:selfplay:fast`（种子 1000–1019）20 局 `failures=0 rejected=0`，`hashAgg=3dbb62b482d57e41`、warmWins=11（上一批 `7a59f139033820d2` / 9，选将与布阵均变化，属预期漂移）；`check:regression` 6 个用例（3v3 暖/冷、pair 暖/冷、斗地主地主/农民）退出码 0，`mistakes` 十项全 0，见 `client/.batch/regression-rolefit.log`（该批次构建时表里还有一条 `wolong_jie` 重复键，之后已去掉——重复键让卧龙适性取 10 而非 14，对角色先验只差 0.25 分，不影响上述结论）。
- **影响面**：乱斗池 678 个技能 id 全部有差异化评分，被动技不再与「无技能」同权；布阵在近似并列时（实测随机三人阵约 10%）会偏向支援/控制位，纯位置分结论本身不变。
- **残留**：`ROLE_FIT_WEIGHT = 0.25` 是保守值，没有胜率证据（`check:swing` 的补丁是决策规则 JSON，覆盖不到代码先验）；`PRESSURE_COMMANDERS` / `SUPPORT_COMMANDERS` 仍只覆盖少数武将。
#### F-139 P2 结构债：族荀彧【蹈节】触发后无人结算、ai-skill 规则层是死代码、爬塔没有规则检查（P2，已修复）

- **修复前现象**：
  1. 族荀彧用出第一张非伤害普通锦囊后，`maybeDaojie`（`game-actions/card-play.ts:634`）会开一个 `xunyu_zu_daojie` 的待响应，但 `game-actions/options.ts` 的选项表只登记了 `xunyou_zu` / `xuncai_zu` / `xunchen_zu` 三个 id——这个 pending 没有任何 handler 消费，界面/AI 怎么点都不结算。
  2. `ai-skill.ts` 的 `decideSkill` / `SKILL_RULES` / `SKILL_RULE_BY_ID` / `rankSkillTargets` / `skillTarget` 在 `src/` 零调用，唯一调用方是 `_checks-ai-b.ts`：测试在测一套生产不用的层。
  3. `SP貂蝉`【死志】全仓只有定义 + `SKILL_SCORE` 的 10 分，没有触发器也没有选项处理，却没有任何登记；盘点脚本 `implRefs` 又把 AI 侧引用算成"实现"，掩盖了这类缺口。
  4. `src/modes/Roguelike/` 没有规则检查，`checks/modes/Roguelike/` 下只有自对弈入口，`checks-manifest.json` 里也没有条目。
- **只读探针输出**：
  - `grep 'daojie' src/**/*.ts` → 触发 1 处、结算 1 处、选项表 3 个 id，缺 `xunyu_zu_daojie`；
  - `grep 'decideSkill|SKILL_RULES|rankSkillTargets|skillTarget'` → 除定义外仅 `_checks-ai-b.ts` 命中；
  - 盘点新口径：`aiOnly = rulesRefs==0 && implRefs>0` → `xunyu_zu_daojie`、`diaochan_sp_sizhi` 两条，均无规则层引用。
- **根因**：
  1. 【蹈节】是"同名同文本、按后缀批量触发"的宗族技，触发端按 `_daojie` 后缀泛匹配，结算端却是白名单 id——两边口径不一致，新增同名形态时只补触发不补结算就会留下空 pending。
  2. 规则层是早期"技能四维决策"的试验产物，生产路径后来走了 `decideUnregisteredSkill` + 各技能报价分支，规则层没删干净。
  3. 盘点脚本把 AI 文件与规则文件混在同一个 `impl` 桶里。
  4. 模式检查只覆盖了引擎与两个对战模式，爬塔是后加的模式，检查没跟上。
- **改动位置**：
  - `client/src/engine/game-actions/options.ts`：选项表补 `'xunyu_zu_daojie': xunyouZuDaojieOption`（与另外三个族荀× 共用实现）。
  - `client/src/engine/ai-skill-option.ts`：蹈节分支的 id 列表补上 `xunyu_zu_daojie`。
  - `client/src/engine/ai-skill.ts`：删除 `decideSkill` / `SKILL_RULES` / `SKILL_RULE_BY_ID` / `rankSkillTargets` / `skillTarget` / `SkillTargets` 与 `ai-policy` 的 import；`SkillDecision` 去掉恒空的 `targets`；文件头改为只描述"给定选项表选哪一项"。
  - `client/scripts/audit/skills-inventory.mjs`：新增 `rulesRefs` 桶（排除 `local-ai.ts` / `ai-*.ts`）与 `aiOnly` 口径；findings 新增 §1.5（未登记）与 §1.6（已登记）；输出路径提示改为 `outDir` 实际值。
  - `client/scripts/audit/unimplemented-skills.json`（新增）：登记 `diaochan_sp_sizhi`（死志），写清缺的三段流程。
  - `client/checks/modes/Roguelike/_checks-roguelike.ts`（新增，33 条）与 `client/checks/engine/_checks-upstream-tables.ts`（新增，5 条），两者登记进 `client/checks-manifest.json`（77 → 79 项）。
  - `client/checks/engine/_checks-brawl13.ts`：新增 ⑩ 段（蹈节端到端 7 条）+ 一条静态门禁「每个 `*_daojie` 都在 `options.ts` 有结算入口」。
  - `client/checks/engine/_checks-ai-b.ts`：删掉只测死层的 10 条，保留 4 条未登记技能语义断言。
- **断言**：
  - 「每个 `*_daojie` 都有结算入口」：修复前 `xunyu_zu_daojie` 缺键 → FAIL；修复后 4 个形态全过。
  - 「蹈节：族荀彧的第一次普通锦囊结算后询问」「选项含失去体力/失去锁定技」「待响应带着刚结算的牌 id」「选失去体力后体力 −1」「没有同族时牌回到自己手里」「结算后离开队列」「每回合只触发一次」：7 条都走真实 `handleUseCard` → `negateWindowTimeout` → `handleRespond`。
  - 爬塔 33 条：地图 16 条、牌堆 10 条、难度战法 10 条、旧档迁移 4 条（详见报告 §18）。
  - 上游参考表 5 条：四表齐全 / 非空 / 取值 0–20 / 射程 1–5 / 核心牌在价值表里。
- **验证**：`tsc -b --pretty false` 通过；`npm run check` **79/79，233.8s**；`check:selfplay:fast` 20 局 `failures=0 rejected=0`、`hashAgg=3dbb62b482d57e41`（与 F-138 一致）；`check:regression` 6 用例（3v3 暖/冷 1000/1001、pair 暖/冷 7000/7001、斗地主地主/农民 8000）mistakes 十项全 0，胜者与步数（307/229/162/172/45/135）与 F-138 那批逐项一致，无漂移（`client/.batch/regression-p2.log`）。
- **影响面**：族荀彧的【蹈节】从"触发后卡住"变为可结算（失去体力或失去锁定技 + 同族交牌）；`ai-skill.ts` 由 197 行减到约 100 行；盘点清单第一次能区分"AI 认识"与"规则实现"。
- **残留**：死志仍待作者确认后实现（登记在 `unimplemented-skills.json`）；`game-actions/index.ts` 30037 行的拆分未做，方案见报告 §18 末尾。

#### F-140 P3 第一批：damage.ts 的悬空濒死注释、TAG_SOURCE 没有源表哈希、孤立脚本（P3，已修复）

- **修复前现象**：
  1. `damage.ts` 在 `confirmLingshuDamageGain` 之后挂着一整段 `濒死处理：简化实现 / TODO: 完整实现需要异步响应链`，下面没有任何声明；真正濒死链早已搬到 `dying.ts`。读代码的人会以为濒死仍是"自动检查桃"的简化版。
  2. `general-tags.ts` 的 `TAG_SOURCE` 只有 `rows/slots`：改了 `docs/武将标签/generals-tags.xlsx` 忘了重跑 `npm run tags:gen`，生成物静默过期，没有任何信号。
  3. `checks/_probe-claims.ts`、`checks/engine/_value-calibrate.ts` 既不在 `checks-manifest.json`，也没有 npm 脚本或调用方（另外 4 个 `_probe-pairdet*-tmp.ts` 在并行重构里已删）。
- **只读探针输出**：
  - `grep -n "完整实现需要异步响应链" src/engine/game-actions/damage.ts` → 2353 行命中，其下紧接的是涅槃/解围等无关函数；
  - `grep TAG_SOURCE src/engine/general-tags.ts` → 只有 `rows: 323` / `slots: 13`；
  - `Get-ChildItem checks -Recurse -Filter '_probe*'` → 只剩 `_probe-claims.ts`；`package.json` 里无 `calibrate*` 脚本。
- **根因**：
  1. 濒死逻辑外迁时只搬了函数，注释留在原位，且旧实现描述没跟着删。
  2. 生成物只记形状（行数、座位数），不记来源，缺少"表↔生成物"的绑定。
  3. 一次性探针用完没清理；`_value-calibrate.ts` 是长期工具却没有入口。
- **改动位置**：
  - `client/src/engine/game-actions/damage.ts`：删掉那段悬空注释块（纯注释，无代码改动）。
  - `client/scripts/gen-general-tags.mjs`：引入 `node:crypto`，读表时算 `sha256(readFileSync(xlsxPath))`，写进生成物 `TAG_SOURCE.xlsxSha256`（用哈希而非时间戳，避免无意义 diff）。
  - `client/src/engine/general-tags.ts`：`TAG_SOURCE` 补 `xlsxSha256: '0f835ef6…4299'`。
  - `client/checks/engine/_position-check.ts`：新增断言「标签表哈希 = 源 xlsx 当前哈希」（现算文件 sha256 与生成物比对）。
  - `client/checks/_probe-claims.ts`：删除（一次性探针，历史版本可从 git 取回）。
  - `client/package.json`：新增 `calibrate:value` = `node scripts/run-engine-checks.mjs checks/engine/_value-calibrate.ts --games 12`，`_value-calibrate.ts` 保留为有价值的离线校准工具。
- **断言**：「标签表哈希 = 源 xlsx 当前哈希」——把 `xlsxSha256` 改成 `ffff…` 立即 FAIL（`FAIL 标签表哈希 = 源 xlsx 当前哈希`），复原后通过。注释与脚本清理无运行时断言，复现条件记入报告 §19（`grep "完整实现需要异步响应链"` 应 0 行）。
- **验证**：`tsc -b --pretty false` 通过；`npm run check` **80/80，187.1s**（并行重构新增一片，79 → 80）；`_position-check.ts` 单跑全绿。`check:selfplay` / `check:regression` 本轮未重跑（不碰对局逻辑）。
- **附带核对**：P2 第 7 项（`game-actions/index.ts` 30037 行）已由并行重构落地，现为 2343 行、同目录 70 多个主题文件，拆分后的树上 `tsc` 与 80 片检查均通过。
- **残留**：63 名武将没有专属原画（需美术资源，代码侧只能加"每名武将有图"的断言，暂不做）；第二梯队大文件 `respond.ts` 9510 / `local-ai.ts` 5414 / `ai-respond-branches.ts` 5248 未动。

#### F-141 谋陆逊【待劳】在【诱进】封住整手牌后仍报「你还有可以使用的手牌」（P1，已修复）

- **文本依据**：待劳——出牌阶段，若你没有可以使用的手牌，你可以展示所有手牌并摸两张牌，然后结束此回合；诱进——双方本回合不能使用或打出点数小于各自拼点牌的手牌。
- **修复前现象**（种子 2340684856，对局 `mmxadvogf-12pkzzs`，斗地主）：a52/a53 已被诱进拦下（`【诱进】：本回合不能使用或打出点数小于拼点牌的手牌`），a54 待劳却返回 `"error":"【待劳】：你还有可以使用的手牌"`。拼点赢成 Q 后手里只剩 ♥10【杀】、♦9【无中生有】，按诱进一张都用不出去。
- **根因**：`legal-actions.ts` 的 `useBlockReason` 没有诱进下限这一条——`yujinBlocks` 原本只在结算层的 `card-use.ts` 与 `dodge-response.ts` 调用，候选层（`usableCardIds` / `cardUseInfo`）看不见，于是待劳的「没有可以使用的手牌」判据与真实可出牌脱节。
- **改动位置**：`client/src/engine/legal-actions.ts`：`import { yujinBlocks }`，`useBlockReason` 在复难之后、潜袭之前加 `yujinBlocked` 分支（`brawl17-skills.ts` 的 `yujinBlocks` 原样复用，不另立判据）。
- **断言**：`_checks-brawl17.ts` 新块（seed 1706，`yujinMinTurn=6`、`yujinMinValue=11`，手牌 ♥10【杀】+ ♦9【无中生有】）：待劳可发动且发动后摸两张。修复前该断言在「可发动」一步即失败。
- **验证**：`_checks-brawl17.ts` 全片通过；`npm run check` 80/80（`.batch/check-full-15.log`，223.5 秒）。

#### F-142 【结营】④让敌方已横置角色跟着摸牌（P1，已修复）

- **文本依据**：结营——①游戏开始时，你横置自己；②当你即将重置武将牌时，取消之；③已横置的角色手牌上限+2；④结束阶段，你横置一名其他角色并令任意名已横置的角色各摸一张牌。
- **修复前现象**：a43 日志 `【神刘备】【结营】横置【谋陆逊】，2名已横置的角色各摸一张牌`——敌方谋陆逊被横置后当场摸牌。④ 的「任意名」由技能拥有者指定，敌方横置只是开战目标，不该跟着收益。
- **改动位置**：`client/src/engine/game-actions/turn-end-phase.ts`：`jyChained` 过滤加 `g.faction === general.faction`，并注释说明敌方横置仅用于开战；日志仍统计实际摸牌人数。
- **断言**：`_checks-skills-2b.ts` 的结营④ 用例改为敌方曹操被横置但不摸牌、己方孙权（index 4）已横置摸 1 张；用 `runEndPhaseSkills(s, lb)` 而非 `finishTurn(s)`（后者会接着开孙权回合的摸牌阶段，曾造成 1/3/0 的假失败）。修复前该断言拿到敌方也 +1。
- **验证**：`_checks-skills-2b.ts` 全片通过；`npm run check` 80/80（同上）。

#### F-143 界华雄【耀武】在【决斗】伤害时不触发（P1，已修复）

- **文本依据**：耀武——锁定技，当你受到牌造成的伤害时，若此牌为红色，则伤害来源摸一张牌，否则你摸一张牌。
- **修复前现象**：a75 `【界华雄】决斗中放弃，受到 1 点伤害` 之后没有任何耀武日志。势斩造的虚拟【决斗】在 `skill-resolve.ts` 里是 `extra: { duelCardId: undefined }`，`duel-response.ts` 把 `ctx.duelCardId` 传进 `dealDamage` 后仍是 undefined，而耀武分支只看 `damageCardId`，整段跳过。
- **改动位置**：`client/src/engine/game-actions/damage.ts`：耀武条件改为 `(damageCardId || opts?.fromDuel)`；`srcCard` 只在 `damageCardId` 存在时查，虚拟无色【决斗】走「否则自己摸一张」。
- **断言**：`_checks-skills-1b.ts` 新增 `dealDamage(s, s.generals[3], hx, 1, undefined, { fromDuel: true })` → 界华雄摸 1 张。修复前摸牌数不变。
- **验证**：`_checks-skills-1b.ts` 全片通过；`npm run check` 80/80（同上）。

#### F-144 弃牌阶段「还需弃几张牌」用体力值算，漏掉【结营】等手牌上限加值（P2，已修复）

- **文本依据**：手牌上限 = 体力值 + 各类技能加值（结营 +2、巨贾、绝境、劫营等），弃牌阶段按手牌上限结算。
- **修复前现象**：`GamePage.tsx` 的 `discardNeed = hand - displayGeneral.hp`，神刘备带结营时上限其实是体力+2，提示会比真实要求多弃两张。
- **改动位置**：`client/src/pages/GamePage.tsx`：`discardNeed` 改用 `getHandLimit(displayGeneral as unknown as GeneralInstance)`（客户端是 `GeneralClientView`，需类型断言，`GeneralInstance` 已补进 shared 类型导入）。
- **断言**：`checks/repo/_client-view-check.ts` 源码级断言——弃牌提示走 `getHandLimit` 且不再出现 `- displayGeneral.hp`。
- **验证**：新片 `_client-view-check.ts` 通过并登记进 `checks-manifest.json`（79 → 80）；`npm run check` 80/80（同上）。

#### F-145 转换技的阴/阳形态在界面上完全看不见（P2，已修复）

- **修复前现象**：转换技状态字段散落且命名不一（`tianduYang`、`longnuYang`、`dongaYang` 族、审时用「阴」标记 `shenshiYin`），界面从未展示，玩家只能靠记忆判断当前是阳还是阴。
- **改动位置**：
  - 新建 `client/src/engine/conversion-skill.ts`：`ConversionStateHolder` 接口 + `CONVERSION_READERS` 映射（郭嘉谋天妒、神刘备龙怒、陈泰动虚、陆凯玄著、许攸成略、神孙权持纲、王允族解悬、王观庙算、张辽星威锋、神陆逊从容、严颜据战、蒯良神视等），`conversionYangOf` 用 `skillBaseId` 归一，缺省为阳、审时按「阴」标记取反，`conversionTag` 返回「（阳）/（阴）/空串」。
  - `GamePage.tsx`：技能按钮文案插入 `conversionTag(activeGeneral, skill.id)`（失效/已用等后缀保持原顺序）。
  - `components/Tooltip.tsx`：`generalTooltipById` 增第三参 `general?: ConversionStateHolder`，技能名后拼 `conversionTag(general, s.id)`，两处调用点传 `g`。
- **断言**：`_checks-engine-rules.ts` 新增转换技块（缺省阳 / 翻面后阴 / 非转换技返回 undefined / 审时阴标记取反 / 所有含「转换技」描述的技能都有映射，阈值按实测 `convSkills.length`）；`_client-view-check.ts` 断言按钮含 `conversionTag(activeGeneral, skill.id)`、悬停调用传 `g` 且 Tooltip 含 `conversionTag(general, s.id)`。
- **验证**：`_checks-engine-rules.ts`、`_client-view-check.ts` 通过；`npx tsc --noEmit` 对本次所改文件干净；`npm run check` 80/80（同上）。

#### F-146 单文件版整局没有背景音乐：先指向不存在的 bgm.flac，等不到 error 回退（P2，已修复）

- **修复前现象**：BGM 先 `new Audio(new URL('bgm.flac', document.baseURI).href)`，靠 `error` 事件再换 `audioUrl('system/BGM/front-bgm.ogg')`。仓库里没有 `bgm.flac`，`file://` 打开的单文件版等不到这次替换，整局静音。
- **改动位置**：`client/src/pages/GamePage.tsx`：直接 `new Audio(audioUrl('system/BGM/front-bgm.ogg'))`，删掉 flac 首跳与 error 回退；自动播放被浏览器拦截时仍保留点击续播。
- **断言**：`checks/repo/_media-check.ts` 新增源码断言——直接 `audioUrl('system/BGM/front-bgm.ogg')`，且源码不含 `new URL('bgm.flac'`。
- **验证**：`_media-check.ts` 通过；`npm run check` 80/80（同上）。

#### 本批（F-141～F-146）共同说明

- **数据来源**：用 `.batch/find-match.mjs` 从 Chrome LevelDB 解出全部 matchLogs，目标对局写为 `.batch/match-mmxadvogf.json`（种子 2340684856，斗地主，座次 0 神刘备(warm/地主) / 1 界华雄(cool) / 2 谋陆逊(cool)，179 个 action）；`.batch/show-actions.mjs` 按区间复核。
- **回归对照**：`npm run check:regression -- --check` 报三处（`3v3-cool` 胜方 warm → cool、`pair-warm` warm → cool、`pair-cool` 选将 `wanghun_zu` → `guanqiujian`）。A/B 已核归属：临时把耀武的 `(damageCardId || opts?.fromDuel)` 还原成 `damageCardId`、把结营的阵营过滤摘掉，用临时探针复跑 3v3 1001 / pair 7000 / pair 7001 两遍，结果逐项相同（`winner=cool steps=229` / `cool 162` / `cool 172`），说明这三处漂移不是本批两条摸牌/伤害改动引入的；`pair-cool` 的选将差异发生在任何回合开始之前，本批未触碰选将/池代码，属并行改动的既有漂移。基线 `client/scripts/baselines/selfplay.json` 未改动。
- **并发干扰记录**：本轮期间并行会话把 `game-actions/index.ts` 拆成主题文件（30037 → 2343 行）并新增 F-135～F-140 条目；本批改动是在拆分后的树上按现状重读代码后落地，未覆盖他人写入。`npx tsc --noEmit` 目前报 3 条错误，全部在 `checks/modes/Roguelike/_diag1v1.ts`、`_selfplay-roguelike.ts`（并行重建中），不在本批文件内。
- **待办**：单文件版需重新 `npm run build:standalone`（用户实际以 `file://` 打开 `SGSOffline.html` 游玩，旧包不含本批六项修复）。

#### F-147 按作者要求：对局界面不再播放背景音乐（P3，已修复）

- **需求**：作者明确「无需播放背景音乐」，替代 F-146 的「把 BGM 放出来」。
- **修复前现象**：F-146 修好后对局会持续播放 `system/BGM/front-bgm.ogg`，与作者期望不符。
- **改动位置**：
  - `client/src/pages/GamePage.tsx`：整段删除创建背景音乐 `Audio` 的 effect 与 `bgmRef`，音效开关按钮的提示改为「开关全部音效」（不再联动 BGM 音量）；顺带删掉因此不再使用的 `audioUrl` 导入。
  - `client/checks/repo/_media-check.ts`：原「背景音乐直接播放 front-bgm.ogg」断言改为「界面不播放背景音乐（GamePage 无 BGM 入口）」——源码不得含 `system/BGM`、`bgmRef`、`new URL('bgm.flac'`。
- **验证**：`_media-check.ts` 全片通过；单文件版重新打包（34.83 MB，`SGSOffline.html`），包内 `bgmRef` 不存在、`front-bgm.ogg` 仅剩素材清单一处，确认没有播放代码。音效与语音不受影响。

#### F-148 爬塔「己方轮次」按出牌次数计数，1 人队伍第 2 个引擎回合就狂暴满层（P1，已修复）

- **文本依据**：`docs/design/roguelike-mode.md` §7.1 / §13「轮次口径」：轮次 = 玩家方全体各行动一次；`countOwnRound` 在**我方角色回合开始时**记录行动者，存活角色各行动一次才推进一轮；阵亡、休整与特殊插入行动不计入分母。
- **修复前现象**：同将 1v1（孙权 vs 孙权，种子 4000，`enemyExtraHand=0`）结果 `rounds=2 / ownRounds=13`，狂暴在第 2 个引擎回合就叠到 4–5 层，敌方伤害 +4/+5，玩家方 40 局 0 胜；批量自对弈里 10 个种子有 7 局止步第 1 幕第 1 层，首战胜率 23%。关闭狂暴后同一配置 40 局 26 胜（65%）。
- **只读探针输出**：`_diag1v1.ts`（临时探针，已删除）打印 `outcome=lose rounds=2 ownRounds=13`，场上 warm 孙权 0/4、cool 孙权 4/4、手牌 3。说明不是对局强度问题，而是轮次计数把同一回合的每张牌都算了一轮。
- **根因**：`countOwnRound` 在每一步结算都执行，`actedThisRound` 记录当前下标后，只要「存活角色」集合全部出现过就清空并 `beginOwnRound`。1 人队伍时，同一角色的第 1 张牌就让集合填满，清空后下一张牌又填满，于是每出一张牌推进一轮；3 人队伍也会把「每人出过 1 张牌」当成一轮，与设计稿的「回合开始」口径不一致。
- **改动位置**：`client/src/modes/Roguelike/roguelike-battle.ts`：`RogueContext.actedThisRound` 改为 `warmTurnsThisRound` + `lastWarmTurnSerial`；`countOwnRound` 以 `state.turnSerial` 判定回合开始，同一回合内多次结算只记一次，集齐存活角色后 `beginOwnRound`。
- **断言**：`_selfplay-roguelike.ts` 新增「同一回合内多次结算不重复计轮」「换回合才计一轮」；另补「每幕 3 个首领候选 / 9 个互不重复 / 种子会抽到不同首领」「斩首只认主将、打死副将不通关」「生擒四分支（手牌空 / 横置 / 乐不思蜀 / 目标阵亡判负）」「第三幕普通战斗更强且只用第三幕池」。
- **验证**：`npm run check:selfplay-roguelike` 全部通过（新增断言全绿）；`npm run selfplay:roguelike -- --from=1000 --count=10` 跑完 10/10、异常 0（首战胜率 23%→同配置对照 65%，见 §10 风险 4，数值问题另记）。

#### F-149 respond.ts 9510 行里的 123 个确认类结算函数抽出（P3 结构债，已修复）

- **修复前现象**：`game-actions/respond.ts` 9510 行，里面 123 个 `function confirmCase*`（共 2402 行）与 `handleSkillActivateConfirm` 的巨型 `switch` 交错分布，读一个分支要先在上万行里翻；改一处确认逻辑时 diff 上下文动辄几百行。
- **只读探针输出**：`Select-String -Pattern '^function confirmCase'` → 123 处，首 644 行、末 4120 行起；`switch (ctx.skillId)` 在 3603 行——两者交错，不是连续块；`respond.ts` 里 222 个顶层声明里被这 123 个函数体引用的有 28 个。
- **根因**：早期把各技能的确认结算直接堆在 dispatch 同一文件里，按技能增长逐段追加，没有按"dispatch / 分支实现"分层。
- **改动位置**：
  - `client/src/engine/game-actions/respond-confirm-cases.ts`（新增，2733 行）：文件头 + 原 import 段 + 28 个共享助手 import + 123 个 `export function confirmCase*`。
  - `client/src/engine/game-actions/respond.ts`：删掉这 123 个函数块（2402 行，9510 → 7012），`switch` 与其余响应链原地不动；补一条从新文件导入 123 个 handler 的 import；`ConfirmCaseArgs` 与 27 个助手加 `export`。
  - 两文件互相 import（纯函数级循环，顶层无副作用与立即调用），`tsc` 与全量检查均通过。
- **断言**：结构搬移，不新增行为断言；等价性用 A/B 自对弈锁——同树上「有拆分」与「临时还原」各 20 局 `--fast`，两次 summary 完全相同（`warmWins=11 coolWins=9 failures=0 maxSteps=461 rejected=0 hashAgg=33e6fa0eef0aa4fb`）。
- **验证**：`tsc -b --pretty false` 退出码 0（全仓）；`npm run check` **80/80，230.0s**（收尾时并行会话又合入 6 条修复，复跑仍是 80/80）；20 局自对弈 0 失败 0 rejected；`check:regression` 6 用例 mistakes 十项全 0，胜者与步数（307 / 229 / 162 / 172 / 45 / 135）与 F-139 那批一致，无漂移（`.batch/regression-split.log`）。注意 `hashAgg` 与 F-139 的 `3dbb62b482d57e41` 不同，来自并行会话对 `damage.ts` 的改动（耀武补 `opts.fromDuel`、铁索改待响应、流矢段删除），A/B 同树对比已排除本次拆分。
- **影响面**：`respond.ts` 只留 dispatch 与响应链主体；新增文件专注"确认类分支的结算"。模块 API 多出 28 个导出（`ConfirmCaseArgs` 与 27 个助手），仅为跨文件共享。
- **残留**：`respond.ts` 仍有 7012 行，下一刀建议把尾部 `maybe*` 触发钩子（约 634 行）切 `respond-triggers.ts`；`local-ai.ts` 5414、`ai-respond-branches.ts` 5248 未动。

#### F-150 63 名武将没有专属原画却静默复用本体图，检查只验"文件存在"（P3，已修复）

- **修复前现象**：`GENERAL_IMAGE` 有 378 条映射、`public/generals` 只有 347 个 webp；64 名武将（含变体与 SP）指向别人的图，如 `fazheng_jie → fazheng.webp`、`shenzhaoyun → zhaoyun_shen.webp`、`xiahoudun_mou → xiahoudun_jing.webp`。`checks/repo/_images-check.ts` 只断言"映射指向的文件存在"，所以这种复用永远绿；新加武将忘配图也会悄悄继承本体图，没人发现。
- **只读探针输出**：`node .batch/gen-art-fallbacks.mjs` → `total 376 fallback 64`（收尾时并行会话又加了两条双写名条目，现为 378 / 64）；目录 `readdirSync('public/generals')` 347 个文件。
- **根因**：映射表把"有专属图"和"复用图"表达成同一件事（都是一个 `/generals/*.webp` 路径），检查只能验证路径可达，无法区分意图。
- **改动位置**：
  - `client/src/data/generalArtFallbacks.ts`（新增）：`GENERAL_ART_FALLBACK` 把 64 条复用关系显式登记（id → 借用目标 id），文件头写清"补画后改 `generalImages.ts` 指向自己、再删这行"。
  - `client/checks/repo/_images-check.ts`：新增三条断言——①每个 `GENERAL_IMAGE` 的文件名（下划线/连字符归一化后）要么等于自己的 id，要么在共用表里；②共用表没有失效条目（映射已指向自己或已删除）；③共用表的目标文件都在目录里。
- **断言**：探针往 `generalImages.ts` 插一条 `fake_probe: '/generals/caocao.webp'` → `FAIL 非专属原画都登记在共用表`（输出 `[ 'fake_probe -> /generals/caocao.webp' ]`），删除后恢复通过。
- **验证**：`_images-check.ts` 单跑 5 条断言全绿（原画映射 378 条 / 目录 347 个）；`tsc -b --pretty false` 退出码 0；`npm run check` **80/80，215.3s**。
- **影响面**：新增武将或变体若没配自己的图，检查从"静默通过"变成"必须显式登记"；补画只需删一行登记 + 改一条映射。仍缺的 64 张原画本身要美术资源，不在代码侧解决。
- **残留**：`jiangwan_jing` / `zhangyi_jing` 用的是 `jiangwan-jing.webp` / `zhangyi-jing.webp`（连字符命名），断言按归一化兼容，但命名风格与其余条目不一致，后续统一时可一并改。

#### F-151 商店战法货位永远取表头第一条，每店都卖同一批（P2，已修复）

- **规则依据**：§5.3「战法三选一与商店共用同一套加权抽取」；每条战法带 `category`，按流派倾向与构筑短板加权，而不是按表顺序。
- **修复前现象**：`shopStock` 用 `TACTICS.find(t => !run.tactics.includes(...))` 取普通与稀有战法，货位永远是表头第一条未拥有的战法；整局每次进商店看到的都是同一张，稀有货位同理。
- **只读探针输出**：同一种子连续调用 `shopStock` 两次，返回的 `tactic` / `rareTactic` key 完全相同；把首条战法加入 `run.tactics` 后，货位按表顺序顺延到下一条，与节点、金币、体力都无关。
- **改动位置**：`client/src/modes/Roguelike/roguelike-run.ts`：新增 `tacticDraftWeight` / `tacticDraftContext` / `pickWeightedTactic`；`ensureTacticChoices` 与 `shopStock` 改走加权抽取；`Tactic` 增加 `category`，74 条全部标注。
- **断言**：`_selfplay-roguelike.ts` 新增「74 条全部分类」「六类都有样本」「流派 ×3」「残血抬防御 / 金币少先补经济」「三选一不重复且不含已拥有」「加权抽取可复现」。
- **验证**：`npm run check:selfplay-roguelike`（1 局 / 4 节点与 2 局 / 6 节点）全部通过；`npm run check` **80/80，246.3s**；8 局批量 `--from=9600 --count=8` 跑完 8/8、异常 0，首战胜率 20%（与 F-148 同配置基线 23.1% 同量级，非本次引入）。

---

#### F-152 SP貂蝉【死志】只有登记没有实现（P2，已修复）

- **规则依据**：`generals.ts` 的 `diaochan_sp_sizhi` 文本——「准备阶段或当你受到伤害后，你可摸两张牌并拼点：除非赢的拼点牌为红色，否则须重复此流程；然后此回合结束阶段，你失去没赢次数点体力。」
- **修复前现象**：`scripts/audit/unimplemented-skills.json` 里挂着唯一一条 `diaochan_sp_sizhi`；`inventory.json` 的 `aiOnly=1`（只有 `local-ai.ts` 的 `SKILL_SCORE` 给了 10 分），准备阶段、受伤后、结束阶段三处入口都没有触发器，`SKILL_SCORE` 的分数永远不会被用到。
- **只读探针输出**：`node scripts/audit/skills-inventory.mjs` → `zeroImpl=0 / aiOnly=1 / unimplementedRegistry=1`；对局里把 SP貂蝉放进乱斗池后，准备阶段日志不出现「可发动【死志】」，受伤后也不询问。
- **根因**：技能只有定义与 AI 出价，缺三段流程；同时拼点流程所在的模块（`pindian` → `responses/shared` → `responses/control`）反向依赖 `index` 的响应表，任何把拼点实现挂进 `damage` 静态依赖的做法都会让 `registerResponseTables` 读到未初始化的表。
- **改动位置**：
  - `client/src/engine/game-actions/brawl12-skills.ts`：新增 `maybeDiaochanSpSizhi`（准备阶段 / 受伤后询问 `SKILL_ACTIVATE_CONFIRM`，无对手或无牌可摸时不问）、`sizhiDrawAndAsk`（摸两张 → 选拼点对手）、`maybeDiaochanSpSizhiEnd`（本回合结束阶段按没赢次数 `loseHp`，跨回合残留清零不叠加）；这一半不碰 `pindian`，可被 `damage` / 回合阶段直接引。
  - `client/src/engine/game-actions/diaochan-sp-sizhi.ts`（新增）：只放需要 `pindianStart` 的两段——确认后排对手、选定对手发起拼点；由 `index.ts` 在响应表模块之后 `import './diaochan-sp-sizhi'`。
  - `client/src/engine/game-actions/pindian.ts`：`switch (pin.skillId)` 新增 `diaochan_sp_sizhi` 分支——赢且拼点牌为红（♥/♦）才结束；否则记一次没赢、摸两张、再推一次选对手询问。
  - `client/src/engine/game-actions/damage.ts`：新增 `initDiaochanSpSizhi` 注入口（受伤后询问），`index.ts` 用 `maybeDiaochanSpSizhi(..., 'damage')` 注入，避免 `damage → 死志 → pindian → responses → index` 的静态环。
  - `client/src/engine/turn-start-phase.ts` / `turn-end-phase.ts`：准备阶段与结束阶段各接一行调用。
  - `shared/src/types/general.ts`：新增 `sizhiFailCount` / `sizhiTurn`。
  - `client/scripts/audit/unimplemented-skills.json`：清空为 `[]`。
- **断言**：`checks/engine/_checks-skills-10.ts` 新增 20 条——准备阶段询问 / 入队、确认后摸 2 张、进入选对手、建立拼点时 `skillId` 与对手正确、没赢记 1 次且记录触发回合、重复流程再摸 2 张并重新询问、赢但黑牌仍重复、赢且红牌结束、结束阶段扣 2 点并清零、非触发回合不扣、受伤入口同样询问。
- **验证**：`_checks-skills-10.ts` 20 条全绿；`tsc -b --pretty false` 退出码 0；`npm run check` **80/80，284.2s**；`_selfplay 20 --fast` → `failures=0 rejected=0`，`hashAgg` 由 `33e6fa0eef0aa4fb` 变为 `dc24223e1317ead6`（SP貂蝉在乱斗池，死志开始真实触发，属预期行为变化）。
- **影响面**：盘点里 `aiOnly` 归零、`unimplementedRegistry` 归零；重复拼点的对手每次重新选择（文本只说「重复此流程」，未限定同一对手），如需固定对手需作者确认。
- **残留**：`sizhiFailCount` 在别人回合触发时记到该回合的结束阶段，若该回合因故跳过结束阶段（如秘会分摊掉结束阶段），次数会被下一次结束阶段清空而不扣体力，属现口径下的边界。

#### F-153 70 组变体技能与基技能文本不同，无任何断言覆盖（P1，已修复）

- **规则依据**：项目规则「变体形态只写在中缀；基武将有同名技能 ⇒ 复用基 id 共享实现；文本与基实现不同、机制也不同 ⇒ 用独立基 id 并登记」。
- **修复前现象**：`inventory.json` 报 `variantGroups=71 / variantDescriptionConflicts=70`；`_variant-check.ts` 的 7 条断言里，B 段只覆盖「同一 id 被多武将定义时文本一致」，没有任何一条覆盖「变体与基技能文本不同」这件事——界版改文本、基版改文本都不会有人发现，机制与描述可以静默脱节。
- **只读探针输出**：`node scripts/audit/skills-inventory.mjs` → `variantGroups=71 (descConflicts=70)`；`node scripts/run-engine-checks.mjs checks/engine/_variant-text-gen.ts` → `变体文本差异 70 条`（`rewrite=46 / wording=24 / number=0`）。
- **根因**：变体文本差异只被盘点脚本统计成数字，没有落成「逐条确认」的登记物；差异量级（数值 / 措辞 / 机制重做）也无人区分。
- **改动位置**：
  - `client/checks/engine/_variant-text-util.ts`（新增）：`hashDesc` / `similarity` / `classifyVerdict`（number / wording / rewrite），生成与检查共用一份算法。
  - `client/checks/engine/_variant-text-gen.ts`（新增）：扫描 `GENERALS` + `GRANTED_SKILL_DEFS`，把「变体 id / 基 id / 量级 / 两段文本短哈希」写成快照。
  - `client/checks/engine/_variant-text-data.ts`（生成物，70 条）。
  - `client/checks/engine/_variant-check.ts`：新增 3 条断言——①所有文本差异都已登记（无静默漂移）；②快照哈希与当前定义一致（防止改了文本没重跑生成）；③量级分类与登记一致。
- **断言**：把 `_variant-text-data.ts` 里任一条 `textHash` 改成 `000000000000` → `FAIL 变体文本对账快照与当前定义一致`；删掉一条 → `FAIL 变体与基技能的文本差异都已登记`。
- **验证**：`_variant-check.ts` 10 条全绿（技能定义 722 / 武将 377 / 觉醒 42 / 变体文本差异 70）；`tsc` 0；`npm run check` **80/80，285.2s**。
- **影响面**：变体技能文本从此是「登记过的事实」；新增界/竞/谋版改描述必须先跑生成脚本再提交，否则检查直接红。
- **残留**：分类是纯文本相似度的机械判断（0.6 阈值），只用于区分差异量级，不代表机制是否真的改过；`baseOnly=10` 的独有技能判定仍由 `VARIANT_ONLY_SKILL_IDS` 负责，未纳入这份快照。

#### F-154 基础版程普【疠火】引擎能打、AI 从不报价（P1，已修复）

- **规则依据**：`generals.ts` 文本——疠火可把【杀】当火【杀】使用，此火【杀】可额外指定一个目标（上限 2）；未造成伤害则失去 1 点体力（界版可弃一张牌代替）。
- **修复前现象**：引擎两条都已实现（`card-play.ts` 火【杀】目标上限 2、`card-use.ts` 转化、`auto-execute.ts` 反噬），缺的只有 AI：`local-ai.ts` 的报价条件写死 `chengpu_jie_lihuo`，基础版程普整局不报这张牌。盘点 `noAi=1` 指的就是它。
- **只读探针输出**：`node scripts/audit/skills-inventory.mjs` → `noAi=1`；`local-ai.ts` 约 3299 行条件只含界版 id。
- **根因**：AI 与引擎合法性不一致——引擎认两个 id，AI 只认一个。不是引擎缺失。
- **改动位置**：`client/src/engine/local-ai.ts`（约 3296–3312 行）条件改为 `knowsSkill(active,'chengpu_jie_lihuo') || knowsSkill(active,'chengpu_lihuo')`；可选牌按界/基础分开（界版排除已是火属性的牌，基础版只收普通【杀】）；基础版 1 血时不自报价（打出去就自杀）。
- **断言**：`client/checks/engine/_checks-skills-3b.ts` 末尾新增「疠火」块 9 条——火【杀】目标上限 2 / 普通【杀】上限 1 / 基础版火【杀】再转化被拒 / 普通【杀】转化成功且 `lihuoFirePhase=true` / 末尾挂 `chengpu_lihuo_cost` / 界版转化与 `chengpu_jie_lihuo_cost` / `aiAct` 后 `takePlayTrace()` 里出现 `lihuo` 候选。
- **验证**：`_checks-skills-3b.ts` 单跑全绿；`tsc -b --pretty false` 退出码 0。
- **踩坑**：`card()` 夹具不会自动给 `nature`，火【杀】必须显式传 `{ nature: 'fire' }`，否则目标上限退化成 1。

#### F-155 两张原画用连字符命名，检查靠归一化蒙过去（P3，已修复）

- **规则依据**：原画文件名统一为 `<武将id>.webp`，断言按原名比对，不做形态归一。
- **修复前现象**：`jiangwan-jing.webp` / `zhangyi-jing.webp` 与其余 346 张的下划线风格不一致；`_images-check.ts` 用 `.replace(/-/g,'_')` 把两种写法等价掉，等于把不一致写在检查里。
- **改动位置**：两张图改名为 `jiangwan_jing.webp` / `zhangyi_jing.webp`；`client/src/data/generalImages.ts` 第 110、300 行路径同步；`client/checks/repo/_images-check.ts` 去掉连字符归一化，新增「原画文件名不使用连字符」断言，`fallbackTargetsMissing` 也删掉连字符兜底。
- **断言**：目录里放一张 `probe-name.webp`（或把映射写回连字符）→ `FAIL 原画文件名不使用连字符`。
- **验证**：改名后 `*-*.webp` 计数 0、`*_jing.webp` 计数 8。
- **残留**：本条改动本身没让检查变红；当前 `_images-check.ts` 的 3 项失败来自并行会话在 `public/generals` 落 png（20 个，14:09–14:27，含 `wangyi.png`、`wangyi_jie.png` 等）且 `wangyi.webp` 尚未生成，与本条无关。

#### F-156 五个 5000+ 行文件拆到 3000 行以内（P2，部分完成）

- **修复前现象**：`card-play.ts 5803 / local-ai.ts 5439 / ai-respond-branches.ts 5249 / skill-asks.ts 5001 / respond.ts 4595`，单文件过大导致检索与改动都容易连带踩到无关分支。
- **改动位置**（全部是机械搬运，函数体一字未改）：
  - `game-actions/card-play.ts` → `card-play-tricks.ts`（`handleTrickCard` / `handleEquipCard`）、`card-play-skills.ts`（`runZhendanSkill` 起至文件末尾）。
  - `game-actions/skill-asks.ts` → `skill-asks-b.ts`（`executeQingxi` 起至末尾）。
  - `ai-respond-branches.ts` → `ai-respond-targets.ts`（`respondChooseTarget` / `respondSkillPickCard`）。
  - `game-actions/respond.ts` → `respond-tail.ts`（`zhenshanRequiredBasic` 起至末尾）、`respond-skill-activate.ts`（`handleSkillActivateConfirm`）。
  - `local-ai.ts` → `local-ai-play.ts`（`aiPlayOne` 与 `takePlayTrace` 起至末尾）。
  - 新增 `local-ai-state.ts`：12 个模块级 `let`（`lastPlayTrace` / `draftTraces` / `rollout*` / `collectedPlayOptions` 等）收进 `aiState` 对象——ESM 的 import 绑定只读，跨文件「写」只能经由对象字段。
  - 新增 `game-actions/xiaofan-usable.ts`：`xiaofanCardUsable` 从桶文件搬出，桶只做 `export {} from` 转发；新文件若继续引用桶，`_import-guard-check.ts` 会直接红。
- **结果（行数）**：`card-play.ts 2880` / `skill-asks.ts 2983` / `respond.ts 2948` / `ai-respond-branches.ts 2836` / `local-ai.ts 1699`；新文件 `card-play-tricks 723`、`card-play-skills 2431`、`skill-asks-b 2147`、`ai-respond-targets 2467`、`respond-tail 1347`、`respond-skill-activate 528`、`local-ai-play 3867→2851`（`aiPlayOne` 3728→2715）、`local-ai-play-tail 1205`、`local-ai-state 42`。
- **aiPlayOne 三段化**（本轮追加，两刀）：全函数只有一处顶层 `return`（末尾 `return false`），且只改写 `objective`、`searchMeta` 两个局部——这两点让「整段外移」不改变任何决策。
  1. 尾段（原 2704–3727：候选排序 / 计划加权 / 执行 / 记账）→ `local-ai-play-tail.ts` 的 `playTail(deps)`，入参 `PlayTailDeps` 30 项；
  2. 候选中段（原 1969–2705：剩余【杀】与【决斗】的收尾、群体锦囊、爬塔专属锦囊）→ `local-ai-play-candidates.ts` 的 `playCandidates(deps)`，入参 `PlayCandidateDeps` 44 项；候选分支只调 `offer` 报价，不写局面、不改局部变量。
  3. 函数内 `type PlayOption` 提到模块作用域导出；两处调用都用「返回值 `undefined` 直通」保留原来的 `return true` 语义。
- **结果**：`aiPlayOne` **3728 → 1846 行**；`local-ai-play.ts` 3867 → **2133**，另有 `local-ai-play-candidates.ts 948`、`local-ai-play-tail.ts 1210`。
- **等价性**：`node scripts/run-engine-checks.mjs checks/engine/_selfplay.ts 20 --fast` → `games=20 warmWins=11 coolWins=9 failures=0 maxSteps=461 rejected=0 hashAgg=dc24223e1317ead6`，拆分前、五个文件拆分后、`aiPlayOne` 尾段搬出后三次都是同一个哈希（没有改变任何一步决策）。
- **验证**：`tsc -b --pretty false` 退出码 0；`_import-guard-check.ts` 「依赖方向检查全部通过」；`npm run check` 79/80（唯一失败仍是 F-155 残留里那份外部 png 导致的 `_images-check`）。
- **残留**：`aiPlayOne` 仍有 1846 行（开局建快照 + 前半段技能报价），还能再切一块「锦囊/装备候选」，但每切一块就要多维护一份入参接口，收益递减；是否继续按同样流程推进由作者定。
- **工具**：拆分用的一次性脚本只放在 `client/.batch/`（`split-range.mjs`、`fix-missing.mjs`、`fix-imports.mjs`、`fix-reexport.mjs`、`fix-bucket.mjs` 等），不入库。

#### F-157 补进来的原画没接线：47 张 png/jpg 未转 webp、6 条映射指向不存在的文件（P3，已修复）

- **文本依据**：`_images-check.ts` 的四条断言本身没错，错的是「图放进目录就算补完」——浏览器按文件头猜 MIME 能显示，构建也不会报错，所以 47 张 png/jpg 与 6 条死映射长期没被发现；作者确认命名口径为「闪前缀用 `<本体>_shan`、神赵云用 `zhaoyun_shen`」后，这批图才算可用。
- **修复前现象**：`_images-check` 3 项红——映射缺文件 6 条（`wangyi`、`sunquan_jing`、`zhugejin_jie/jing`、`chengpu(_jie)`、`pangtong_SP`、`zhaoyan_jing`）、目录里 47 张非 webp、共用表目标缺 7 个。
- **只读探针**：`.batch/art-diff.ts`（复用检查的同一套 `GENERAL_IMAGE` / `GENERAL_ART_FALLBACK`）打印三段清单——映射文件名 ≠ id、映射指向缺文件、共用表里「本 id 已有同名文件」的失效行，共 50 条待改映射 + 49 行待删共用表。
- **改动位置**：
  - `client/public/generals/*.png|jpg|jpeg` 47 张 → 同名 `<id>.webp`（Pillow，最长边 1024、q88），原图删除；`guotupangji_jie→guotu_jie`、`wolongzhuge_jie→wolong_jie`、`hanhaoshihuan_jie→hanhaoshihuan` 三张先按 `generals.ts` 的真实 id 改名；`liushan_jie.htm` 是抓下来的 wiki 页面（不是图），删除。
  - `client/src/data/generalImages.ts`：50 条改指向自己的图，顺带修正 `pangtong_SP`（大小写）与 `zhaoyan_jing`（应为 `zhaoyan_sp`）两条错映射。
  - `client/src/data/generalArtFallbacks.ts`：删 49 行已补齐的共用登记，留 14 行（5 名闪将 + 神赵云 + SP许攸 + 7 名仍缺图的武将）。
  - `client/src/engine/generals.ts`：`xuyou_cheng` 显示名 `承许攸` → `SP许攸`（id 不动），连带 20 处注释同步；原画指向 `xuyou_sp.webp` 并在共用表登记（文件名 ≠ id，必须登记）。
  - `client/checks/repo/_images-check.ts`：新增「原画目录没有对不上武将的孤立文件」——既不是任何武将专属图、也不是共用表目标的 webp 直接红；修前会报 18 个（`fazheng`、`zhanghe`、`xuyou_mou` 等改名/换图留下的残骸，已挪到 `client/.batch/art-orphans/`）。
  - `client/checks/engine/_checks-skills-4.ts`：原断言「界伏完沿用伏完原画」随补图失效，改成「指向自己的图且不在共用表」两条同时成立。
  - `client/src/engine/game-actions/card-play-skills.ts` → `card-play-tail.ts`（6 处 import 同步）：它是 `card-play.ts` 的尾段搬运，不是技能包，`-skills.ts` 后缀让 `_skill-packages-check` 误判成未登记包。
- **验证命令**：`node scripts/run-engine-checks.mjs checks/repo/_images-check.ts`（全部通过，378 条映射 / 375 个文件）→ `tsc -b --pretty false` 退出码 0 → `_selfplay 20 --fast` 仍 `hashAgg=dc24223e1317ead6` → `node scripts/run-checks.mjs` **80/80**。
- **残留**：仍复用本体图的 7 名——界乐进、界李通、张虎乐綝、界刘禅、王皑、神张辽、刘衿刘佩（闪将/神赵云/SP许攸属既定口径，不算缺图）。

#### F-159 张虎乐綝 id 落定 + 三条实测规则 bug（求桃方向 / 明哲时机 / 缓释选牌人）（P1+P3，已修复）

- **文本依据**：作者口径「张虎乐綝的 id 是 `zhanghuyuechen`」；三条带种子与动作 id 的实测报告：
  `2989436278 / mmxbn8p4p-1dftzsm.a14`（求桃应从黄盖开始逆时针：庞德 → 司马懿 → 诸葛亮 → 黄月英 → 华佗，实际先华佗后黄月英）、
  `1973429898 / mmxbmi7a1-wmxg96.a18`（明哲应在打出【闪】后立刻询问，而非等万箭齐发结算完）、
  `1973429898 / mmxbmi7a1-wmxg96.l60`（缓释应由判定者选牌，而非诸葛瑾自己选）。
  《generals.ts》权威文本：缓释「你可以令其观看你的手牌和装备区，并选择你的一张牌」——选择主体是「其」即判定者。
- **修复前现象**：
  1. `dying.ts` 求桃起点取当前回合角色、方向为下标递减，3v3 座次下问成「华佗 → 黄月英 → 诸葛亮 → 司马懿 → 庞德 → 黄盖」；
  2. `checkMingzhe` 的竞版分支走 `askSkill(..., immediate=false)`，询问被 push 到队尾，等于整张万箭的所有目标都响应完才发问；
  3. `JUDGE_INTERVENE` 的 `targetGeneralIndex` 直接指向缓释所有者，UI 也用所有者的牌渲染选择面板，判定者没有参与。
- **改动位置**：
  - `game-actions/dying.ts`：`startPos = targetPos`、循环 `(startPos + i) % aliveGenerals.length`（下标递增＝逆时针），注释与日志写进种子号。
  - `checks/engine/_checks-engine-rules.ts`：三条旧断言按新口径翻转（张飞 0 起、欢乐成双 `2,3,0,1`、3v3 `3,4,5,0,2`），新增黄盖局逐字断言 `3,4,5,0,1,2`；「放弃后轮转」用例的响应者改成 `AI_PLAYER_ID`（首个被问者现在是 AI 侧的张飞）。
  - `game-actions/damage.ts`：`checkMingzhe(..., immediate=false)` 增参，竞版按调用方决定插队首还是队尾。
  - `game-actions/respond.ts`：万箭（`.a18`）与南蛮两条出牌分支把 `checkMingzhe(..., true)` 挪到 `pendingResponseQueue.shift()` 之后，询问插队首＝当场发问。
  - `game-actions/judge.ts`、`turn-judge-phase.ts`、`turn-start-phase.ts`：构造 `JUDGE_INTERVENE` 时写 `huanshiStage: 'ask'`。
  - `game-actions/respond-simple.ts`：`respondJudgeIntervene` 增加两段式——`ask` 阶段只收 `activate`，收到后换成指向 `judgingGeneralIndex` 的 `pick` 阶段；跳过/轮转两支都把下一介入者标成 `ask`。
  - `ai-respond-branches.ts`：`ask` 阶段只决定 `activate`；`pick` 阶段从 `huanshiOwner` 的手牌/装备挑牌，阵营判断改用所有者（否则判定者与自己比阵营恒等，会替敌方改判）。
  - `pages/GamePage.tsx`：`ask` 阶段渲染「发动 / 不发动」，`pick` 阶段沿用原有「从诸葛瑾的手牌或装备区中选择一张」面板。
  - `pending-context.ts`：新增 `huanshiStage?: 'ask' | 'pick'`。
  - **七名已在 generals.ts 里、但表里没登记的武将**（`zhugeliang_sp` / `zhouyu_mou` / `zuoci_jie` / `ganning_sp` / `dingfeng_xing` / `zhugejin_xing` / `zhaoyun_shi`）补齐四张表：
    流派（`general-archetypes.ts`：特殊 / 控制·影响手牌 / 牌差·多摸牌 / 控制·减少手牌 / 控制·减少手牌 / 辅助·主动补牌 / 菜刀·多刀）、
    定位（`position-roles.ts`、`general-meta.ts` 的 `GENERAL_ROLES`）、
    技能权重（`local-ai.ts` 的 `SKILL_SCORE` 14 条）、主帅适性（`COMMANDER_FIT` 三条，补的是定位含辅助的三名）。
    条数断言随之 377 → 384（特殊 4→5、辅助 65→66、牌差 85→86、菜刀 72→73、控制 59→62）；主分类指纹 `85ca50f0 → 70d93322`；
    定位缺口基线 131 → 129；副标签一条未加（副标签按校验报告逐人锁死，新将没有报告口径）。
  - 原画：`zhouyu_mou.webp`、`zhugeliang_sp.webp` 各自接线，`PENDING_GENERAL_ART` 清空（机制保留），
    `_images-check` 变为 **380 条映射 / 380 个文件**。
- **验证命令**：`tsc -b --pretty false` 0 错误 → `_checks-engine-rules.ts` 全绿（新增 `明哲：打出【闪】后队首就是明哲询问`、`界缓释：先问诸葛瑾发动，再由判定者挑牌` 两条）→ `_checks-skills-1.ts`、`_checks-skills-3b.ts`（洛神缓释提示改按新文案）通过 → `_archetypes-check.ts`、`_images-check.ts`、`_checks-core.ts`、`_checks-ai-b.ts`、`_skill-id-check.ts`、`_pending-coverage-check.ts`、`_variant-check.ts` 逐一转绿 → `_selfplay 20 --fast` 由 `dc24223e1317ead6` 变为 **`84c137da8045d14d`**（求桃方向与询问顺序改变了对局走向，属预期；`failures=0 rejected=0`）→ `run-checks.mjs` **81/81**（385 秒）。
- **连带修掉的三处口径死角**（都是新将暴露出来的，不是这次改坏的）：
  - `checks/engine/_skill-id-data.ts`：`PHASE_SUFFIXES` 补 `take`——SP诸葛亮【燔心】的 `zhugeliang_sp_fanxin_take` 是取“暴怒”的子阶段。
  - `checks/engine/_pending-coverage-check.ts`：新增常量别名解析。技能 id 常写成 `const ZUIFENG = 'zhouyu_mou_zuifeng'` 再 `registerSkillHandler(ZUIFENG, …)`，原来只认字面量，把醉锋 / 奇袭 / 尊谏 误判成「问了没人接」；现在先扫常量别名再匹配注册点（处理器 id 命中数 1061 → 1066）。
  - `checks/engine/_variant-check.ts`：`VARIANT_ONLY_SKILL_IDS` 登记 `zuoci_jie_yihun` / `zuoci_jie_xinsheng`——界左慈的役魂 / 新生在本体左慈没有同名技能，基 id 归一到 `zuoci_yihun` / `zuoci_xinsheng` 是幽灵 id。
  - `checks/engine/_checks-brawl28.ts`：`TurnPhase.PREPARE` / `.END` 在枚举里不存在，改成 `TURN_START` / `TURN_END`（这份检查里写的常量名，不是引擎契约）。
- **数据侧补词条**：`docs/武将标签/generals-tags.xlsx` 补 7 行（`承许攸 → SP许攸` 改名），十维向量取同源武将后微调，13 个位置分列按「维度权重 + 公式」现算；`tags:gen` 重新生成 `general-tags.ts`（**330 名 / 13 位置**），`_position-check` 的「标签行数 = 乱斗池规模」转绿。生成时仍告警「统率暖边先动（暖 B）」整列缓存分与公式差最大 6.20（323 行都如此，属表里原有的历史偏差，未动）。
- **四池覆盖（同日续做）**：作者要求把 2013 经典池 / 平衡池 / 平衡扩展池的武将也写进评估表。三池并集 73 名，其中 52 名表里没有行，已逐名补齐：
  - 十维**取同源变体的已登记向量**（只做覆盖，不重新评估数值），仅 `guojia` R−1、`xiahoudun` C−1 两处按「本体没有那条子系统」降档；主要定位取 `general-archetypes.ts` 主分类，体力上限取 `generals.ts`，13 个位置分列按公式现算；表现为 **382 行**。
  - `scripts/gen-general-tags.mjs` 的**硬校验**改成四池并集（`CLASSIC_POOL_IDS` / `BALANCE_POOL_IDS` / `BALANCE_EXT_POOL_IDS` / `BRAWL_POOL_IDS`）：并集 73 名都必须有行、表内每行必须属于其中一张将池。
  - **但生成物仍只取乱斗池 330 行**（`scored` 过滤）。原因：这 52 行的向量是从变体借的，没按本体重估，接入后 3v3 抓将判据会翻——标张飞首抓分 72.81 压过郭嘉 71.94，`_checks-ai.ts` 的「首抓按强度拿郭嘉」直接红；`_position-check.ts` 的五条座位判据（张飞前锋 > 主帅、华佗主帅 > 前锋、辅助坐主帅、肉盾边锋优先、菜刀不当主帅）也一起翻。故本轮只补表、不接线，`TAG_SOURCE.rows` 仍 330，回退层照旧服务这 52 名。
  - 断言只加注释不改成四池口径：`_position-check.ts` 写明「表已覆盖四池、引擎只接乱斗池」及上述证据；等 52 行重估后再删 `scored` 那一行，并同步改覆盖断言。
  - 文档同步：`docs/design/position-scoring.md` 的覆盖数字（323/330 → 表 382、代码 330）与回退层范围、`position-score.ts` 头注释。
- **台账说明**：求桃方向按作者 2026-12-06 最新口径（从濒死者起、下标递增）覆盖了更早种子 1568478628 记录的「从当前回合角色起、下标递减」；旧口径的注释已在断言里改写。
- **编号说明**：同日另一条「主动技选牌多选被一句死代码挡住」原先也占了 F-159（本条目先写入、当时最大号是 F-158），已把它改成 **F-161**（F-160 已被「弘雅 / 新生」占用），本条目保留 F-159。

#### F-158 第二批补图 + 两个武将 id 改名（P3，已完成）

- **文本依据**：作者追加五张原画（界乐进 / 界李通 / 界刘禅 / 张虎乐綝 / 神张辽）与王皑的图，并把命名口径收到 id 上——`承许攸` 的 id 要写 `xuyou_sp`、`刘衿刘佩` 的 id 要写 `liujinliupei`（原先是带下划线的 `xuyou_cheng` / `liujin_liupei`，与「文件名必须等于 id」的约定不一致）。
- **修复前现象**：五张 png 未转 webp、映射仍指向本体图；两个 id 带下划线，原画若按 id 命名反而对不上，只能挂在共用表里。
- **改动位置**：
  - id 改名：`xuyou_cheng → xuyou_sp`（连带技能 id `xuyou_sp_lipan` / `_qingxi` / `_jinmie`，244 处）、`liujin_liupei → liujinliupei`（160 处），覆盖 `generals.ts`、技能实现与响应链、AI 报价、标签/流派/定位、将池名单、检查与探针。
  - 改写用**负向前瞻** `xuyou_cheng(?![a-zA-Z])`：许攸本体的【成略】是 `xuyou_chenglue`，前缀相同，普通替换会写成 `xuyou_splue`；改完确认 `xuyou_chenglue` 17 处原样保留。
  - 原画：五张 png → webp（`zhanghuyuechen_jie` 按 id 输出成 `zhanghulelin.webp`，它的文件名是按「乐綝 = Yuè Chēn」的读音写的）；`wangai.webp` 同步就位。
  - `generalImages.ts` 六条改指自己（界乐进 / 界李通 / 张虎乐綝 / 界刘禅 / 王皑 / 神张辽），`generalArtFallbacks.ts` 摘掉对应六行，加上改名后的 `xuyou_sp`、`liujinliupei` 两行——**共用表现在只剩 6 行**（5 名闪将 + 神赵云）。
  - `public/generals/liushan.webp` 变成孤立图（定制池只有界刘禅，没有本体刘禅），挪到 `client/.batch/art-orphans/`。
  - `checks/engine/_archetypes-check.ts`：主分类指纹 `2c8697cf → 85ca50f0`，377 条的顺位与分类未动，只是指纹输入里的 id 变了；注释写明了原因。
- **验证命令**：`_images-check.ts` 通过（**378 条映射 / 378 个文件**，一一对应）→ `_archetypes-check.ts` 通过 → `tsc -b --pretty false` 退出码 0 → `_selfplay 20 --fast` 仍 `hashAgg=dc24223e1317ead6`（哈希不含 id，改名不影响对局等价性）→ `node scripts/run-checks.mjs` **80/80**。
- **残留**：无缺图武将；共用表 6 行均为「按口径借用」（闪将用 `<本体>_shan`、神赵云用 `zhaoyun_shen`）。

### 2026-12-07 F-198 振翼的取牌询问 AI 发不出负载（P1，已修复）

- **文本依据**：振翼「出牌阶段限两次，你可以弃置一张牌，从牌堆或弃牌堆获取一张与你本局已从手牌使用或打出过的牌牌名不同的非装备牌。」弃牌是代价、取牌是强制，付费之后不存在「放弃」。
- **修复前现象**：自对弈里成对出现 `respond：请选择一张牌` + `respond：当前没有待响应的事件`。点将批次（`--generals=yuanshao,gongsunzan,yuanshu`）seed 2612 一局 12 次，全部落在势赵云的振翼。
- **只读探针输出**：临时把被拒 pending 的类型/技能 id 拼进 reason 后复现，得到 `请选择一张牌 @skill_pick_card/zhaoyun_shi_zhenyi_pick/gain`（探针已还原）。成因：AI 的选牌池是 `self.hand ∩ candidateCardIds`，而振翼候选在牌堆/弃牌堆，池恒空 → payload 里没有 `cardIds`；`brawl28-skills.ts` 的处理器先 `shift()` 再校验，pending 被弹掉后重试放弃只能撞「当前没有待响应的事件」。
- **改动位置**：
  - `client/src/engine/ai-respond-targets.ts`：`respondSkillPickCard` 增加 `zhaoyun_shi_zhenyi_pick` 分支，从 `state.deck` + `state.discard` 里按 `keepValue` 取最高的一张（与族钟琰观骨的写法同型）。
  - `client/checks/engine/_checks-brawl28.ts`：新增断言「振翼：AI 从牌堆发出取牌负载」，修复前 payload 为空、必然失败。
- **验证命令**：`npm run repro -- --seed=2612 --pool=brawl --fast --generals=yuanshao,gongsunzan,yuanshu` → `rejected=0`；`npm run selfplay:bug -- --from=2600 --count=40 --generals=yuanshao,gongsunzan,yuanshu` → 完成 40 / 卡死 0 / 崩溃 0 / 拒绝 0；`_checks-brawl28.ts` 全通过。
- **未动**：`brawl28-skills.ts` 的「先出队再校验」保持原样——那是全局约定（被拒即作废），只改这一处会让同类询问行为不一致；本条根因在 AI 负载不合法。

#### F-199 界邓艾在弃牌阶段弃【杀】触发屯田后，停在「还需弃 0 张」无法继续（P1，已修复）

- **文本依据**：屯田「当你于回合外失去牌后，或于回合内弃置【杀】后，你可以进行一次判定，若结果不为♥，你将此判定牌置于你的武将牌上，称为“田”」。判定是插在弃牌阶段中间的询问，结算完要回弃牌阶段继续，不是一张牌的效果终点。
- **修复前现象**：界邓艾（4/4，手牌 4）弃牌阶段弃 1 张【杀】→ 屯田判定并拿到“田”→ 界面停在「弃牌阶段：还需弃 0 张」，底部只剩一个永远禁用的「弃置所选」，没有任何可点按钮，对局卡死。
- **根因**：`handleDiscard` 弃完牌后先压入屯田询问，再走到 `finishDiscardPhaseTail`；那里见到队列非空就返回。屯田的确认/放弃处理器只做判定（`resolveTuntian`），从不回填弃牌阶段，于是「队列已空 + 手牌不超上限」的状态没有任何收尾入口；界面侧的 `discardNeed === 0` 也只渲染禁用的「弃置所选」。
- **改动位置**：
  - `client/src/engine/turn-discard-phase.ts`：新增 `finishDiscardPhaseIfSettled`，三条守卫同时成立才收尾（仍在弃牌阶段、无待响应、手牌不超上限），避免调用方二次 `finishTurn` 跳掉下一位的回合；`turn-manager.ts` 转出。
  - `client/src/engine/game-actions/base.ts`：`checkTuntian` 在弃牌阶段触发时给询问打 `tuntianDiscardPhase`（`pending-context.ts` 同步加字段）。
  - `client/src/engine/game-actions/respond-confirm-cases.ts`：`confirmCaseDengaiTuntian` 判定后按标记收尾。
  - `client/src/engine/game-actions/respond-confirm.ts`：放弃屯田的分支同样收尾（放弃也不能把玩家留在弃牌阶段）。
  - `client/src/pages/GamePage.tsx`：`discardNeed === 0` 时把「弃置所选」换成「结束弃牌阶段」（发空 `discard`，引擎的 `mustDiscard <= 0` 分支直接收尾），引导语同步改为「已无需弃牌」。
  - `client/checks/engine/_checks-skills-4b.ts`：屯田块新增 3 条断言（询问带收尾标记、判定前仍停在弃牌阶段、确认后回合交给下一位）。
- **验证命令**：`npm run check -- skills-4b` 通过；把收尾调用临时注释掉后「屯田：判定结算后弃牌阶段收尾」为 `FAIL`（负向验证后已还原）；`npm run check -- engine-rules TowerDefense` 12 片通过（197.0 秒）；`npm run build` 通过（40.15 秒）。

---

## generals.ts 调整记录（原 `docs/log/generals-changelog.md`，2026-12-06 并入本文件）

本文件保存 generals.ts 的历史修改痕迹；代码文件本身只保留最终版。

### 2026-12-04 统率三军将池重排（32 / 48 / 60）+ 定义块物理归位

- 2013 经典 32：控制段恢复本体 文聘 `wenpin`（单镇卫）；牌差段黄盖排到张辽之前。
- 平衡版 48（原 40）：辅助 +孙乾；菜刀 +关羽、夏侯渊；控制 +凌统、荀攸；防御 +邓艾、王异；回复 +程普。
- 平衡拓展 60：菜刀 +关羽、夏侯渊、-李通；控制 +蔡夫人；防御 +诸葛恪、-严颜；直伤 -诸葛恪、-蔡夫人。
- `generals.ts` 三个 3v3 章节按名单顺序重排：定义块落在「最早出现该武将的将池」，
  平衡版新增的 孙乾 / 凌统 / 荀攸 / 邓艾 / 王异 / 程普 六块从拓展版移入；其余成员写「同 X」占位；
  李通 / 严颜 收进拓展版末尾的「已移出将池（保留定义）」。乱斗章节的定义块未动，只把段头
  `302` 改成实数的 `323`（30 个分组头求和本来就是 323，段头是历史遗留）。
- 定位同步：诸葛恪 直伤 → 防御（`position-roles.ts` 肉盾、`general-archetypes.ts` 防御/肉盾）；
  蔡夫人 流派表 直伤 → 控制/影响手牌（`position-roles.ts` 原本已是 control）。
  主分类人数 直伤 44→42、控制 58→59、防御 37→38，`_archetypes-check.ts` 的 `EXPECTED` 与
  `PRIMARY_FINGERPRINT`（53505e8d → cae9dd6d）同步；`docs/reports/position-scores.md` 重新生成。
  界诸葛恪 / 界蔡夫人 不在 3v3 将池，两表均保留「直伤」。
- 求援：AI 不再按使用者的射程过滤候选，界伏皇后可以把射程外的敌人拖成额外目标
  （引擎按 `xuanqiuForcedTarget` 放过【短兵】与攻击范围校验）。`_checks-ai.ts` 新增两条断言。
- 检查：`_checks-core.ts` 新增「经典版为 32 人」并把经典池纳入定义 / 重复 / 定位校验；
  `_checks-lidian.ts`、`_checks-skills-1.ts` 保持本体李典 / 单镇卫文聘的断言。
- 汇总：`tsc -b` 0 错误，`npm run check` 76 项全部通过。

### 2026-12-04 曹性【流矢】【斩腕】按新文本重做

- 流矢 `caoxing_liushi`：①出牌阶段，你可以将一张♥牌置于牌堆顶，视为使用一张无距离与次数限制的【杀】，目标角色的手牌上限-1；②当你受到1点伤害后，你可以令当前回合角色本回合的手牌上限-1。
- 斩腕 `caoxing_zhanwan`：锁定技，因“流矢”而减少手牌上限的角色的弃牌阶段结束时，若其本阶段弃置过牌，你摸等同于其弃牌数的牌，然后恢复其因“流矢”减少的手牌上限；否则你摸一张牌。
- 实现口径：①的手牌上限-1改为在发动时立即施加（不再等【杀】造成伤害），仍记 `liushiPenalty` / `handLimitPenalty` 由斩腕恢复；②新增每点伤害一次的确认询问 `caoxing_liushi_penalty`，确认后给当前回合角色 `liushiTurnPenalty`（`getHandLimit` 计入，回合结束时清零）。斩腕补「否则摸一张牌」分支；未弃牌不恢复上限。
- 检查：`_checks-core.ts` 改为「流矢发动即令目标手牌上限-1」并新增「斩腕：本阶段未弃牌时曹性摸一张牌 / 未弃牌不恢复上限」；`_checks-skills-4.ts` 新增「流矢②」三条（询问、确认后上限-1、回合结束恢复）。

### 2026-12-03 界华佗删除【除疠】

- 界华佗 `huatuo_jie` 删除第三技能 除疠 `huatuo_chuli`：`generals.ts` 的技能定义、
  `game-actions/index.ts` 的 `useCaseHuatuoChuli` 与 switch 分派一并移除；`ACTIVE_SKILLS_FOR`
  未登记该技能，按钮随之消失。
- 界华佗保留 急救 / 青囊（青囊弃红牌可在本阶段再次发动）。
- `_checks-skills-1.ts` 新增「界华佗不再拥有除疠」（技能数为 2、`getSkillDefById('huatuo_chuli')` 取不到）。
- 汇总：`tsc -b` 0 错误，`npm run check` 74 项全部通过。

### 2026-12-03 糜芳调整（体力上限 3 / 归入直伤-火攻）

- 糜芳 `mifang` 体力上限 4 → 3。
- 糜芳从「技能直伤」移入「直伤-火攻」：技能直伤 21 → 20，直伤-火攻 1 → 2。定义段、池分组注释同步（乱斗版仍 323 名）。
- `_checks-mifang.ts` 的体力上限断言跟随改为 3；其余火厄 / 贪惰 用例不受影响。
- 汇总：`tsc -b` 0 错误，`npm run check` 73 项全部通过。

### 2026-12-03 乱斗池分类微调（管亥）

- 管亥 `guanhai`：「多刀」→「额外出杀」；多刀 21 → 20，额外出杀 12 → 13。定义段、池分组注释与段头计数同步（乱斗版仍 323 名）。
- 汇总：`tsc -b` 0 错误，`npm run check` 73 项全部通过。

### 2026-12-03 乱斗池分类微调（SP伏皇后 / 赵云 / 文钦）

乱斗池三名武将换段，定义段、池分组注释与段头计数同步（乱斗版仍 323 名，段头 51 个）。

- SP伏皇后 `fuhuanghou_sp`：「破坏手牌」→「进攻辅助」；进攻辅助 15 → 16。
- 赵云 `zhaoyun`：「多刀」→「额外出杀」；额外出杀 11 → 12。
- 文钦 `wenqin`：「多刀」→「群杀」；群杀 4 → 5。
- 多刀 23 → 21；破坏手牌 20 → 19。
- 顺带修正 `_checks-ai.ts` 两个用例的报价取点：「铁索待重铸时不报价酒」「无中生有待结算时不报价青囊」原先在 `aiAct` 之后取 `listPlayOptions`，此时牌已被打掉，断言 `keys` 含 `iron_chain_recast` / `draw_two` 不可能成立；改为在 `setup`（AI 行动前）取点，断言内容不变。
- 汇总：`tsc -b` 0 错误，`npm run check` 73 项全部通过。

### 2026-12-03 乱斗池分类微调（界韩当 / 吕伯奢 / SP陈宫 / 徐盛）

乱斗池四名武将换段，定义段、池分组注释与段头计数同步（乱斗版仍 323 名，段头 51 个）。

- 界韩当 `handang_jie`：由「爆发式牌差但后劲差（1）」并入「爆发式牌差」，该独立段头删除；爆发式牌差 9 → 10。
- 吕伯奢 `lvboshe`：「破坏手牌」→「额外摸牌」；额外摸牌 39 → 40。
- SP陈宫 `chengong_sp`：「破坏手牌」→「进攻辅助」；进攻辅助 14 → 15。
- 徐盛 `xusheng`：「破坏手牌」→「强中」；强中 8 → 9。
- 破坏手牌 23 → 20。
- 汇总：`tsc -b` 0 错误，`npm run check` 73 项全部通过。

### 2026-12-02 定义段与池分组对齐（文聘 / 界大乔 / 分类迁移）

`generals.ts` 的「定义段」与四个池的「分组注释」现一一对应：逐段核对 52 个段头，条数与成员全部一致（乱斗版仍 323 名）。

- 文聘 / 文聘-竞归位：经典 / 平衡 / 平衡扩展池用本体 `wenpin`（仅镇卫），定义放在 2013 经典版「控制」段；乱斗池用 `wenpin_jing`（镇卫 + 守御），定义移到乱斗版「团队保护」段；平衡 / 平衡扩展「控制」段的引用注释改为 `文聘（wenpin）：同 2013 经典版`。
- 界大乔归位：`daqiao_jie` 只在平衡 / 平衡扩展池，定义从乱斗版「控制」段移到平衡版「控制」段；平衡扩展改为引用 `界大乔（daqiao_jie）：同平衡版`。
- 分类迁移（定义段 + 池分组 + 流派表同步）：谋郭嘉 → 乱斗「被动补牌」；SP文鸯、朱绩 → 「群杀」；界孟获 → 「肉盾」；界甘宁补入「破坏手牌」引用；SP刘封 → 「偷牌」；步骘 → 「条件补牌」；族吴班 → 「额外摸牌」；陆郁生 → 「肉盾」；审配 → 「限制出牌」。
- 跨池引用补齐：乱斗版各段补上定义在其他池的成员引用（界陆逊 / SP孙尚香 / 黄权-竞 / 界周瑜 / 祖茂 / 王平 / 界张辽 / 界许褚 / 吕布-竞 / 凌操 / 界马岱 / 界典韦 / 司马懿-竞 / 夏侯惇-竞 / 界邓艾 / 界曹操 / 界孙策 / 界孙坚）。
- 段头计数同步：条件补牌 19、额外摸牌 39、偷牌 12、加伤 14、群杀 4、强中 8、技能直伤 21、改判定 2、肉盾 18、团队保护 13、破坏手牌 23、多刀 23、控制 15、直伤-决斗 7、直伤-群体锦囊 3；平衡扩展「直伤」7。
- 汇总：`tsc -b` 0 错误，`npm run check` 73 项全部通过。

### 2026-12-02 删除四个未入池武将（ganning_jing / zhangmancheng / caozhang_jie / wolong）

四名武将已不在任何池名单，属孤立定义，整条移除；删除后 `GENERALS` 与四个池完全对应（无未入池定义）。

- **界曹彰 `caozhang_jie`**：删除定义；【将驰】整条实现（`turn-phase-flow` 的摸牌阶段询问、
  `options.ts` 选项结算、`index.ts` 的重铸分支、`ai-skill-option` / `ai-respond-branches`、
  `local-ai` 报价与 `general-playbook.pickJiangchiChoice`）；表条目 `general-meta` / `position-roles` / `ai-taunt` / `generalImages`。
- **张曼成 `zhangmancheng`**：删除定义；【掠城】主动技结算、回合结束询问（`turn-end-phase`）、
  确认结算与注册、AI 分支、技能按钮；【螽集】的使用牌钩子；表条目；
  `_checks-core` 的螽集用例与 `_checks-skills-4b` 的保留实现断言同步改写。
- **甘宁-竞 `ganning_jing`**：删除定义；【奋威】竞版整套实现（伤害锦囊触发分支、确认结算函数、
  case 分派、`fenweiLike` 判定、AI 选项与报价）；表条目（含 `position-score` 修正与 archetype 条目）。
  池仍只保留界甘宁 `ganning_jie`，`_variant-check` 移除 `ganning_jing_fenwei`。
  流派：牌差人数 74、副标签 82 名 / 126 个、指纹 `497a1632`。
- **卧龙诸葛 `wolong`**：删除定义与表条目；八阵 / 火计 / 看破的实现**保留**——界卧龙诸葛
  `wolong_jie` 用 `<id>_jie_` 形态走同一套判定，共谋（势桓阶）授予的“看破”也按 base id 归一命中。
  `_variant-check` 把 `wolong_jie_bazhen/huoji/kanpo` 登记为变体独有技能；
  `_checks-ai` 的八阵 / 留牌 / 让先用例改用 `wolong_jie`。

### 2026-12-02 删除孙登本体（sundeng）

乱斗池只有界孙登 `sundeng_jie`，本体 `sundeng` 已不在任何池名单，仅剩定义与实现，属孤立数据，整条移除：

- `generals.ts`：删除 `sundeng` 定义（原在乱斗版「额外摸牌」段）。
- 专属实现：`index.ts` 的 `useCaseSundengKuangbi`、`case 'sundeng_kuangbi'` 与 `SKILL_PICK_CARD` 分支；
  `turn-start-phase.ts` 的准备阶段获得“匡弼”牌分支；`ai-respond-branches.ts` 的选牌分支；
  `local-ai.ts` 的报价块；`skill-buttons.ts` 的按钮表条目。
- 登记表：`general-meta.ts`（`GENERAL_ROLES` 与周妃协同）、`position-roles.ts`、`ai-taunt.ts`、`generalImages.ts` 的 `sundeng` 条目。
- 状态字段：`kuangbiGiver`、`kuangbiCount`（`GeneralInstance` / 客户端视图）、`kuangbiOwnerIndex`（pending 上下文）。
- 保留：`public/generals/sundeng.webp` —— 界孙登 `sundeng_jie` 的原画映射指向它。

### 2026-12-02 乱斗池同步：323 名与登记表补齐

乱斗池在工作区已更新到 323 名（相对 HEAD 新增 49 名、移出 5 名），本次把依赖池名单的登记表逐项补齐：

- `generals.ts`：池头注释改为 323 名；「需牌」组注释 6 → 5（组内实有 5 名）。
- `general-archetypes.ts`：补界甘宁 `ganning_jie`（牌差 / 破坏手牌，副标签「防御/团队保护」）。
- `general-meta.ts`：补界张辽 `zhangliao_jie` 的 `GENERAL_ROLES`（control）。
- `ai-taunt.ts`：44 名新增武将补 `GENERAL_TAUNT` 基础预设（按定位分组：辅助 / 控制 / 菜刀·肉盾 / 直伤）。
- `local-ai.ts`：14 个缺报价的主动技补 `SKILL_SCORE`（定叛、卸尾、诱阙、天妒、诱进、待劳、再起、备战、
  岸然、援资、覆阵、斩钉、相谶、竭逐）。
- `position-score.ts`：按「机制与定位基础向量不符」补 7 条修正（谋郭嘉 / 界赵云受伤后收益、SP文鸯 /
  朱绩 / 族吴班 / 关海 / 谋陆逊的「视为使用」【杀】不占次数）；该表是例外修正表，未按覆盖率逐人补。
- 检查与文档：`_archetypes-check.ts` 同步条数 331、牌差人数 74、副标签 82 名 / 124 个与主分类指纹；
  `README.md` 与两份历史报告的人数口径同步（报告标注为 248 名时的快照）。

同日流派口径调整（按定位复核结论）：

- 审配 `shenpei`：辅助 / 条件补牌 → 控制 / 限制出牌（备战把目标补至体力上限后禁止其指定他人）。
- 陆郁生 `luyusheng`：辅助 / 条件补牌 → 防御 / 肉盾（润微调手牌上限、藏心从牌堆底摸牌并防伤）。
- 族吴班 `wuban_zu`：菜刀 / 多刀 → 牌差 / 多摸牌，副标签「额外摸牌」「菜刀/多刀」（斩钉命中后把手牌补至上限）。
- 步骘 `buzhi` 维持辅助 / 条件补牌。
- 同批同步：`BRAWL_POOL_IDS` 分组（条件补牌 19、额外摸牌 39、控制 15、肉盾 17）、
  `_archetypes-check.ts` 的人数 / 副标签 / 指纹（331 条，指纹 `a5effcb4`）。
- 布阵定位补 `xiahoudun: 'tank'`，`_checks-ai.ts` 的「布阵表缺口不扩大」由 ≤1 收紧为 =0。

同日再调整（群杀 / 被动补牌 / 肉盾）：

- SP文鸯 `wenyang_sp`、朱绩 `zhuji`：池分组移入「群杀」（原在「直伤-决斗」组；
  archetype 主分类仍为菜刀 / 多刀，新增细标签「群杀」登记多目标收益）。
- 谋郭嘉 `guojia_mou`：池分组移入「被动补牌」（archetype 原本就是辅助 / 受伤补牌，语义一致）。
- 界孟获 `menghuo_jie`：直伤 / 群体锦囊 → **防御 / 肉盾**（祸首把【南蛮入侵】的伤害转给自己、
  再起按红色弃牌数回复）。
- 新登记细标签「群杀」（归属轴：菜刀）；副标签 83 名 / 128 个，指纹 `6a3d2f3b`；
  池分组计数：群杀 4、被动补牌 5、肉盾 18、直伤-决斗 7、直伤-群体锦囊 3。

同日定义归位（界诸葛恪 / 界乐进）：

- `zhugeke_jie`、`yuejin_jie` 的定义从「平衡扩展版 / 直伤」段移到「乱斗版 / 技能直伤」段
  （平衡扩展池用本体 `zhugeke` / `yuejin`，界版只在乱斗池）。原位置保留一行指路注释；
  平衡扩展「直伤」段计数 7 → 5，乱斗「技能直伤」段计数 18 → 20。
- 两人的 archetype 与池分组本就归「直伤 / 技能直伤」，未改。

### 2026-12-01 「无次数限制」并入「不计入次数限制」

官方规则已把这两种描述合并：卡面写「不计入次数限制」的【杀】使用后不占用本回合的出杀次数。
引擎原先只把这类【杀】当作「豁免上限」，结算时照样 `attackUsedThisTurn++`，于是先出这种【杀】
会吃掉常规的那一次（先出免次杀就打不出普通【杀】）。

- 新增 `base.ts` 的 `slashIgnoresQuota(state, general, card, targets)`：成略 / 弓骑 / 行图 / 掠城 /
  雄乱 / 立牧 / 文灿 / 陇骁 / 承帆（镇舷）/ 枪舞与牌面自带 `noAttackLimit` 的虚拟【杀】统一走这一判据。
  `chengfanRange` / `inChengfanRange` / `chengfanNoLimit`（原 brawl10-skills）、`qiangwuFreeOfLimit`
  （原 brawl5-skills）、`limuNoLimit` / `wenkanNoLimit`（原 index.ts）一并下沉到 `base.ts`，
  brawl5 / brawl10 只做 re-export；引擎结算与 AI 报价（`legal-actions`、`local-ai`）共用同一份。
- `handleSlashUse` 与武圣路径（`handleWushengAttack`）：上限判断与 `attackUsedThisTurn++` 都改用该判据，
  免次的【杀】不再占次数；「使用【杀】无次数限制」（咆哮 / 诸葛连弩 / 孤城）仍是提高次数上限，不受影响。
- 新字段 `state.slashUsedThisTurn`（本回合使用过的【杀】张数，含免次）：`consumeWineBonus` 的
  `wineBonusAttackNo` 改为绑定它。原先绑 `attackUsedThisTurn`，免次杀不推进计数会让酒的加成
  延续到下一张免次的【杀】（酒杀 2 点后第二张仍按 2 点算）。
- 文案：generals.ts 与日志里与【杀】相关的「无次数限制」（含「无次数限制且不计入次数限制」）
  统一改为「不计入次数限制」。【酒】无次数限制（酒池）、【赈赡】无次数限制（邀名）、
  诸葛连弩的卡面，以及清政的「使用当前手牌无次数限制」（实现只做了手牌上限）保持原文。
- 检查：`_checks-skills-4b.ts` 新增「不计入次数限制：先出这种【杀】不再吃掉常规的那一次」（5 条）
  与「酒的加成只对一张【杀】生效」（2 条）。
- 桓阶【清政】补实现：X=3 时「使用当前手牌无次数限制」原先只设了手牌上限，没有次数效果。
  现在手牌【杀】走 `slashIgnoresQuota` 不计入出杀次数（新字段 `qingzhengFreeHandTurn`），
  【酒】走新的 `base.wineUsableThisTurn` 可重复使用；酒的「每回合一次」判断统一收口到
  `wineUsableThisTurn`（引擎主路径 / 玄注 / 义烈 / 领戍 / 贤膺 / 啸翻 / 契心 / 界面报价 / AI），
  顺带覆盖酒池与承帆的旧豁免。新增检查 `checks/engine/_checks-huanjie.ts`（13 条），
  并登记到 `checks-manifest.json`。
- 结姻版本分派改用 `hasSkill(general, 'sunshangxiang_jie_jieyin')`（原按
  `generalId === 'sunshangxiang_jie'`）：博览 / 评荐把界结姻授予其他角色时会误走基础版、
  要求弃 2 张，而 AI 按界版只给 1 张，于是被拒「需弃置2张手牌」（seed 20261298）。
  `_checks-skills-4.ts` 补「授予的界结姻按界版结算」与基础版两条对照。

### 2026-11-30 关羽【武圣】【忠义】重做、界甘宁【奋威】改每轮限一次、乱斗池换界甘宁

- 关羽（`guanyu`）【武圣】：红色牌当【杀】使用或打出；使用方块【杀】无距离限制。
  - 距离检查（`handleSlashUse`）新增 `wushengDiamondFree`：`card.suit === DIAMOND` 时跳过攻击距离，
    红牌转化的方块【杀】同样生效（转化后花色仍是原牌花色）。
- 关羽（`guanyu`）【忠义】改为：限定技，出牌阶段，在任意名己方角色武将牌上各放置一张牌（从关羽手牌出），
  然后摸等量张牌。武将有“忠义”牌的角色使用【杀】无视目标防具且伤害+1；该【杀】结算完毕后把这些牌置入弃牌堆。
  - 新字段 `GeneralInstance.zhongyiCards`（客户端视图同名透传），替掉原来的 `loyaltyCard`；
    原“全队伤害+1 至本轮结束”的实现（`calcKillDamage` 全队扫描、四个模式文件里的轮末清理）全部移除。
  - 加成：`calcKillDamage` 只看使用者自己的“忠义”牌（伤害+1），`slashDamageOpts` 叠加 `ignoresArmor`；
    `handleSlashUse` 在本张【杀】上记 `zhongyiOwnerIndex / zhongyiPending`（目标数），
    `noteSlashTargetResolved` 每结算完一个目标递减，归零时把该角色的“忠义”牌置入弃牌堆。
  - 界面：`display-parts` 增加“忠义N”徽标；`GamePage` 的主动技放开手牌多选（`handSelectionLimit`），
    `toggleTarget` 只允许点己方存活角色、数量不限。
  - AI：按“自己必放 + 能用出【杀】的队友”选至多两名，交最没用的等量张牌换摸牌。
- 界甘宁（`ganning_jie`）【奋威】由限定技改为「每轮限一次，当目标数大于1的锦囊牌指定目标后，
  你可以令此牌对其中任意个目标无效」。
  - `SkillType.LIMITED` → `PASSIVE`；可用性判定由 `usedLimitedSkills` 改为 `fenweiRound`（与甘宁-竞一致），
    询问入口与确认结算三处同步。
- 池：乱斗池的 `ganning_jing` 换成 `ganning_jie`（甘宁-竞 定义保留，其它池不再使用）；
  `skill-buttons` 补 `ganning_jie` 的奇袭按钮映射。
- 检查：`_checks-skills-2.ts` 新增关羽武圣/忠义 10 条，改写乱斗池断言为界甘宁；
  `_checks-core.ts` 改写“界奋威消耗限定技”为“每轮限一次”，并新增同轮/跨轮 5 条；
  `_checks-engine-rules.ts` 改写“队友无杀时不空放”为“只给自己放一张”；
  `_checks-ai.ts` 的限定技可用性用例改用 `jiaxu_luanwu`。

### 2026-11-30 界刘备加【激将】、界张辽【突袭】改机制、吕布-竞体力 4

- 界刘备（`liubei_jie`）新增【激将】：主帅技，出牌阶段限一次，选择一名敌方角色，令你的边锋选择是否
  打出一张【杀】，来视为你使用一张无距离限制的普通【杀】。
  - `SkillDefinition` 新增 `commanderOnly`（「主帅技」）；`skillBlockedReason` 统一按 `seatRole` 拒绝
    非主帅位，`ACTIVE_SKILLS_FOR` / `GamePage` 的按钮栏同步过滤。
  - 实现：注册表 `registerSkillHandler('liubei_jie_jijiang')`（`game-actions/classic-extra-skills.ts`），
    依次询问己方边锋（`SKILL_ACTIVATE_CONFIRM`，界面由 `activationInputsFor` 声明「先点一张能当【杀】的牌」），
    边锋打出后由注入的 `useVirtualSlash(..., { noRange: true })` 视为刘备使用；【杀】次数与目标合法性
    （空城 / 智迟 / 阵营）在发动时先校验，避免边锋白扔牌。
- 界张辽（`zhangliao_jie`）【突袭】改为：摸牌阶段结束时，你可以弃置至多两张手牌，选择等量名其他角色，
  获得其各一张手牌。
  - 不再走 `zhangliao_tuxi` 的「少摸牌」旧分支（`turn-phase-flow.ts` 显式排除）；
    摸牌阶段收尾抽成 `finishDrawPhaseTail` 供新流程复用。
  - 响应链：确认 → 选牌（1~2 张，`_pick`）→ 选等量名有手牌的其他角色（`_target`，随机获得各一张）→ 进入出牌阶段。
- 吕布-竞（`lvbu_jing`）体力上限 5 → 4。
- 检查：`_checks-skills-1.ts` 改写界张辽突袭一组；`_checks-skills-2.ts` 新增界刘备激将 6 条；
  `_checks-skills-4b.ts` 的体力断言同步为 4；`_variant-check.ts` 登记 `liubei_jie_jijiang`。

### 2026-11-27 乱斗池：界张辽换为谋张辽

- 池成员：乱斗池的 `zhangliao_jie` 替换为 `zhangliao_mou`（谋张辽，魏 4 男）；界张辽的定义保留，
  平衡池 / 平衡扩展池继续使用。
- 谋张辽技能（`generals.ts` 文本为权威）：
  - 突袭：你的回合内限两次，当你不因此技能获得牌后，你可以将其中任意张牌置入弃牌堆，并获得至多 X 名
    其他角色各一张手牌（X 为你此次以此法置入弃牌堆的牌数），然后你可以依次选择是否重铸获得的牌。
  - 登锋：准备阶段，你可以选择一名其他角色并选择一项：1.选择其装备区里至多两张牌，令其获得之；
    2.你从牌堆中获得一张【杀】。背水：失去 1 点体力。
- 实现口径：
  - 突袭挂在 `noteGainedHandCards`（`respond-batch.ts`）的「手牌新增」差集钩子上，
    `tuxiMouTurn` / `tuxiMouUses` 落实「你的回合内限两次」；因本技能获得（含重铸摸到）的牌 id 记进
    `tuxiMouIgnoreIds`，过滤后再判断「不因此技能获得牌」，否则一次结算会反复触发自己。
    响应链：确认（`SKILL_ACTIVATE_CONFIRM`）→ 选牌置入弃牌堆（`_pick`，X = 实际张数）→
    多选至多 X 名有手牌的其他角色（`_target`）→ 选牌重铸（`_recast`，弃置并摸等量张）。
  - 获得哪一张手牌由被偷方手牌随机决定（与界张辽的突袭一致）；重铸合并成一次「重铸其中任意张」询问，
    与逐张询问「是否重铸」等价，只是少了逐张点击。
  - 登锋在 `turn-start-phase.ts` 的准备阶段链里询问选项（含「不发动」），确认后选目标；
    选项1 / 背水走 `SKILL_PICK_CARD`（候选为目标装备区的牌，上下文记 `dengfengTargetIndex` /
    `dengfengBackshui`），选中的牌经 `detachCardFromHandOrEquip` 移出装备区后交给原主（沿用枭姬、屯田等
    失去装备的既有钩子）；背水在两项都执行后 `loseHp(1)`。
  - 界面：`GamePage` 的通用多选目标面板改为按 `ctx.maxPicks` 限制（原硬编码 2），并新增登锋选装备面板
    （目标装备区不在自己手牌里，通用面板选不到）。
- AI：突袭在敌方有手牌时确认；目标阶段优先手牌最多的敌人并把 X 用满；重铸只挑保留价值 < 60 的牌。
  登锋优先选项1（敌方有装备时），否则牌堆有【杀】选选项2，背水不选；目标阶段选项1挑装备最多的敌人。
- 配套：流派表（控制 41 → 42，条数 278 → 279，指纹 `5dcd993b` → `efb44108`）、`GENERAL_ROLES`
  （`control`）、`POSITION_ROLE_BY_ID`（`control`，`coldFlankB` +1）、配合表（与界甘宁 / 界张郃 4）。
- 状态位：`GeneralBrawlMarks` 新增 `tuxiMouUses` / `tuxiMouTurn` / `tuxiMouIgnoreIds` /
  `dengfengTargetIndex`；`PendingContext` 新增 `tuxiMouGainIds` / `tuxiMouDiscardCount` /
  `dengfengEquipIds` / `dengfengMode` / `dengfengTargetIndex` / `dengfengBackshui`。
- 验证：`npx tsc -p tsconfig.json --noEmit` 0 错误；新增 `checks/engine/_checks-skills-5.ts`（33 条，
  已加入 `npm run check` 序列），覆盖池与定义、突袭的触发 / 候选 / 目标 / X 与次数上限 / 自我排除 / 重铸、
  AI 发动、登锋的选项、拆装备、选项2 摸【杀】、背水的两项执行与失血、AI 选项决策。
  `npm run check` 与 `check:regression` 通过；`selfplay:bug`（种子 4000–4199，200 局）0 卡死 /
  0 异常 / 0 超时 / 0 崩溃，其中含谋张辽的 10 局里突袭与登锋都被 AI 实际发动。

### 2026-11-27 界马超回到平衡池、文聘守御改名并回到乱斗池

- 池成员：平衡池 / 平衡扩展池的马超改回界马超 `machao_jie`，乱斗池保留谋马超 `machao_mou`；
  2013 / 平衡 / 平衡扩展池的文聘改为文聘-竞 `wenpin_jing`，乱斗池改用文聘 `wenpin`。
- 界马超 `machao_jie`（蜀 4 男）恢复为独立的判定版铁骑：`machao_mashu` + `machao_jie_tieqi`
  「当你使用【杀】指定目标后，你可以令其本回合所有非锁定技失效，然后判定；除非其弃置一张与判定结果
  花色相同的牌，否则其不能使用【闪】响应此【杀】」。引擎侧恢复 `tieqi_jie` 判定分支、目标弃牌询问
  （`machao_jie_tieqi_keep`）与 AI 弃牌决策，并补 6 条断言（发动、
  出杀只弹一次询问、非锁定技失效、判定同花色询问、未弃同花色牌时移除【闪】并直接结算伤害、
  弃牌后保留出闪机会）。
- 谋马超的谋弈版铁骑改用独立技能 id `machao_mou_tieqi`，谋弈选项为 `machao_mou_tieqi_mouyi`；
  AI 权重、留牌倾向、协同表与检查断言同步。两者不再共用 id，池子里的变体互不串实现。
- 文聘【御守】改名【守御】，技能 id 由 `wenpin_jing_yushou` 改为基 id `wenpin_yushou`，文聘与
  文聘-竞共用同一份定义（不再登记为变体独有技能）；状态位 `yushouTurn` → `shouyuTurn`，
  上下文键同步为 `shouyu*`。
- 配套：流派表（文聘条目由 `wenpin_jing` 换回 `wenpin`、新增 `machao_jie`，条数 276 → 277、
  菜刀 50 → 51、指纹 `238049d3` → `d1eb5781`）、定位表、嘲讽表、原画映射、AI 权重与协同表、
  检查断言按新 id 更新。

### 2026-11-27 谋马超替代界马超：铁骑重做与谋弈

- 界面见上：`machao_jie` → `machao_mou`（谋马超，蜀 4 男），马术不变；技能 id 沿用 `machao_jie_tieqi`。
- 铁骑改为「当你使用【杀】指定一名角色为目标后，你可以令其不能使用【闪】响应此【杀】且其所有非锁定技失效直到回合结束，然后你与该角色进行一次“谋弈”」：不再判定、不再弃同花色牌抵消；发动即移除该目标的 DODGE 待响应（八卦等出闪时机一并跳过），并写 `yijueNoSkillTurn`。
- 谋弈：双方各选一项（【直取敌营】获得对方一张牌 / 【扰阵疲敌】摸两张牌），前一人提交的结果存在模块级 WeakMap 里，第二人的询问里不含对方选择；所选相同则无事发生，不同则发动者执行自己选的项。选牌复用 `SKILL_FANKUI_PICK`（日志按上下文里的技能名），拿完牌或摸完牌后再结算这一【杀】的伤害。
- AI：铁骑只在目标是敌方时发动；谋弈按「对方有装备或手牌≥2 才值得直取，否则摸两张」判断，双方用同一套判断（目标借此预测发动者）。
- 退避：删掉旧的判定分支（`judge.ts` 的 `tieqi_jie`）与 `machao_jie_tieqi_keep` 选牌流程（`local-ai.ts`、`ai-respond-branches.ts`、`pending-context.ts` 的 `tieqiSuit`）。
- 配套：乱斗池、流派表、定位表、嘲讽表、原画映射、AI 权重与弃牌倾向、`_checks-skills-1`（11 条：发动条件、封闪、非锁定技失效、谋弈询问顺序、相同/不同、盲选、直取选牌、AI 自答）、`_legal-check` 的非锁定技失效断言。
- 验证：`npx tsc -b` 通过；`_checks-skills-1`、`_checks-core`、`_checks-skills-2..4`、`_legal-check`、`_variant-check`、`_skill-id-check`、`_checks-skill-text`、`_pending-coverage-check`、`_archetypes-check`、模式检查与 `_images-check` 全部通过；`check:selfplay:fast` games=20 failures=0 rejected=0。

### 2026-11-27 乱斗池按定位表重排（275 名）

- `BRAWL_POOL_IDS` 的分组与组内顺序照 `docs/武将标签/generals-tags.xlsx` 的「主要定位」列：31 个定位组，组内保持表内行序，注释只标组名与人数。
- 池成员 276 → 275：界大乔 `daqiao_jie` 退出乱斗池（仅经典 / 平衡 / 平衡扩展使用），乱斗池用谋大乔 `daqiao_mou`；界马超换为谋马超 `machao_mou`。
- `GENERALS` 的乱斗版段（253 条定义）按同一套定位组重排；不在池内的旧版定义（`fazheng` / `sundeng` / `wenpin` / `wolong` / `caozhang_jie` / `zhangmancheng` / `daqiao_jie`）按定位并入对应组。
- 代码注释里按批次的标题（日期 / 第 N 批）全部删除，文件不再保留编辑历史痕迹。
- 验证：`npx tsc -b` 通过；`_checks-core`、`_checks-skills-1..4`、模式检查、`_archetypes-check`、`_images-check` 全部通过；`check:selfplay:fast` games=20 failures=0 rejected=0 hashAgg=b123d52293b9f084。

### 2026-11-26 乱斗池武将调整：四将改名 / 陈琳笔伐与颂词

- 改名：满宠 → 界满宠（`manchong` → `manchong_jie`）、张郃-竞 → 界张郃（`zhanghe_jing` → `zhanghe_jie`）、诸葛瑾 → 界诸葛瑾（`zhugejin` → `zhugejin_jie`）、鲁肃-竞 → 神鲁肃（`lusu_jing` → `lusu_shen`）。技能 id 保持原样（`manchong_junxing/_yuce`、`zhanghe_jing_qiaobian`、`zhugejin_*`、`lusu_jing_*`），沿用「变体技能 id 属对局逻辑、不随武将 id 改名」的既有口径；`_variant-check` 的独有技能登记表因此不变。
- 配套：乱斗池条目、流派表（指纹 `b717e893` → `37fd5350`）、`GENERAL_ROLES` 与配合表、`POSITION_ROLES`、嘲讽表、主动技按钮、原画映射（`manchong_jie` / `zhanghe_jie` / `zhugejin_jie` / `lusu_shen`）、斗地主 / 欢乐成双 / 点将池断言、`GamePage` 的缓释判定与名单文档同步。
- 陈琳 笔伐：「结束阶段，你可以将一张手牌扣置于…」改为「结束阶段，你可以摸一张牌并将一张手牌扣置于…」。确认发动（`SKILL_ACTIVATE_CONFIRM|chenlin_bifa`）时先 `drawForGeneral` 摸一张，再进入选目标与选牌；`triggerBifa` 去掉「手里必须有牌」的守卫，空手也能发动（摸到的那张即可扣置）。
- 陈琳 颂词：「每名角色限一次」改为「每阶段每名角色限一次」。`GeneralInstance` 新增 `songciPhaseKey`，进入出牌阶段发动时若与 `currentPhaseKey` 不同就清空 `songciUsedSeats`，因此同一阶段不能对同一角色重复发动、换阶段后可以再来。
- 验证：`npx tsc -b` 通过；`_checks-skills-2.ts` 新增 7 条（笔伐摸牌 / 扣置 / 空手可发动、颂词摸两张 / 同阶段不可重复 / 换阶段可重复）；`_checks-skills-1/2/3/4`、`_legal-check`、`_variant-check`、`_archetypes-check` 与模式检查按改名同步断言。

### 2026-11-26 乱斗池武将调整：谋庞统重做 / 界华雄体力上限

- 谋庞统（`pangtong`，蜀 3 男）：
  - 连环改为「你可以将一张手牌当【铁索连环】使用或重铸。每回合限一次，一名角色首次对连环状态的目标使用牌时，你可以为此牌增加任意名处于连环状态的目标。」`useCasePangtongLianhuan` 去掉每阶段限一次并补上重铸分支；新增 `maybePangtongLianhuanDefer`（`card-use.ts` 在佚典之后调用）。【杀】把额外目标并进同一次结算（`Card.lianhuanExtraTargets` 让目标数上限与距离校验放行），单体锦囊（决斗/火攻/过河拆桥/顺手牵羊）在主目标结算后用 `extra_target_use` 逐个补结算；每回合一次记在 `lianhuanTurn`。
  - 涅槃改为「限定技，出牌阶段或你处于濒死状态时，……摸三张牌，将体力值回复至3点，复原武将牌，并获得技能“覆火”。」`handleUseSkillImpl` 新增主动发动分支（限定技 + 出牌阶段校验），`resolvePangtongNiepan` 改为摸 3、回复至 3、把 `pangtong_fuhuo` 写入 `acquiredSkills`；濒死询问文本同步。旧的「修改连环」状态位不再由涅槃写入，并已改名 `ironChainAnyTargets`，只由爬塔「锁江连舟」战法写入。
  - 新增衍生技 覆火：「①当你造成或受到火焰伤害后，你摸一张牌；②你造成伤害时，可以改为造成等量的火焰伤害。」①在 `dealDamage` 施加伤害后按火焰属性给伤害来源/受伤者中各持有者摸一张；②在伤害结算中途询问（`pangtong_fuhuo_convert`，`DamageOpts.skipFuhuo` 防重复），确认后以 `nature: 'fire'` 重新结算，火焰传导与藤甲等修正随之生效。
- 界华雄：体力上限 4 → 6。
- AI：为伤害类牌挑连环状态的敌方额外目标、命中敌方时把伤害改为火焰；残血或手牌见底时主动发动涅槃；濒死确认分支保留。界面：主动技按钮加涅槃，连环的增加目标走多选面板。
- 验证：`_checks-skills-1.ts` 更新涅槃断言（3 点体力 / 三张牌 / 获得覆火），新增主动涅槃、覆火①②、连环增加目标（额外目标需响应【闪】且无视距离）、界华雄体力上限与 AI 主动涅槃；`npx tsc -b`、`_checks-skills-1..4`、`_context-keys-check`、`_skill-id-check`、`_variant-check`、`_legal-check`、`check:regression`（0 失败）与 20 局快速自对弈（0 失败 0 拒绝）通过。

### 2026-11-26 乱斗池武将新增：谋夏侯惇

- 新增 `xiahoudun_mou`（谋夏侯惇，魏 4 男）：刚烈、清俭。
  - 刚烈：「当你受到伤害后，你可以执行一项：1.弃置你或伤害来源的一张牌，若此牌为黑色，你执行选项2；2.对伤害来源造成1点伤害，若你与其手牌数相同，你执行选项1。」链式结算：选项1 先选「弃自己还是伤害来源」，自己走手牌面板、来源走拆牌面板；弃牌落地后判黑，黑色自动接选项2。选项2 造成伤害后按双方手牌数决定是否回到选项1。每次续接都至少弃一张牌或造成一次伤害，牌区耗尽即自然终止。
  - 清俭：「每轮每名角色限一次，当一名角色的仅一张牌被弃置后，你可以令其获得之，然后你摸一张牌。」挂在弃置汇总入口 `maybeZongxuan`（该函数现在同时分发清俭），只在该次弃置恰为一张时询问；发动后把牌从弃牌堆取回交给被弃角色，谋夏侯惇摸一张，并按角色下标记 `mouQingjianRounds`（= `state.roundSerial`）落实「每轮每名角色限一次」。
- 配套：池条目（防御 29 → 30、肉盾 17 → 18）、定位表（`tank`/`damage`，统率定位 `tank`）、流派表（防御/肉盾）、嘲讽表、原画映射（`xiahoudun_mou` → `xiahoudun_jing.webp`）、AI 选项决策（优先拆牌，没牌可拆则直接打伤害）与清俭自动确认、技能权重。
- 状态位：`GeneralInstance` 新增 `mouQingjianRounds`（可选）。
- 验证：`_checks-skills-4.ts` 新增 9 条（刚烈两项、黑色续接、手牌数相同续接、清俭触发/收回/每轮每人限一次/多张不触发）；`npx tsc -b` 通过。

### 2026-11-26 乱斗池武将调整：族荀采【烈誓】去掉「限一次」

- 【烈誓】文本改为「出牌阶段，你可以选择一项：1.废除判定区并受到1点火焰伤害；2.弃置所有【闪】；3.弃置所有【杀】。然后令一名其他角色选择其他两项中的一项。」：`startLieshi` 去掉「本阶段已发动过【烈誓】」守卫，同一个出牌阶段可以反复发动；`generals.ts` 描述同步。
- 结算口径未变：三项里选一项由使用者执行，再由使用者指定一名其他角色，其在剩余两项中选一项并执行之（`applyLieshiOption` / `continueLieshi`）。
- 发动后仍记入 `skillsUsedThisTurn`，这次只作为 AI 的「每回合最多发动一次」依据：AI 的发动条件是「手里缺闪或缺杀」，几乎长期成立，不自己限次会在同一个出牌阶段反复发动（自对弈 seed 8005 曾因此跑到 6 万步仍未结束）。
- 验证：`_checks-skills-3.ts` 新增「烈誓：本阶段不限次，可再次发动」，`_checks-skills-3.ts` 全部通过。

### 2026-11-26 乱斗池第十批：关银屏体力 / 马谡升级为界马谡（散谣重做）

- 关银屏：体力上限 3 → 4，初始体力 3（`startingHp: 3`）。
- 马谡升级为界马谡：武将 id `masu` → `masu_jie`，名称为「界马谡」；技能 id 保留 `masu_sanyao` / `masu_zhiman`（基武将已移出池，改动最小）。
  散谣重做为「出牌阶段限一次，你可以弃置任意张牌，对等量名除你以外全场体力值最大的角色各造成1点伤害」：
  - 目标候选 = 除自己以外体力值等于「其他角色最高体力」的存活角色；弃置张数不足以覆盖全部候选时，由玩家从中挑选等量名（`masu_sanyao_target`）。
  候选不多于弃置张数时直接对全部候选造成伤害。弃置张数按候选数截断，避免白弃。
  - 流派由「控制/减少手牌」改为「直伤/技能直伤」（与名单口径一致）；定位沿用 control。
- 配套：池条目、流派表（控制 41、直伤 34，指纹 `33fed403` → `b717e893`）、定位表、嘲讽表、主动技按钮、原画映射（`masu_jie` → `masu.webp`）、AI 报价与目标选择、名单文档同步。

### 2026-11-26 乱斗池第九批：王元姬 / SP赵云 4 体力 / 三陈「视为未发动」/ 戮连重述

- 新增 `wangyuanji`（王元姬，魏 3 女）：识预（每轮限一次，其他角色的回合开始时猜测其本回合使用的牌的类别；本回合结束时获得其 X 张牌并防止其本轮下一次对你造成的伤害，X 为猜对的类别数；然后双方各对对方造成猜错次数点伤害；均猜对则本轮次数上限+1）、率俭（回合开始时或结束时，令一名手牌区/装备区牌数为全场最多的角色弃置至不为全场最多，然后令一名角色摸等量张牌/回复等量体力）。
  - 猜测按三项类别（基本/锦囊/装备）逐项“有/无”询问，口径与凌人一致；取牌由王元姬**盲选**——手牌对她不可见，只给“第 N 张（未知）”的位置选项（顺序先打乱），逐张取满猜对张数，手牌取空后从装备区补。
  - 防止伤害记在“被猜的那一方”身上（`shiyuGuardOwner`/`shiyuGuardRound`），按卡面顺序在互伤**之前**挂上，因此这一次对方的猜错伤害也会被防止；伤害钩子内联在 `damage.ts`，不从 brawl8-skills 反向导入（那边要用 `dealDamage`，会成环）。
  - 取牌询问在 TURN_END 阶段，结算完由 index.ts 注入的 `advanceTurnGuarded` 接回，否则回合停住。
  - 率俭的“弃置至不为全场最多”取“不再严格多于其他人”：已并列最多即弃不动、也不再发奖励；“回合结束时”那条是三步询问链（区域 → 目标 → 受益者），收尾走 index.ts 注入的 `advanceTurnGuarded`，“回合开始时”那条走 `continueFromPrepPhase`。
- SP 赵云 `zhaoyun_sp` 体力上限 2 → 4。
- 杜预【三陈】：成功后由“本阶段次数上限+1”改为“本技能视为未发动”（退回 `sanchenUsed`），本阶段仍不能再选择该目标。
- 势孙綝【戮连】按新文本重述（“使用手牌中某种类别的最后一张牌结算完成后” + 乘势），实现与旧口径一致，未改结算。
- 乘势：多分支效果里每个分支的触发条件都满足时触发的共用关键词；张星彩【枪舞】（点数同时满足 ≤ 与 ≥，即点数相同 → 伤害+1）与【戮连】口径一致，两处都补了“只满足一支不触发”的断言。
- 乱斗池 275 → 276、流派表 275 → 276（控制 41 → 42，指纹 `8b8ba804` → `33fed403`）；定位表、布阵表、AI 决策、原画映射（`wangyuanji.webp`）与名单文档同步。

### 2026-11-26 原画统一 webp

- `client/public/generals` 里 24 个 png、8 个 jpg、4 个 jpeg 逐张转 webp（PNG 源 q=96、已压缩过的 JPEG 源按 q=78~92 自动取「体积不劣于原图」的最高质量），回读逐像素比对 PSNR 33~44 dB，源图删除；目录 303 个文件全部 webp，27MB → 17MB。
- `generalImages.ts` 30 条路径改 `.webp`，并修三处映射：`liushan_jie` 原指向改名后不存在的 `liushan_jie.webp`（界刘禅一直没图），改指 `liushan.webp`；`xiaoqiao_jie` 改用专属原画，不再与标小乔共用；补 `lvmeng_mou` / `chunyuqiong_mou` / `zhoufei_jie` 三条已在库却未登记的映射。
- 新增 `checks/repo/_images-check.ts`（映射全为 webp、目标文件都存在、目录内只有 webp）并接入 `npm run check`；`_checks-skills-4.ts` 的羊徽瑜原画断言同步改 `.webp`。

### 2026-11-26 乱斗池第七批：羊徽瑜 / 奋剑不计次数 / 董承 4 体力

- 新增 `yanghuiyu`（羊徽瑜，魏 3 女；晋系按本仓库口径归魏）：弘仪（出牌阶段限一次，选择一名其他角色，直到自己下个回合开始，其造成伤害时判定：红色受伤角色摸一张牌，黑色此伤害-1）、劝封（限定技，①其他角色死亡后可失去【弘仪】并获得其武将牌上的技能，加 1 点体力上限并回复 1 点体力；②濒死时可加 2 点体力上限并回复 4 点体力；①② 共用一次发动）。
  - 弘仪标记打在「造成伤害的角色」身上（`hongyiOwnerIndex`），到期点是施加者的下个回合开始，所以清理点放在 `runTurnStart`（`clearHongyiMarksOf`）；施加者死亡或失去【弘仪】时标记即时作废。
  - 伤害时机判定接在 `dealDamage` 的防具修正之后、防止类技能之前，判定结果由 `judge.ts` 的 `hongyi` 分支回灌（红色让受伤角色摸一张、黑色把伤害减为 0 以上），因此改判（鬼才 / 缓释）同样能介入。
  - 判定入口按 `initXxx` 的口径注入（`initDamageJudge`）：`judge.ts` 依赖 `damage.ts` 的 `dealDamage`，直接反向 import 会成环，CJS 打包时会让响应表在 `index.ts` 完成前求值（`_checks-pointpick` 曾因此报 `Cannot convert undefined or null to object`）。
  - 劝封①放在 `handleDeath` 里与托孤同层自动结算（死亡结算期间不压待响应）；②在 `enterDyingState` 末尾入队，救活后清掉其余救援询问，并按「受伤被救」口径触发受伤类技能。
- 族陈泰【奋剑】：视为使用的【杀】补 `noLimit`，不再占用本回合的出杀次数（卡面写的是「不计入次数限制的【杀】」）。
- 董承体力上限 3 → 4。
- 乱斗池 274 → 275、流派表 274 → 275（防御 25 → 26，指纹 `8f42a334` → `8b8ba804`）；定位表、布阵表、主动技按钮、AI 决策、原画映射（`yanghuiyu.webp`）与名单文档同步。

### 2026-11-25 乱斗池第六批：SP许靖 / 摧破改 X / 阳球与吕布-竞体力 / SP赵俨改名 / 四将移出

- 新增 `xujing_sp`（SP许靖，蜀 3 男）：赏誉（锁定技，游戏开始时获得一张【杀】并标记后交给一名角色；该【杀】造成伤害后许靖与使用者各摸一张；进入弃牌堆后交给本回合未以此法获得过它的角色）、才瑕（造成或受到伤害后可摸至多 X 张，X 为游戏人数且至多 5，之后累计使用等量张牌前失效）。标记记在 `GameState.shangyuCardId`，开局询问在单机 / 斗地主 / 欢乐成双三个模式都会抛出。
- 朱儁【摧破】由「伤害牌 +1 / 否则摸 1 张」改为「伤害牌 +X / 否则摸 X 张」（X 为牌名字数），加成改记 `cuipoBonus: { cardId, amount }`，同一张牌对多目标都生效。
- 阳球 3 → 4 体力；吕布-竞 4 → 5 体力。
- 赵俨-竞 改名 SP赵俨：`zhaoyan_jing` → `zhaoyan_sp`，技能 id 同步改为 `zhaoyan_sp_funing` / `zhaoyan_sp_bingji`（`_variant-check` 登记表相应删除）。
- 乱斗池移出李通、丁奉、界曹彰、张曼成（技能实现保留）；`BRAWL_POOL_IDS` 274，流派表 277 → 274，名单文档与池内分组计数同步。

### 2026-11-22 乱斗池调整：界吴国太 / 谋朱然 / 蒯良蒯越审时 / 界郭图逢纪

- 新增 `wuguotai_jie`（界吴国太，吴 3 女）：甘露（出牌阶段限一次，令两名角色交换装备区；交换后装备区牌数差大于已损体力时弃两张手牌）、补益（一名角色进入濒死时展示其一张手牌，非基本牌则弃置并回复 1 点；因此弃到最后一张手牌时其摸一张）。
- 新增 `zhuran_mou`（谋朱然，吴 4 男）：镇御（需要使用基本牌时横置一名未横置角色，视为使用之；本轮失效，直到使用手牌中的同名牌）、截路（出牌阶段重置一名已横置角色并弃其一张牌，本回合下一张进入弃牌堆的牌点数更大时对其造成 1 点伤害）。
- 蒯良蒯越【审时】文本按新规则重述，实现未变（阳/阴转换与回合末摸至四张沿用现有状态位）。
- 郭图逢纪升级为界郭图逢纪（`guotu_jie`）：急攻改为摸至多三张，并在阶段结束时若本阶段伤害值不小于摸牌数则回复 1 点体力；饰非文本同步。
- 池与配套表：`BRAWL_POOL_IDS` 250 → 252，流派表/定位表/嘲讽表/梯度表/立绘映射与 README 同步；郭图逢纪的旧 id `guotu` 全部改为 `guotu_jie`（含 roguelike 战役池）。
- 验证：`_checks-skills-4.ts` 新增甘露/补益/截路/急攻/镇御 12 项检查；`npx tsc -b` 与相关契约检查通过；`npm run selfplay:bug -- --pool=brawl`（200 局）0 失败 0 拒绝。

### 2026-11-21 乱斗池调整：夏侯惇-竞 / 魏延

- 夏侯惇-竞【刚烈】重做：由「受到伤害后令一名敌方角色判定，非♥则其弃两张手牌或受 1 点伤害」改为「当你受到 1 点伤害后，你可以进行一次判定：红色，你对伤害来源造成 1 点伤害；黑色，你弃置伤害来源的一张牌」。触发改为按点数逐次询问（`queueGangliePrompts`，与基础版同口径），并要求伤害来源在场；判定结果分支新增 `SkillJudgeType = 'ganglie_jing'`，黑色分支走 `TRICK_TARGET_CARD_PICK`（`trickType: 'dismantle'`、`label: '刚烈'`）让玩家选择弃哪张牌。原先的选目标流程（`SKILL_GANGLIE_TARGET`）不再产出，协议与界面分支保留以便旧存档续局不出错。
- 魏延【奇谋】补上摸牌：失去 X 点体力后摸 X 张牌，再获得本回合距离 -X 与【杀】次数上限 +X（`SKILL_QIMOU_HP` 结算内补 `drawCards`），文本同步。
- 界面：`TRICK_TARGET_CARD_PICK` 的提示与选牌面板优先使用 `context.label`，"过河拆桥"为兜底的默认标签。
- AI：竞版刚烈改为「牌堆非空且伤害来源仍在场」即发动；弃牌选择沿用拆牌分支（优先拆敌方关键装备）。
- 顺带补全 `local-ai.ts` 里未定义的斩杀窗口常量：`KILL_OFFER_KEYS`（直接伤害类动作键，含【酒】以保证「先酒后杀」的次序）与 `KILL_WINDOW_BOOST = 120`。
- 验证：`_checks-skills-1.ts` 新增 8 条（竞版红/黑判定、按点数逐次询问、奇谋摸牌与距离/次数）；`npx tsc -b`、`npm run check`、`npm run selfplay:bug -- --pool=brawl`（120 局 0 失败 0 拒绝）通过。

### 2026-11-20 乱斗池调整：关银屏 / 刘禅 / 蒋琬-竞 / 马良

- 关银屏【雪恨】重做：由「出牌阶段限一次、弃红牌横置并直伤」改为「每回合首次造成或受到伤害后，展示至多 X 张手牌（X 为已损失体力值），这些牌只能当不计入次数且无次数限制的【杀】使用或打出，直到你使用这些牌造成伤害」。展示时把牌对象的 `name` 改写为【杀】并记 `originalName`、挂 `noAttackLimit`；以此牌造成伤害（`maybeXuehenHit`）或牌离开手牌（`expireXuehenCards`，回合开始时兜底）时恢复原牌名。
- 关银屏【虎啸】改为主动技：出牌阶段限一次，对一名体力值不小于你的角色造成 1 点火焰伤害，然后本回合使用牌无距离限制（`huxiaoNoRangeTurn`，接入【杀】的距离校验、【顺手牵羊】/【兵粮寸断】的近身判定与 `legal-actions` 的目标过滤）。旧「造成火焰伤害后其摸一张、对其用牌无次数限制」的锁定实现已删除。
- 关银屏【武继】由觉醒技改为限定技：出牌阶段发动，修改【雪恨】直到本阶段结束（`xuehenPhaseKey` 随 `currentPhaseKey` 失效）；修改期间因【雪恨】摸满 2 张牌改为永久修改（`xuehenPermanent`）。旧的觉醒确认实现（加体力上限、失去【虎啸】、获得青龙偃月刀）已删除。
- 刘禅【放权】改为「出牌阶段开始前」询问（`liushan_fangquan_skip`）：跳过出牌阶段、本回合手牌上限等于体力上限（`handLimitOverride`）；结束阶段若本回合跳过过出牌阶段，可弃一张手牌令一名其他角色执行额外回合（复用 `state.fangquanFor`）。旧的出牌阶段主动入口 `useCaseLiushanFangquan` 已删除。
- 蒋琬-竞新增限定技【尽瘁】：出牌阶段与一名其他角色交换位置（`swapSeats`），失去 X 点体力（X = 当前体力值 − 本局【生息】发动次数，最小 0）。【生息】确认发动时累加 `shengxiCount`。
- 马良【应援】改为「使用牌结算结束置入弃牌堆时，可将此牌交给一名其他角色（每种牌名每回合限一次）」：按牌名记录 `yingyuanNames`，结算时从弃牌堆取出该牌交给选定角色；旧的「随机获得同类型牌」实现已删除。【自书】文本与实现未改动。
- 界面：关银屏主动技按钮改为虎啸/武继，刘禅移除放权按钮，蒋琬-竞新增尽瘁按钮。
- AI：虎啸在敌人中挑体力不小于自己的目标；武继在有限定技时按低价值发动；雪恨的直伤评估改为虎啸；放权目标选择沿用原分支；应援的目标选择沿用 `SKILL_CHOOSE_TARGET` 分支。
- 验证：`_checks-skills-3.ts` 新增 17 条（雪恨展示与恢复、武继摸牌、虎啸目标与限一次、放权询问/跳过/手牌上限、尽瘁换位与失血、应援交牌）；`npx tsc -b`、`npm run check`、`npm run selfplay:bug -- --pool=brawl`（120 局 0 失败 0 拒绝）通过。

### 2026-11-20 乱斗池调整：谋淳于琼 / 谋吕蒙 / 界荀攸奇策 / 族陈泰动虚

- 新增 `chunyuqiong_mou`（谋淳于琼，群 5）：领戍①本回合未造成/受到伤害时可将一张非基本牌当基本牌使用（出牌阶段：杀/桃/酒；响应窗口：出闪/决斗出杀/濒死当桃）；②每回合首次造成或受到伤害后随机获得一张本回合进入弃牌堆的牌。顽抗：进入濒死时回复 1 点体力、获得“抗”并摸两张牌；本回合结束时须对伤害来源使用【杀】消尽“抗”，否则阵亡；伤害来源死亡时移去所有“抗”。
- 新增 `lvmeng_mou`（谋吕蒙，吴 4）：克己（每阶段每项各一次，弃手牌得 1 护甲或失 1 体力得 2 护甲；手牌上限 + 护甲；觉醒后禁用）、渡江（准备阶段护甲 ≥ 3 觉醒并获得夺荆）、夺荆（使用【杀】指定目标时可失 1 护甲，无视防具、获得其一张手牌、本阶段【杀】次数上限 +1）。
- 界荀攸【奇策】改为“将所有手牌当任意一张普通锦囊牌使用”，与族荀攸共用虚拟锦囊结算（含群体锦囊）。
- 族陈泰【动虚】改为响应时机：需要使用【闪】时或【杀】被抵消后发动，执行当前阳/阴形态后视为使用【闪】/令此【杀】依然造成伤害；旧的出牌阶段主动实现（`handleDongxu` / `chentai_zu_dongxu_choice` / `dongxuPhaseKey`）已删除，技能定义改为被动。
- AI：克己在觉醒前叠护甲（体力≥3 走失血项，否则弃废牌）；领戍在未受伤时把非基本牌当【杀】/【桃】；领戍出闪窗口、动虚出闪与穿透、夺荆、顽抗结算均在 AI 选项/响应分支里接管；阶段键统一走 `currentPhaseKey`。
- 验证：`_checks-skills-4.ts` 新增克己/渡江/护甲手牌上限、领戍①②、顽抗濒死、界荀攸奇策等 15 项检查；`_checks-skills-3.ts` 的动虚用例改为响应时机并通过；`npx tsc -b`、`npm run check`、`npm run selfplay:bug`（50 局 0 失败）、`npm run selfplay:review`（无失败）通过。
- 乱斗池 248 → 250；README、流派表、定位表同步。

### 2026-11-19 归类整理：伏完-竞定义移入乱斗版段

`fuwan_jing` 的武将定义原写在「平衡版（40 个）」段，虽然池名单一直把它放在乱斗池（`BRAWL_POOL_IDS` 用 `fuwan_jing`，`BALANCE_POOL_IDS` / `BALANCE_EXT_POOL_IDS` 用 `fuwan`），但按源码分区看像平衡版武将。现将定义移到乱斗版「菜刀 / 强中」段、替换原占位注释，池名单与技能实现均未改动。

验证：`npx tsc --noEmit`、`_checks-core.ts`、`_checks-skills-2.ts`、`_archetypes-check.ts`、`_checks-pointpick.ts` 通过。

### 2026-11-16 乱斗池扩充：陆凯 / 郤正

新增两名武将、4 个技能（乱斗池 +2，共 248；`BRAWL_POOL_IDS` 与 README / audit 清单同步）。势力：陆凯吴、郤正蜀；体力 3/3，均为男将，暂无原画，界面回退到首字占位。两将均为主动 + 锁定/被动组合，未引入新状态机，只新增少量状态位与响应处理器。

- 陆凯（`lukai`，3 血男吴）：
  - 玄注：转换技，每回合限一次（按 `turnSerial` 记 `xuanzhuTurn`），先把一张手牌或装备区的牌置于武将牌上（复用 `generalPile`，“玄注”牌在界面显示为“玄”），再按当前形态选择视为使用的牌：阳 = 杀/火杀/雷杀/桃/酒，阴 = 无中生有/决斗/过河拆桥/顺手牵羊/火攻/借刀杀人（排除【无懈可击】、群体锦囊与铁索连环，符合“仅指定唯一目标”）。视为使用的牌走 `dispatchCardUse` / `executeVirtualTrick` 的完整结算（距离、防具、闪、无懈都不特殊处理）；结算结束后由 autoExecute 收尾：置入的牌不是装备牌则弃一张牌，是装备牌则移去所有“玄注”并摸等量的牌。另可在响应窗口发动：需要出【闪】（杀 / 万箭齐发）、出【杀】（决斗 / 南蛮入侵）或濒死求【桃】时，阳形态可以置一张牌视为使用对应的基本牌（`applyXuanzhuResponse`，与活墨共用同一套响应分支），阴形态没有响应时机；这使玄注在他人的回合里同样可用，并按 `turnSerial` 计入“每回合限一次”。界面激活时已经选好的牌直接结算，不再二次询问；形态在选定牌名后翻转（[game-actions.ts:31092](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31092)）。
  - 謇谔：锁定技。①陆凯对其他角色使用的牌在 `dispatchCardUse` 成功派发后，给每个目标写 `jianEBlockNegateThisTurn` 与本张牌 id；出【闪】/【无懈可击】的入口（`handleDodgeResponse`、`AOE_DODGE`、`handleNegateRespondImpl`）统一拒绝，正在结算的这张牌本身按 id 豁免（[game-actions.ts:24221](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L24221)）。②陆凯成功出【闪】或【无懈可击】后置 `jianEImmuneThisTurn`：杀的目标校验、锦囊目标校验、群体锦囊的 `aoeExclude`、虚拟杀候选表都会跳过它。两个标记都按“本回合”在 `runTurnStart` 对全体清零；群体锦囊的目标由 `handleTrickCard` 展开，謇谔①与耽意在那一层对展开后的名单补记一次。
- 郤正（`xizheng`，3 血男蜀）：
  - 耽意：`dispatchCardUse` 成功后把本张牌的目标集与 `danyiLastTargets` 求交，交集数 X>0 时询问是否摸 X 张；目标为空或使用失败都不记入“上一张牌”（[game-actions.ts:31333](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31333)）。
  - 文灿：出牌阶段限一次，先选至多两名体力值互不相同的其他角色（校验交给响应处理器，非法选择不会吃掉询问），再按座次逐个询问：弃两张花色不同的牌（校验花色），或令郤正本回合对其使用牌无距离与次数限制。豁免与新写的 `wenkanNoLimit` 并进“立牧”同一套判断，覆盖【杀】的次数/距离、【顺手牵羊】与【兵粮寸断】的距离限制；界面已选好的角色直接开始逐个询问（[game-actions.ts:31357](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31357)）。
- 界面：玄注加入主动技面板（选 1 张手牌 → 选视为使用的牌 → 【杀】或锦囊再选目标），文灿允许一次点选两名角色；武将牌上的“玄注”并入通用牌堆徽标，标签为“玄”（[GamePage.tsx:449](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L449)、[GamePage.tsx:715](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L715)）。
- AI：耽意自动确认；玄注在手里有 2 张以上牌且有敌人时发动，弃牌挑保留价值最低的一张，牌名按“杀 > 决斗/顺手/过拆/火攻 > 无中/借刀 > 桃/酒”的优先级选择；文灿选两名体力值不同的敌人，被点名时手牌富余（手牌数 ≥ 体力 + 2）就弃牌、否则放行；没有【闪】时改用手牌最没用的那张发动玄注阳形态换【闪】；謇谔①生效的目标不再尝试出闪/无懈，謇谔②的角色不再进入 AI 的杀与锦囊目标候选（[local-ai.ts:6144](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L6144)、[local-ai.ts:784](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L784)）。
- 验证：`_checks.ts` 新增 41 项检查（玄注阳/阴形态、装备牌收尾摸牌、每回合限一次；耽意相同目标摸牌；文灿多选校验、弃牌与放行两条分支；謇谔①②的正反例；玄注响应窗口的【闪】/【桃】/决斗【杀】与“阴形态不能再响应”；另加三段 AI 自动应答冒烟）。`npx tsc -b`、`npm run check`、`check:regression`、`check:selfplay:fast` 均通过。界面改动未逐项做浏览器交互验证。

### 2026-11-16 乱斗池扩充：秦朗 / 谋蒋干 / 蒋干 / 赵俨-竞 / 赵俨 / 彭羕

新增六名武将、12 个技能（乱斗池 +6，共 246；`BRAWL_POOL_IDS` 与 README 同步；原画 `qinlang.png` / `jianggan_mou.png` / `jianggan.jpg` / `zhaoyan_jing.png` / `zhaoyan.png` / `pengyang.png` 已登记到 `generalImages.ts`）。势力：秦朗魏、谋蒋干魏、蒋干魏、赵俨-竞魏、赵俨魏、彭羕蜀；体力 3/3/3/3/4/3。六将各自使用独立基础 id（`zhaoyan_jing` 与 `zhaoyan` 不共用实现）；拼点统一走引擎现有拼点流程，不引入“迸点”别名。

- 秦朗（`qinlang`，3 血男魏）：
  - 贤膺：准备阶段或受伤后摸两张并弃任意张，本轮已用过的弃牌张数不能重复；弃牌牌名均相同时记入 `xianyingEndCards`，回合结束时依次询问是否视为使用（[game-actions.ts:39107](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L39107)、[game-actions.ts:39121](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L39121)、[game-actions.ts:39339](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L39339)）。
- 谋蒋干（`jianggan_mou`，3 血男魏）：
  - 明访：①回合开始令一名其他角色展示一张手牌，该牌仍在其手牌中时其受到的伤害 +1（伤害入口统一检查 `mingfangCardIds`）；②出牌阶段开始拼点，赢则造成 1 点伤害并标记本回合结束阶段可再次拼点，没赢摸一张并与对方横置（[game-actions.ts:25188](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L25188)、[game-actions.ts:25209](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L25209)、[game-actions.ts:4346](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L4346)）。
  - 急辩：拼点参与者可摸至多三张，令本次拼点牌点数减摸牌数；双方分别记录 `jibianReduceInitiator` / `jibianReduceOpponent`（[game-actions.ts:25346](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L25346)）。
- 蒋干（`jianggan`，3 血男魏）：
  - 伪诚：交给其他角色手牌后，或手牌被其他角色获得后，若手牌数小于体力值可摸一张；两条路径均从 `askSkill` 询问（[game-actions.ts:2615](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L2615)）。
  - 盗书：出牌阶段限一次，选择一种花色后获得其他角色一张手牌；花色相同造成 1 点伤害并清除本阶段限制，不同则交给其一张其他花色的手牌（无其他花色时展示所有手牌）（[game-actions.ts:38502](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L38502)）。
- 赵俨-竞（`zhaoyan_jing`，3 血男魏）：
  - 抚宁：使用一张牌时可摸两张并弃 X 张（X 为本回合发动次数），弃牌数按当前次数强制校验（[game-actions.ts:38624](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L38624)）。
  - 秉纪：出牌阶段每种花色限一次，手牌花色全同时展示并视为对一名其他角色使用【桃】或无次数限制的【杀】；按花色记录 `bingjiSuits`（[game-actions.ts:38691](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L38691)）。
- 赵俨（`zhaoyan`，4 血男魏）：
  - 同协：出牌阶段开始时令自己与至多两名其他角色获得“协”，手牌唯一最少者摸一张；①“协”角色仅指定唯一目标的【杀】结算后，其他“协”角色可依次跟进无距离【杀】；②“协”角色受到伤害时，本回合未失去过体力的一名其他“协”角色可失去 1 点体力防止之（[game-actions.ts:38817](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L38817)、[game-actions.ts:38898](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L38898)、[game-actions.ts:39015](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L39015)）。
- 彭羕（`pengyang`，3 血男蜀）：
  - 嚣翻：出牌阶段主动发动，或按需使用牌时观看牌堆底的 X+1 张牌（X 为本回合使用过牌的类别数）并使用其中一张；此牌结算结束后依次弃置判定区 / 装备区 / 手牌前 X 项。响应侧同样可用：杀/万箭取【闪】，决斗/南蛮/借刀/乱武/挑衅取【杀】，濒死取【桃】（自己濒死时含【酒】）；选中牌会临时入手并交回原响应流程结算，失败放回牌堆底（[game-actions.ts:39649](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L39649)、[game-actions.ts:39736](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L39736)）。无懈可击因侻失①锁定禁用；判定改判属于“打出牌”而非“使用牌”，未接入。修复牌堆底方向：查看由 `state.deck.slice(0)` 改为 `slice(-viewCount)`，失败恢复由 `unshift` 改为 `push`，与寸目、置底约定一致（[game-actions.ts:39868](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L39868)）。
  - 侻失：锁定技。①无懈窗口与 `canPlayAsNegate` 拒绝彭羕使用【无懈可击】；②字母点数牌无效并摸一张，随后 `tuishiBuff` 使下一张无距离与次数限制；③同回合第三次伤害牌未造成伤害后本回合禁用嚣翻（[game-actions.ts:574](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L574)、[game-actions.ts:39526](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L39526)）。
  - 寸目：摸牌统一改为从牌堆底，与许攸共用 `drawForGeneral` 分支（[game-actions.ts:3143](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L3143)）。
- 界面：秉纪 / 盗书 / 嚣翻加入主动技面板（[GamePage.tsx:529](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L529)）；嚣翻按钮同时接入【闪】/【杀】/【桃】/借刀四个响应面板，失效回合隐藏（[GamePage.tsx:3087](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L3087)、[GamePage.tsx:3981](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L3981)、[GamePage.tsx:4679](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L4679)、[GamePage.tsx:4764](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L4764)）；无懈窗口过滤持有侻失的角色（[GamePage.tsx:2357](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L2357)）；同协在出牌阶段开始自动询问，无需按钮。
- AI：贤膺 / 伪诚 / 同协（含伤害防止）自动确认；抚宁前两次发动；急辩按手牌最大点数选择摸 1/2/3；明访选展示者与拼点对象；盗书按已亮出手牌的花色分布选花色；同协跟进【杀】不指向队友；秉纪优先杀敌、无敌人则治疗受伤队友；嚣翻 X≤1 时从牌堆底挑价值最高的可用牌，响应侧在无手牌【闪】/【杀】或自己濒死时自动改走嚣翻并在候选中选保留价值最低的一张（[local-ai.ts:325](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L325)、[local-ai.ts:1287](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L1287)、[local-ai.ts:1395](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L1395)、[local-ai.ts:1438](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L1438)、[local-ai.ts:4211](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L4211)、[local-ai.ts:8353](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L8353)）。出牌阶段候选新增盗书、秉纪、嚣翻（[local-ai.ts:1492](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L1492)、[local-ai.ts:3911](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L3911)、[local-ai.ts:8258](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L8258)、[local-ai.ts:7306](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L7306)）。
- 验证：`_checks.ts` 本次未改动（沿用外部编辑版本），改用临时冒烟脚本覆盖侻失①/② + 寸目、嚣翻主动使用（含牌堆底修复）、嚣翻响应（杀→闪、南蛮→杀、濒死→桃、借刀→杀、挑衅→杀、AI 自动响应）、盗书、秉纪，验证后删除；`npx tsc --noEmit`、`npm run check`、`check:regression`、`check:selfplay:fast`（20 局 0 失败 0 拒绝）均通过。界面改动未逐项做浏览器交互验证。

### 2026-11-16 乱斗池扩充：周处 / 羊祜 / 界曹植 / 势田丰 / 杜预

新增五名武将（乱斗池 +5，共 246；README 已同步）。势力：周处吴、羊祜魏、界曹植魏、势田丰群、杜预魏；用户文本中的“☆卫成”按确认实现为【卫戍】。五名武将原画均已登记到 `generalImages.ts`。

- 周处（`zhouchu`，4 血男吴）：
  - 善断：锁定技。①回合外受伤后，可选数值中最小的一个 +1（至多 9）；②摸牌/出牌/弃牌阶段开始时，从本回合未选择过的数值中强制分配，出牌阶段依次分配攻击范围基数与【杀】次数上限。每次进入本回合首个阶段时快照上一轮数值并重置可选池；阶段询问带 `mandatory`，缺省时取第一个数值继续，避免阶段停住（[game-actions.ts:31257](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31257)、[game-actions.ts:31307](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31307)）。
  - 义烈：每种基本牌每轮限一次，将两张同色手牌当所需基本牌使用/打出。主动使用先选牌名再走虚拟【杀】/回复/酒；响应时按当前所需基本牌注入一张虚拟牌并交回原有响应流程（[game-actions.ts:31364](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31364)、[game-actions.ts:31463](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31463)）。
- 羊祜（`yanghu`，3 血男魏）：
  - 怀远：开局以初始手牌 id 记录“绥”（[local-match.ts:203](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-match.ts#L203)），用牌区差集检测失去并令一名角色三选一；死亡时可把累计的手牌上限/攻击范围加值交给一名其他角色（[game-actions.ts:31527](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31527)、[game-actions.ts:31542](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31542)）。
  - 崇信：出牌阶段限一次，令一名有手牌的其他角色与自己各重铸一张牌；重铸统一走 `recastYanghuCard`（[game-actions.ts:31572](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31572)）。
  - 德彰：准备阶段若没有“绥”则减 1 点体力上限并获得【卫戍】（[turn-manager.ts:844](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L844)）。
  - 卫戍：锁定技。①自己摸牌阶段外、非因此技能摸牌后，令一名角色摸一张；②自己弃牌阶段外弃牌后，弃置一名其他角色一张牌。①会标记自身摸出的牌，避免递归（[game-actions.ts:31613](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31613)、[game-actions.ts:31642](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31642)）。
- 界曹植（`caozhi_jie`，3 血男魏）：
  - 落英：其他角色的牌因判定或弃置进入弃牌堆后可获得；同一批牌在询问中不重复入队，改判替换牌会撤回对应询问（[game-actions.ts:31676](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31676)）。
  - 酒诗：①濒死需【酒】时正面朝上可翻面视为使用【酒】；②背面朝上受到伤害且受伤时也背面朝上，可翻面；③成章后任意翻面均从牌堆随机获得一张锦囊牌（由 `flipGeneral` 统一触发）。成章前②翻面仍按旧文本摸锦囊，成章后不再重复（[game-actions.ts:31719](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31719)、[game-actions.ts:31746](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31746)、[game-actions.ts:25039](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L25039)）。
  - 成章：准备阶段造成与受到的伤害值之和≥7，回复 1 点体力、摸一张并修改【酒诗】（[turn-manager.ts:855](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L855)）。
- 势田丰（`tianfeng_shi`，3 血男群）：
  - 刚鲠：出牌阶段限一次，将至少两张手牌交给一名其他角色；回合结束时比较其手牌数，为全场最多则自己摸一张，否则弃置其区域里一张牌（[game-actions.ts:31765](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31765)、[turn-manager.ts:4072](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L4072)）。
  - 死谏：每回合限两次，失去最后一张手牌后或进入濒死时可选项 1/2；濒死外可背水同时执行两项并失去 X 点体力（X 含本次）（[game-actions.ts:31799](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31799)、[game-actions.ts:12633](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L12633)）。
- 杜预（`duyu`，4 血男魏）：
  - 三陈：出牌阶段限一次，令一名角色摸三弃三；类别均不同则其摸一张、本阶段次数上限 +1 且本阶段不能再选择该角色（[game-actions.ts:31874](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31874)、[game-actions.ts:20120](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L20120)）。
  - 昭讨：准备阶段累计发动三陈≥3 次，减 1 点体力上限并获得【破竹】（[turn-manager.ts:866](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L866)）。
  - 破竹：出牌阶段弃一张手牌并展示目标一张手牌，花色不同造成 1 点伤害；未造成伤害则本回合失效（[game-actions.ts:31913](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L31913)）。
- AI：善断/怀远/死谏补充选项决策；义烈支持主动与响应两条路径（同色低价值牌配对）；崇信、刚鲠、三陈、破竹接入出牌阶段评估；卫戍锁定目标缺失时兜底 `candidates[0]`，死谏不主动背水（[local-ai.ts:823](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L823)、[local-ai.ts:7073](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L7073)、[local-ai.ts:8494](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L8494)、[local-ai.ts:3777](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L3777)）。
- 界面：义烈/崇信/刚鲠/三陈/破竹加入主动技面板与选牌上限；义烈的【杀】选项在校验合法目标后才可点；【闪】/【杀】/濒死响应面板新增义烈按钮（[GamePage.tsx:507](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L507)、[GamePage.tsx:1154](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L1154)、[GamePage.tsx:3074](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L3074)、[GamePage.tsx:4650](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L4650)）。
- 断言：`_checks.ts` 新增 [周处：善断 / 义烈]、[羊祜：怀远 / 崇信 / 德彰 / 卫戍]、[界曹植：落英 / 酒诗 / 成章]、[势田丰：刚鲠 / 死谏]、[杜预：三陈 / 昭讨 / 破竹] 五组共 57 条；`npm run check`、`check:regression`、`check:selfplay:fast`（20 局 0 失败 0 拒绝）与 `npm run build` 均通过；`audit:inventory` 中五名武将 zeroImpl 0、声明冲突 0。界面改动未逐项做浏览器交互验证。

### 2026-11-16 乱斗池扩充：星董卓 / 谋戏志才 / 周不疑

新增三名武将（乱斗池 +3，共 240；README 的 240 将同步）。定位：星董卓 `tank`、谋戏志才 `support`、周不疑 `control`；三名武将原画已登记到 `generalImages.ts`。

- 星董卓（`dongzhuo_xing`，5/3 男群）：
  - 雄进：每轮各限一次。①自己出牌阶段开始时摸 X 张牌（X 为已损失体力值，1–3），本回合弃牌阶段开始时弃置所有非基本牌；②其他角色出牌阶段开始时可令其摸 X 张牌，其本回合弃牌阶段开始时弃置所有基本牌（[game-actions.ts:36574](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L36574)、[turn-manager.ts:1665](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L1665)）。
  - 镇边：锁定技，手牌上限等于体力上限；不因使用进入弃牌堆的牌记录花色，四种花色齐备且体力上限小于 8 时清除记录并加 1 点体力上限（[game-state.ts:665](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-state.ts#L665)、[game-actions.ts:36547](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L36547)）。
  - 暴袭：每轮各限一次。①一次性至少两张基本牌进入弃牌堆后，可减 1 点体力上限，将一张手牌当【决斗】使用；②至少两张非基本牌进入弃牌堆后，减 1 点体力上限，将一张手牌当无次数限制的【杀】使用（[game-actions.ts:36660](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L36660)）。
- 谋戏志才（`xizhicai_mou`，3 血男魏）：
  - 薪传：自己使用的锦囊牌进入弃牌堆后，可令一名角色依次摸 X 张并依次弃置 X 张（X 为本回合弃牌堆缺失的花色数）；其手牌数变为等于体力值时，由下家继续剩余流程（[game-actions.ts:36762](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L36762)）。
  - 金烬：出牌阶段，可移出本回合弃牌堆中任意张不同花色的牌并失去本技能，视为使用一张普通锦囊；下次受到伤害的回合结束时，令一名角色获得移出的牌与本技能。失去/获得走 `lostSkills` / `acquiredSkills`，主动技面板同步过滤（[game-actions.ts:37102](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L37102)、[GamePage.tsx:3622](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L3622)）。
- 周不疑（`zhoubuyi`，3 血男魏）：
  - 十计：一名角色的结束阶段若其本回合未造成伤害，可声明一种普通锦囊牌名（无目标与默认目标为自己的牌除外，每种牌名每轮限一次），然后其将一张牌当该牌使用且不能指定自己（[game-actions.ts:37217](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L37217)）。
  - 四论：准备阶段或受到伤害后，摸四张牌，然后依次四次将一张牌置于场上、牌堆顶或牌堆底；装备区牌数因此变化的角色复原武将牌（[game-actions.ts:37317](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L37317)、[turn-manager.ts:1162](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L1162)）。
- AI：四论默认确认并优先置于场上（否则沉底）；十计优先声明伤害类锦囊；金烬归还优先自己，虚拟锦囊按牌名区分敌人/队友；四论装备给己方、延时锦囊给敌人（[local-ai.ts:2456](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L2456)）。
- 断言：`_checks.ts` 新增定义/定位、雄进①②、镇边（手牌上限/集齐花色）、暴袭、薪传、金烬（移出/归还）、十计（声明/每轮限一次）、四论（摸四/放置）共 36 条；`_legal-check.ts` 补 21 个响应路由与金烬主动技探针。

### 2026-11-16 乱斗池扩充：张翼-竞 / 闪张辽 / 闪张郃 / 成济 / 杨艳 / 钟琰

新增六名武将、12 个技能，均已收录进洛书池（`BRAWL_POOL_IDS` 与 README 当前均为 232 条）。原画 `zhangyi-jing.png` / `zhangliao_shan.png` / `zhanghe_shan.png` / `chengji.jpg` / `yangyan.png` / `zhongyan.png` 已登记到 `generalImages.ts`；杨艳、钟琰原属晋，按项目现有势力登记为魏。

- 张翼-竞（`zhangyi_jing`，4 血男蜀）：
  - 殿军：回合结束时自伤 1 点并执行额外出牌阶段（[turn-manager.ts:3967](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L3967)）。自伤的可选响应（如亢锐）会打断收尾，先用 `dianjunPending` 记下，队列清空后由 `continueEndPhase` 补上额外出牌阶段。
  - 亢锐：角色于自己回合首次受伤后询问，摸一张并令其回复 1 点或下次伤害 +1；任一选项都会挂 `kangruiWatch`，其本回合造成伤害时手牌上限为 0，加伤选项同时把该次伤害 +1（[game-actions.ts:2180](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L2180)、[game-actions.ts:4296](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L4296)）。
- 闪张辽（`shanzhangliao`，4 血男群）：
  - 开局强制二选一：群（整兵）或魏（突围），写入 `kingdomOverride`（`shanzhangliao_kingdom`）。
  - 整兵：出牌阶段限三次重铸一张牌；【杀】手牌上限 +1、【闪】摸一张、【桃】/【酒】记 `zhengbinExtraPhase`，三个选项齐备后变更为魏（[game-actions.ts:30478](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L30478)）。
  - 突围：魏势力技，出牌阶段开始时可获得攻击范围内任意名有牌角色各一张牌（多选目标），回合结束时其中未受伤的角色各获得其一张手牌（[turn-manager.ts:3985](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L3985)）。
- 闪张郃（`shanzhanghe`，4 血男群）：
  - 穷途：每回合限一次，在无懈窗口视为使用【无懈可击】并摸一张；生效则把被响应牌置于武将牌上，被反制则势力变更为魏并取回武将牌上的所有牌。
  - 先著：魏势力技，出牌阶段每个类型限一次，弃一张非伤害牌视为使用无次数限制的【杀】；造成伤害后可再使用本次弃置的牌。
- 成济（`chengji`，4 血男魏）：
  - 透髓：任意张手牌置于牌堆底，视为使用需等量张【闪】抵消的【杀】（`requiredDodges`）。
  - 畜鸣：锁定技，非实体牌造成的伤害 +1；实体牌伤害则于当前回合结束时令来源将该牌当【借刀杀人】或【过河拆桥】对成济使用。
- 杨艳（`yangyan`，3 血女魏）：
  - 选备：出牌阶段限一次，令一名其他角色将其区域内一张牌当无距离限制的【杀】对杨艳使用；未造成伤害摸一张，否则摸两张。
  - 娴婉：未横置时以横置武将牌代替【闪】，横置时以重置代替【杀】。
- 钟琰（`zhongyan`，3 血女魏）：
  - 博览：出牌阶段开始时询问当前回合角色；同意后非钟琰一方失去 1 点体力，钟琰从技能池随机三选一授予其本阶段使用（`acquiredSkills` + `bolanGranted`，阶段结束时收回）。
  - 仪法：锁定技，其他角色使用【杀】（两处指定目标流程）或黑色普通锦囊指定钟琰为目标后，其本回合手牌上限 -1（[game-actions.ts:6961](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L6961)、[game-actions.ts:8106](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L8106)）。
- AI：新增整兵、突围、透髓、先著、选备、博览、亢锐、畜鸣、娴婉与先著复用的决策分支；突围只拿敌人，仪法/殿军等锁定效果无额外询问。
- 界面：透髓解除手牌选择上限；娴婉在【闪】/【杀】响应面板给出按钮；选备的选牌面板改用专属标题；势力技在不符条件时显示禁用原因。
- 断言：`_checks.ts` 新增 [张翼-竞：殿军]、[张翼-竞：亢锐]、[闪张辽：势力选择 / 整兵]、[闪张辽：突围] 四组，覆盖殿军被打断后的续接、亢锐回复/加伤两条路径的手牌上限归零、整兵三选项与势力变更、突围多选与回合结束返牌；`npx tsc -b` 0 错误，全量引擎检查通过；`audit:inventory` 零实现技能 0、重复定义冲突 0。界面改动未能在内嵌浏览器中交互验证（操作超时），已通过类型检查与生产构建。

### 2026-11-16 乱斗池扩充：陈珪 / 谋沮授 / 承许攸；武将起始体力/护甲通用化

新增三名武将（乱斗池 +3，共 232；README 同步）。定位：陈珪 `card`、谋沮授 `support`、承许攸 `burst`；原画 `chengui.png` / `jushou_mou.png` / `xuyou_mou.jpeg` 登记到 `generalImages.ts`。

- 起始体力/护甲通用化：`GeneralDefinition` 新增可选 `startingHp` / `startingArmor`，建局统一走 `createGeneralInstance` 应用；`local-match`、斗地主、欢乐成双原先各自的“开局失血/加护甲”钩子删除。
- 界孙坚（`sunjian_jie`）：5/4，移除【英魂】“游戏开始时，你失去1点体力”。
- 界沮授（`jushou_jie`）：3/2 且开局 3 护甲，移除【矢北】“游戏开始时，你失去1点体力，获得3点护甲”。
- 神甘宁（`ganning_shen`）：6/3，移除【魄袭】“游戏开始时，你失去3点体力”（后续 2026-11-12 条目记录的是当时实现）。
- 陈珪（`chengui`，3 血男群）：营图、从势。
  - 营图：距离 1 的其他角色于摸牌阶段外获得牌后，每回合限一次，获得其一张牌，再交给自己的上家/下家一张牌；若交出的是装备牌，接收者使用之。
  - 从势：锁定技，一名角色使用装备牌结算结束后，若其装备区牌数为全场最多（含并列），陈珪摸一张牌。
- 谋沮授（`jushou_mou`，3 血男群）：佐军、暮往。
  - 佐军：出牌阶段限一次，令一名角色摸三张牌，然后其选择：1. 这些牌直到其下个回合结束不能使用且不计入手牌上限；2. 失去 1 点体力，摸一张牌并使用此次摸到的四张牌（无次数限制），然后弃置未使用的牌。
  - 暮往：锁定技，基本牌/普通锦囊每回合首次进入弃牌堆后，随机收回其中一张；本回合下一次失去此牌后弃置一张牌。
- 承许攸（`xuyou_cheng`，3 血男魏）：离叛、轻袭、烬灭。
  - 离叛：回合结束时，可变更势力，摸 X 张牌并执行一个额外的出牌阶段（X 为变更后同势力其他角色数）；该阶段结束时，所有同势力角色依次可将一张牌当【决斗】对其使用。
  - 轻袭：群势力技，出牌阶段对每名角色限一次，弃手牌至与一名手牌数小于你的角色相同，视为对其使用无次数距离限制的刺【杀】。
  - 烬灭：魏势力技，出牌阶段限一次，视为对一名手牌数大于你的角色使用无次数距离限制的火【杀】；此牌造成伤害后，将其手牌弃至与你相同。
- 刺【杀】（新增通用牌标记）：被【闪】抵消后，目标须弃一张手牌，否则仍受伤害；轻袭以虚拟牌实现，另 `stab` 标记供后续技能复用。
- 断言：`_checks.ts` 新增起始体力/护甲、三名武将定义与乱斗池、从势、佐军（标记/手牌上限/限一次）、离叛（变更势力摸牌/额外阶段/反噬）共 13 条；`_legal-check.ts` 补三名主动技与 9 个响应路由；`npx tsc --noEmit` 0 错误，`npm run check` 全部通过。

### 2026-11-15 AI 李肃【巧言】免伤、行动单元选择面板裁切

本批来自作者按随机种子 `3727365513`（`mmwhwhvgs-1pn6dmx.a25` / `.a56`）反馈，未改动任何技能实现与文本。

- AI 李肃：【巧言】在回合外且武将牌上无“珠”时受伤会被锁定技防止，此时放弃响应比交牌划算。新增 `qiaoyanWillPrevent`（[local-ai.ts:82](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L82)），在【杀】/【闪】响应分支（南蛮、万箭、决斗、借刀等）直接选择放弃并留下手牌，回合内可用于【献珠】的虚拟【杀】（[local-ai.ts:1169](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L1169)、[local-ai.ts:1291](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L1291)）。有“珠”时仍照常出【杀】，避免把珠交给来源。
- 行动单元选择面板无按钮：`.game-center.ask-overlay` 因 `transform` 成为包含块，其内部 `position: fixed/absolute` 的 `.action-unit-choice` 不贡献高度，浮层高度为 0 且 `overflow-y: auto` 把按钮裁掉，只剩行动栏的引导文字；窄屏下百分比 `max-height` 还会归零。现让面板在浮层内回到文档流（`position: static`）参与布局（[GamePage.css:2433](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.css#L2433)）。
- 断言：新增 2 条 AI 断言——回合外无珠时南蛮不交【杀】（受伤被防止、获得 1 珠）、有珠时交【杀】抵挡（[_checks.ts:1357](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L1357)）。`npx tsc -b` 0 错误，`npm run check --workspace=client` 全部通过；面板结构在浏览器中确认可点击并正常推进回合（内嵌浏览器视口为 0×0，仅做了 DOM 结构验证）。

### 2026-11-15 崔琰【雅俊】改版、谋溃弃牌自选、斗地主座次、补牌/过牌

- 雅俊（`cuiyan_yajun`）：文本统一为“①摸牌阶段，你多摸一张牌；②出牌阶段开始时，你可以与一名其他角色拼点，若你赢，你可以将其中一张拼点牌置于牌堆顶；若你没赢，你本回合的手牌上限-1。”
  - 实现口径：出牌阶段开始时的询问只看手牌与可拼点目标，不再要求“本回合获得过牌”（[turn-manager.ts:1754](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L1754)）；拼点可从全部手牌中选择，删除原先“只能用本回合获得的牌”的校验（[game-actions.ts:30314](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L30314)）。AI 在手里至少 2 张时同意拼点。①的摸牌阶段多摸一张不变。
- 谋溃弃牌改为玩家自选：
  - 经典伏完：两项都选且【杀】被【闪】抵消时，目标弃置伏完一张牌，原先按价值自动弃；现改为 `TRICK_TARGET_CARD_PICK` 询问，由目标选择手牌/装备区（[game-actions.ts:23754](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L23754)）。
  - 伏完-竞：此牌未造成伤害时的自罚弃牌（摸一 / 都选模式）改为 `SKILL_PICK_CARD`，候选为全部手牌与装备，由伏完自己选择（[game-actions.ts:14458](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L14458)）。
- 斗地主座次：地主在下方时，对手行改为从右到左显示 [二号位农民, 一号位农民]，使首先行动的一号位农民位于右上方（[GamePage.tsx:962](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L962)）。
- 赛后统计把原“补牌”拆为“补牌 / 过牌”：
  - 补牌：交给队友的牌（同阵营手牌/装备转移），或当前回合的队友技能令其从牌堆获得的牌（[shared/src/index.ts:1305](file:///C:/Users/ASUS/MyProjects/SGSOffline/shared/src/index.ts#L1305)）。
  - 过牌：自身因技能从牌堆获得的牌。摸牌阶段保底 2 张（`base`）与无中生有/五谷丰登等牌本身效果获得的牌（`cause: 'card'`）不计入（[turn-manager.ts:1233](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L1233)、[game-actions.ts:418](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L418)）。
  - 实现口径：`drawCards` 记录牌 id，手牌归属差集在 `noteGainedHandCards` 统一结算（[game-actions.ts:2426](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L2426)）；旧存档的 `draws` 字段迁移为 0。
- 断言：`_checks.ts` 更新谋溃-竞延时锦囊自罚选牌，新增经典谋溃被抵消后由目标选牌、以及补牌/过牌 6 项；`npx tsc -b` 0 错误，`npm run check --workspace=client` 全部通过。

### 2026-11-15 文聘-竞镇卫 id 分离、缓释日志与同名技能文本统一

- 文聘-竞（`wenpin_jing`）：镇卫技能 id 由 `wenpin_zhenwei_jing` 改为 `wenpin_jing_zhenwei`，并登记到 `SEPARATE_BASE_SKILL_IDS`，不参与 `_jie/_jing_` 归一。原 id 与普通文聘的转移镇卫 `wenpin_zhenwei` 只差结尾形态段，距离管线又按基 id 查询，导致光环挂在普通文聘身上、竞版反而没有。改名并独立基 id 后：普通文聘保留转移/无效，竞版只提供距离光环。
- 缓释（`zhugejin_huanshi` / `zhugejin_jing_huanshi`）：`judgeInterveneSkillName` 补 `缓释` 分支，判定日志不再写成“鬼道”；机制不变。
- 无双（`lvbu_wushuang`）：吕布、界吕布同机制，界吕布文本改为与吕布一致；不拆 id，实现不变。
- 奇袭（`ganning_qixi`）：甘宁、界甘宁、甘宁-竞同机制，甘宁-竞文本改为与甘宁一致；不拆 id，实现不变。
- 龙胆（`zhaoyun_longdan`）：赵云-竞、SP 赵云同机制，SP 赵云文本改为与赵云-竞一致；不拆 id，实现不变。
- 检查：`_checks.ts` 新增 6 条同名变体定义一致性断言；`npm run audit:inventory` 的同 id 重复定义冲突由 3 组降为 0。

### 2026-11-14 乱斗池扩充：神孙权

新增神孙权（乱斗池 +1，共 223；`BRAWL_POOL_IDS` 与 README 的池规模同步校正为实际条目数）。定位表登记 `sunquan_shen: 'card'`；原画（png）登记到 `generalImages.ts`。☆圣质 / ☆权道 / ☆持纲不是原生技能，定义放在 `GRANTED_SKILL_DEFS`，不进入选将技能栏。

- 神孙权（`sunquan_shen`，4 血男吴）：驭衡、帝力。
  - 驭衡（锁定，回合开始时）：你弃置任意张花色不同的牌，从技能池中随机抽取并获得等量个技能，然后本回合结束时，你失去这些技能，摸失去的技能数张牌。
  - 实现口径：`turn-manager.runTurnStart` 在准备阶段技能区压 `SKILL_PICK_CARD`（`sunquan_shen_yuheng`，`mode: 'discard'`，候选为全部手牌、`count` 为手牌数，放弃即弃 0 张）。处理器 `pickSunquanShenYuheng` 按选择顺序去重花色（同花色只有第一张有效），逐张 `removeCardFromHandOrEquip` 后从 `YUHENG_SKILL_POOL`（15 个，按需求给出顺序）随机抽取等量技能，排除当前实际拥有的技能；获得的 id 同时写入 `acquiredSkills` 与 `yuhengSkills`。`advanceAfterTurn` 末尾由 `expireYuheng` 移除仍在 `acquiredSkills` 里的 `yuhengSkills` 并按实际移除数摸牌——已被帝力提前失去的临时技能不重复计数。
  - 简化说明：随机抽取不询问、不受「技能栏上限」限制；驭衡询问排在准备阶段其它技能之后、`runTurnStart` 返回之前。
  - 帝力（觉醒，回合开始时）：当你的技能数大于体力上限时，你减 1 点体力上限，失去任意个其他技能并获得技能「圣质」「权道」「持纲」中的前等量个。
  - 实现口径：驭衡结算后（以及任何时刻可由 `maybeSunquanShenDianli` 判定）若 `技能数 > maxHp` 且未觉醒，压 `SKILL_ACTIVATE_CONFIRM`（`sunquan_shen_dianli`），`options` 为 `dianli_1..dianli_k`（k = min(3, 可失去技能数)）与 `dianli_0`；`dianliLoseCandidates` 记录候选。确认处理器 `confirmSunquanShenDianli` 先减 `maxHp`（下限 1）并夹紧当前体力，再按「驭衡临时技能 → 其他已获得技能 → 原生技能」的顺序自动选择要失去的技能：原生技能写入 `lostSkills`，已获得技能直接从 `acquiredSkills` 移除（不写入 `lostSkills`，避免影响后续驭衡再次获得），最后按失去数取「圣质/权道/持纲」前缀。
  - 简化说明：「失去任意个其他技能」具体失去哪些由引擎按上述优先级自动决定，玩家只选失去的个数；觉醒只发生一次。
  - ☆圣质（锁定，使用牌时）：当你发动非锁定技后，你本回合使用的下一张牌无距离和次数限制。
  - 实现口径：`handleUseSkill` 成功结算非锁定技后置 `shengzhiNext`；`handleUseCardImpl` 入口处消费该标记，给牌打上 `noRange` / `noAttackLimit`，杀的次数检查与顺手牵羊等距离检查均识别；回合结束时由 `advanceAfterTurn` 清空未使用的标记。
  - ☆权道（锁定，使用牌时）：当你使用【杀】或普通锦囊牌时，你将手牌中两者数量弃至相同并摸一张牌。
  - 实现口径：`triggerUseCardResolvedHooks` 中在牌结算后调用 `maybeQuandao`：统计当前手牌中的杀（`isSlashLikeCard`）与普通锦囊（`TRICK` 且非延时），从数量较多的一侧按保留价值（桃 > 闪 > 无中/拆/顺 > 杀 > 酒 > 装备 > 其他）弃置差额张，再摸一张。
  - ☆持纲（转换技，锁定，判定阶段开始前）：阳：将此阶段改为摸牌阶段；阴：将此阶段改为出牌阶段。
  - 实现口径：抽出 `maybeChigang`，同时挂在 `startJudgePhase` 与 `continueFromPrepPhase → continueTurnFromJudge` 两条入口（驭衡等准备阶段技能结算后不会经过 `startJudgePhase`，必须两处都接）。阳走 `finishJudgePhaseAndContinue` 直接进入摸牌阶段（判定区牌不再判），阴直接 `beginActionPhase`（跳过摸牌）；每次触发后翻转 `chigangYang`。
  - 简化说明：按技能字面执行，被跳过的阶段内延时锦囊留在判定区，不额外结算。
- 状态位：`shared/src/index.ts` 的 `GeneralInstance` 新增 `yuhengSkills?: string[]`（本回合临时技能）、`chigangYang?: boolean`（持纲当前为阳/阴）、`shengzhiNext?: boolean`（圣质下一张牌加成），均可选、带中文注释。
- 界面：`GamePage` 的 `acquiredSkillDefs` 只把 `SkillType.ACTIVE` 的已获得技能渲染成按钮，帝力获得的三个锁定技与驭衡随机到的被动技不会误显示为可点击技能。
- AI：`SKILL_SCORE` 补 5 个技能；驭衡每种花色弃一张保留价值最低的牌（数量取花色数）；帝力优先选 `dianli_3` 换取全部三个☆技能。
- 己方检查：`_checks.ts` 新增「神孙权 / 神孙权 AI」15 项，覆盖驭衡询问与同花色去重、放弃、技能数未超上限不触发帝力、帝力觉醒的选项与失去顺序、持纲阳/阴两条路径与帝力当回合接管判定阶段、权道的弃牌与摸牌、圣质对杀次数限制的解除、回合结束失去临时技能并摸牌，以及 AI 驭衡与帝力决策。`_checks.ts` 930 项通过，`npm run check` 的 10 个脚本合计 1237 项通过；`check:selfplay` 20 局无卡死、无非法操作；`npm run build` 通过。

### 2026-11-14 乱斗池扩充：吕范 / 孙邵 / 吾彦

新增三名吴将（乱斗池 +3，共 222；`BRAWL_POOL_IDS` 与 README 的池规模同步校正为实际条目数）。定位表登记 `lvfan: support`、`sunshao: support`、`wuyan: card`；原画（png）登记到 `generalImages.ts`。

- 吕范（`lvfan`，3 血男吴）：调度、典财。
  - 调度（主动）：出牌阶段开始时，你可以获得距离 1 以内的一名角色装备区里的一张牌，将此牌交给另一名角色，然后该角色可以使用此牌；若其使用则你摸一张牌，否则其摸一张牌。
  - 实现口径：`turn-manager.beginActionPhase` 在进入出牌阶段时压 `SKILL_ACTIVATE_CONFIRM`（`lvfan_diaodu`），仅当存在有装备的来源（自己或距离 1 以内的角色）且存在其他角色时询问。确认后依次走 `SKILL_CHOOSE_TARGET`（`diaoduStage: 'source'`，来源候选为「自己或距离 1 以内且有装备」）、`SKILL_PICK_CARD`（来源装备区，`candidateCardIds` + `areaOwnerIndex`）、`SKILL_CHOOSE_TARGET`（`diaoduStage: 'recipient'`，除吕范外的存活角色），然后压一条 `lvfan_diaodu_use` 确认让接受者决定是否使用。取得装备牌复用 `expTakeAreaCard`（会触发【枭姬】等失去装备的钩子）；使用走 `handleEquipCard` 并以 `lvfan_diaodu_use` 标记来源。典财触发的第二段调度用 `diaoduAfterEnd` 在结算后回到出牌阶段结束流程。
  - 典财（被动，回合结束时触发）：其他角色的出牌阶段结束时，若你本阶段失去过至少体力值数张牌，你可以将手牌摸至体力上限（至多摸至五）；若如此做，你可以发动一次「调度」。
  - 实现口径：`turn-manager.beginActionPhase` 为每名典财持有者记录 `diancaiPhaseIds`（该阶段开始时的手牌 + 装备 id 快照）；`handleEndTurn` 在阶段切换时对所有**其他**典财持有者计算「快照中有、当前手牌与装备中已不存在」的牌数，达到其当前体力值时压 `lvfan_diancai` 确认（`diancaiLost` 记录失去数）。确认后摸至 `min(5, maxHp)`，再以 `afterEnd` 模式调用调度；不接受则在出牌阶段结束时正常续接。
  - 简化说明：调度获得的牌来自装备区，因此恒为装备牌；代码里对「非装备牌」的分支只作防御性处理。接受者的「使用」即置入其装备区。
- 孙邵（`sunshao`，3 血男吴）：弼政、佚典。
  - 弼政（被动，摸牌阶段结束时）：你可以令一名其他角色摸两张牌，然后你与其之中手牌数大于体力上限的角色各弃置两张牌。
  - 实现口径：`finishJudgePhaseAndContinue` 在摸牌阶段结束、进入将驰/双雄之前压 `sunshao_bizheng` 确认（`skipAction` 随上下文透传）；确认后走 `SKILL_CHOOSE_TARGET`（其他存活角色）→ 目标摸两张 → 对「孙邵与目标」中手牌数超过体力上限者压 `SKILL_PICK_CARD`（`sunshao_bizheng_discard`，`count = min(2, 手牌 + 装备数)`，候选为该角色全部手牌与装备），逐个结算后按 `skipAction` 回到出牌阶段或直接进入弃牌阶段。
  - 简化说明：弃置范围为手牌 + 装备区（与「手牌数」判定一致地按拥有的牌计算），可弃装备。
- 佚典（`sunshao_yidian`，被动，使用牌时触发）：当你使用基本牌或普通锦囊牌指定目标后，若弃牌堆中没有与之牌名相同的牌，你可以额外选择一个目标。
  - 实现口径：`handleUseCardImpl` 在 `resolveTargets` 之后、正式结算之前调用 `maybeYidianDefer`；满足条件（非虚拟牌、单目标、基本牌或即时锦囊【过河拆桥/顺手牵羊/决斗/火攻/铁索连环】、弃牌堆无同名牌、额外目标合法）时先压 `sunshao_yidian` 询问并返回，等响应后以 `__yidianResume` 重新进入用牌结算。额外目标的选择结果：普通【杀】与【铁索连环】直接以「原目标 + 额外目标」在同一次结算中复用；其余单目标普通锦囊在结算完原目标后再压一条 `extra_target_use` 自动执行，对额外目标单独结算一次。
  - 简化说明：「额外选择一个目标」只放宽目标数，不改变牌本身的其他限制（如距离、每回合次数）。
- 吾彦（`wuyan`，4 血男吴）：澜疆。
  - 澜疆（被动，结束阶段）：你可以令所有手牌数不小于你的角色依次选择是否令你摸一张牌；若如此做，你可以对其中一名手牌数等于你的角色造成 1 点伤害，然后令其中一名手牌数小于你的角色摸一张牌。
  - 实现口径：`turn-manager.runEndPhaseSkills` 末尾压 `wuyan_lanjiang` 确认，`lanjiangAsked` 为按行动顺序从吾彦本人开始排好的、手牌数不小于吾彦的角色列表。确认后 `lanjiangAskNext` 逐个询问（`wuyan_lanjiang_ask`）；轮到吾彦本人时自动响应（记「令自己摸一张牌」并计数）。询问结束后进入伤害阶段（`wuyan_lanjiang_damage`，候选为手牌数等于吾彦的其他角色）与补牌阶段（`wuyan_lanjiang_draw`，候选为手牌数小于吾彦的角色）。造成伤害后若产生濒死等后续响应，用 `wuyan_lanjiang_resume` 自动执行把补牌阶段排到队尾，避免插队；全部结算完成才推进回合。
  - 简化说明：吾彦本人固定选择令自己摸牌（不询问）；伤害与补牌都可放弃；同手牌数候选排除吾彦本人。
- 状态位：`shared/src/index.ts` 的 `GeneralInstance` 新增 `diancaiPhaseIds?: string[]`（典财的阶段开始快照，可复用于界面展示）。
- 界面：`GamePage` 的选目标/选牌面板直接复用通用 `targetIndex` / `cardIds` 响应；服务端处理器对澜疆的伤害/摸牌响应接受裸 `targetIndex`（与界面一致，只有显式 `decline` 才视为放弃）。
- AI：`local-ai.ts` 的自动确认集合加入 `lvfan_diaodu`、`lvfan_diaodu_use`、`lvfan_diancai`、`sunshao_bizheng`、`wuyan_lanjiang`，并对 `wuyan_lanjiang_ask` 在询问对象为友方时自动确认；选目标：调度来源取装备最多的敌人、接受者取手牌最少的队友，弼政取手牌最少的队友，佚典按牌名收益（桃/桃园/无中/五谷给队友，其余给血最少的敌人），澜疆伤害取血最少的敌人、补牌取手牌最少的队友；选牌：调度取来源装备中保留价值最高的一张，弼政弃牌取保留价值最低的若干张。
- 己方检查：`_checks.ts` 新增「吕范 / 孙邵 / 吾彦（2026-11-14）」一组 37 项，覆盖调度全流程（来源判定、选牌、转移、接受者使用/不使用、放弃）、典财达标与不达标、典财后的第二段调度、弼政确认/放弃/两目标弃牌、佚典（含铁索同次结算、弃牌堆同名牌拦截、放弃）、澜疆（询问顺序、自摸、队友响应、伤害、补牌、放弃），以及三项 AI 决策（调度自动走完整条链、弼政选队友、澜疆队友自动响应）。`_checks.ts` 915 项通过，`npm run check` 的 10 个脚本合计 1222 项通过；`check:selfplay` 20 局无卡死、无非法操作。

### 2026-11-13 洛书扩充武将（操作口径修正）

按实际对局口径修正前三个批次的实现细节（规则理解与 AI 打法），不新增武将。

- 周旋（SP张郃）AI 放置：按「手牌充足、且剩余手牌回合外能用出（闪/杀/桃/酒/无懈）时置 3-5 张」的策略，`手牌 ≥ 5` 且回合外可用牌 ≥ 2 时置 `max(3, 手牌数 - 回合外可用牌数)` 张（至多 5 张），优先置回合外用不出去的牌、保住防御牌；其余情况只置 1-2 张。
- 蹈节（族荀攸）同族判定：「同族」= **拥有同一宗族技（如【蹈节】）的角色**，不再按势力判定；没有同族时自己收回此牌。
- 蹈节「失去锁定技」：优先放弃【蹈节】自身（宗族技），不再默认丢掉【百出】这类核心锁定技；AI 在 1-2 血时选「失去【蹈节】」，否则选「失去 1 点体力」。
- 百出（族荀攸）记录顺序：改为「现用现记」——先记录手里已有的锦囊牌名，其次按 无中生有 → 顺手牵羊 → 过河拆桥 → 铁索连环 → 桃园结义 → 五谷丰登 → 借刀杀人 → 兵粮寸断 → 乐不思蜀 → 决斗 → 南蛮入侵 → 万箭齐发 → 火攻 的顺序取第一张未记录的牌名（原先随机）。
- 龙怒（神刘备）改为真正的锁定效果：不再需要玩家点「发动龙怒」，出牌阶段有目标使用红牌时自动视为火【杀】（无距离限制）、阴形态下锦囊自动视为雷【杀】（无次数限制）；无目标时不转化（吃桃/喝酒按原牌使用）。`GamePage` 移除龙怒的主动/切换按钮与 `extra.longnu` 注入，`TOGGLE_SKILLS` 同步移除。
- 极略（神司马懿）：五个子技能只在【拜印】觉醒后由 `grantJilue` 写入 `acquiredSkills`，觉醒前无法发动；【完杀】现在与其余四项一致，触发濒死禁桃时移去 1 枚「忍」（忍为 0 时不生效）。
- 评鉴（界许劭）：获得的技能**发动一次即失效**——主动技能在 `handleUseSkill` 成功后清理，被动/锁定技在对应时机（受伤、用牌）钩子末尾由 `expireXushaoJiePassive` 清理，不再保留到下个回合开始。
- 评鉴「移去另一张访客」：按 `visitorWeakness` 的弱度评分移去**最弱**的访客（负面技能权重最高），留下更强的武将牌，便于后续回合补到更好的技能。
- 渐专（谋曹爽）第 1 项的自动目标、结营（神刘备）的横置目标都改为**优先敌方**（渐专：敌方优先、手牌多优先；结营：敌方优先、未横置优先）。
- 己方检查：`_checks.ts` 的蹈节断言改为「无同族时自己收回」「失去锁定技优先指向【蹈节】」，全套 1033 项通过。


### 2026-11-13 洛书扩充武将（第一批：界严颜 / 转马超 / SP张郃 / 族荀攸）

本轮实现 8 个新将中的前 4 个（其余 4 个见后续批次）。武将定义、将池、定位表与原画已就绪，本轮未改。

- 界严颜（`yanyan_jie`，4 血男蜀）：拒战。旧 `yanyan` 的「拒战」行为一行未动。
  - 拒战①：成为其他角色使用【杀】的目标后，你可以与其各摸一张牌，然后其本回合不能再对你使用牌。
  - 拒战②：当你使用【杀】指定目标后，你可以获得其一张牌，然后你本回合不能再对其使用牌。
  - 实现口径：两段都挂在 `handleBasicCard` 的【杀】目标结算里、【闪】之前询问（`SKILL_ACTIVATE_CONFIRM` + `skillId: 'yanyan_jie_juzhan'`，`juzhanPhase` 区分两段；响应在 `handleRespondImpl` 的确认分支里结算）。「本回合不能再使用牌」复用裸严颜已有的 `forbiddenTargetIndex` / `forbiddenTargetTurn`（与 `handleUseCardImpl` 里那条限制检查共用）：阳段记在**来源**身上、回合标记写来源自己的座位下标（该回合的行动者），阴段记在自己身上、回合标记写自己的座位下标。获得牌复用 `TRICK_TARGET_CARD_PICK`（`trickType: 'steal'`）。
  - 简化说明：无。「本回合」按座位下标比对 `activeGeneralIndex`（与裸严颜同一口径），若回合被打断（额外回合等）仍视为同一回合。
- 转马超（`machao_zhuan`，4 血男蜀）：追命、马术。
  - 马术：在 `game-state.ts` 的 `getAttackRange` 马术分支加入 `machao_zhuan_mashu`，与马超/庞德/马岱/吕布-竞同一条 `-1` 距离修正。
  - 追命：当你使用【杀】指定唯一目标后，你可以声明一种颜色并令目标弃置任意张牌，然后你展示目标一张牌；若颜色相同，此【杀】不计入次数、不可被响应且伤害+1。
  - 实现口径：「声明颜色」用 `options: red / black` 询问（响应走 `resolveSkillOption` 的 `machao_zhuan_zhuiming`），随后给**目标**压一条 `SKILL_PICK_CARD`（`machao_zhuan_zhuiming_discard`）让其选牌弃置；之后 `resolveZhuimingReveal` 从目标手牌 + 装备区随机展示一张（`markDaili` 公示），颜色命中时：`attackUsedThisTurn -= 1`（不计次数）、把队列里那张【杀】的 `DODGE` 事件的 `unavoidable` 置真（不可被响应）、记 `zhuimingBonusCardId`，由 `dealDamage` 里的同名牌 id 钩子 +1 伤。
  - 简化说明：①「弃置任意张牌」简化为**必须弃 1 张**（目标无牌时不弃）；②「展示目标一张牌」由引擎随机展示一张（不指定具体牌）；③颜色命中判定在【闪】之前完成，因此命中即等于锁定「不可被响应」。
- SP张郃（`zhanghe_sp`，4 血男魏）：周旋。
  - 周旋①：弃牌阶段开始时，你可以将至多五张手牌置于武将牌上，称为「旋」，直到你的下个出牌阶段结束。
  - 周旋②：当你使用牌后，若你有「旋」，你摸 X 张牌（若你的手牌数为全场唯一最多则 X=1，否则 X=「旋」的数量），然后移去一张「旋」（置入弃牌堆）。
  - 实现口径：「旋」直接存在 `generalPile`（与权/荣/田同一套展示）。①在 `turn-manager.ts` 的 `enterDiscardPhaseOrSkip` 里询问（`zhouxuanMax` = min(5, 手牌数)），确认后走 `SKILL_PICK_CARD` 的 `mode: 'pile'` 放置，放置完成用 `zhouxuanTurn = turnSerial` 记归属回合，再由新导出的 `continueAfterZhouxuan` 接着进弃牌阶段。②挂在 `triggerUseCardResolvedHooks`（回合内外都触发）的 `maybeZhouxuanDraw`。③同一个入口的开头：`zhouxuanTurn < turnSerial` 时把剩余「旋」收回手牌。
  - 简化说明：①「直到你的下个出牌阶段结束」按回合序号实现：置入当回合不收回，下一次自己的出牌阶段结束（`enterDiscardPhaseOrSkip` 被调用时）收回；②②的摸牌发生在用牌钩子里（【杀】的目标响应还没结算完就摸），不是严格的「结算结束后」。
- 族荀攸（`xunyou_zu`，3 血男魏）：百出、蹈节 + 由百出授予的奇策。
  - 百出（锁定）：当你使用牌结算结束后——①若「花色+类别」组合是第一次使用，记录该组合并记录一个未被记录的普通锦囊牌名；否则本轮你视为拥有「奇策」；②若此牌牌名在已记录列表里，你摸一张牌或回复 1 点体力。
  - 实现口径：`maybeBaichu`（在 `triggerUseCardResolvedHooks` 开头调用）用 `baichuCombos` 存 `花色:类别`、`baichuNames` 存记录的锦囊牌名（从 13 张普通锦囊里随机取未记录的一张）。组合重复时把 `xunyou_zu_qice` 写进 `acquiredSkills`，并用 `baichuQiceRound` 记所属大回合号；下一次使用牌时若大回合号已变则自动移除（本轮结束清掉）。②用 `SKILL_ACTIVATE_CONFIRM` + `options: draw / heal` 询问，响应走 `resolveSkillOption` 的 `xunyou_zu_baichu_choice`（满血时回复项自动折算成摸一张）。
  - 蹈节（锁定）：每回合第一次使用非伤害普通锦囊牌结算结束后，选择失去 1 点体力或失去一个锁定技，然后令一名同族角色获得此牌。
  - 实现口径：`maybeDaojie`（同一钩子、`daojieTurn` 记回合序号限一次）。「非伤害普通锦囊」= 即时锦囊且牌名不在【决斗】【南蛮入侵】【万箭齐发】【火攻】之内。选项 `loseHp / loseSkill`（后者只在还有锁定技时出现，写入 `lostSkills`，`hasSkill` 天然失效），随后把此牌从弃牌堆取出交给「势力相同的其他角色」（没有则自己）。
  - 奇策（`xunyou_zu_qice`，百出授予，主动）：出牌阶段限一次，将所有手牌当任意一张普通锦囊牌使用。
  - 实现口径：`handleUseSkillImpl` 新增 `case 'xunyou_zu_qice'`，与界荀攸的奇策共用 `SKILL_QICE_PICK` 响应（先交光手牌、再选锦囊、走 `pushNegateCheck`）。界面按 `requireAcquired` 只在 `acquiredSkills` 含该技能时显示按钮。
  - 简化说明：①「同族」项目里没有族字段，按**势力（kingdom）相同**处理，且由引擎自动挑第一个存活的同势力角色，不弹选人；②失去锁定技固定取技能列表里的第一个锁定技，不弹选择；③蹈节给牌是从弃牌堆取回（若此牌已因其他技能离开弃牌堆则整段跳过）；④奇策可选锦囊沿用引擎已支持的四种（无中生有/决斗/过河拆桥/顺手牵羊），不是任意普通锦囊。
- 状态位：`shared/src/index.ts` 的 `GeneralInstance` 新增 `zhuimingBonusCardId`、`zhouxuanTurn`、`zhouxuanAskedTurn`、`baichuCombos`、`baichuNames`、`baichuQiceRound`、`daojieTurn`（均可选，带中文注释）；界严颜沿用已有的 `forbiddenTargetIndex` / `forbiddenTargetTurn`。
- 界面：`ACTIVE_SKILLS_FOR` 新增 `xunyou_zu`（奇策，`requireAcquired`），并让奇策处于「不需要先选牌」的手牌选择模式；「旋」沿用武将牌上牌的既有展示。
- AI：技能权重表补 `yanyan_jie_juzhan`、`machao_zhuan_zhuiming`、`machao_zhuan_mashu`、`zhanghe_sp_zhouxuan`、`xunyou_zu_baichu`、`xunyou_zu_daojie`、`xunyou_zu_qice`；拒战与周旋的确认询问自动确认；追命默认声明红色；周旋放置「旋」时挑最没用的手牌；百出受伤时选回复、否则摸牌；蹈节优先失去体力以保住锁定技；奇策沿用荀攸的报价逻辑（手里杀够多才发）。
- 己方检查：`_checks.ts` 新增两组「洛书扩充：界严颜 / 转马超」与「洛书扩充：SP张郃 / 族荀攸」，覆盖拒战两段（含「不能再使用牌」的真实拒绝）、马术距离、追命四段收益（弃牌/不计次数/不可响应/伤害+1）、周旋的放置与收回、周旋的摸牌与移去、百出组合记录与授予奇策、奇策视为无中生有、蹈节的失血与给牌。

### 2026-11-13 洛书扩充武将（第二批：谋曹爽 / 神刘备）

上述第一批之后继续实现，本批做谋曹爽与神刘备（最后两名见第三批）。武将定义、将池、定位表与原画本轮未改。

- 谋曹爽（`caoshuang_mou`，4 血男魏）：渐专、返势 + 由返势授予的覆斗。
  - 渐专（锁定）：出牌阶段每项各限一次，当你使用牌时选择一项：1.令一名角色弃置 X 张牌；2.摸 X 张牌；3.重铸 X 张牌；4.弃置 X 张牌（X 为本阶段发动次数）。本阶段四个选项都选过后，于本阶段结束时随机删除一个选项。
  - 实现口径：触发点是 `dispatchCardUse` 里 `maybeJianzhuan`（要求 `turnPhase === ACTION` 且自己就是当前行动者），用 `jianzhuanPhaseKey`（`回合序号:阶段`）判断阶段切换，切换时清零 `jianzhuanCount` / `jianzhuanUsedOptions`。询问走 `SKILL_ACTIVATE_CONFIRM` + `options: jianzhuan_1..4`（只列出未用且未被删除的项），响应在 `resolveSkillOption` 的 `caoshuang_mou_jianzhuan` 里结算：记录选项与 X 后调 `applyJianzhuanOption`。第 1 项先压一条 `SKILL_CHOOSE_TARGET`（`caoshuang_mou_jianzhuan_target`）选人，再按保留价值从低到高弃其牌；第 2 项直接摸；第 3 项弃价值最低的 X 张后摸等量；第 4 项弃自己价值最低的 X 张。阶段结束的删除在 `turn-manager.enterDiscardPhaseOrSkip` 开头的 `triggerJianzhuanPhaseEnd`（随机删一项写进 `jianzhuanRemovedOptions`，并清空本阶段已选项）。
  - 返势（觉醒）：结束阶段，若渐专剩余选项数小于 2，执行三次剩余选项（X 视为 1），加 2 点体力上限并回复 2 点体力，失去渐专、获得覆斗。
  - 实现口径：`runEndPhaseSkills` 里调 `triggerFanshiAwaken`；「剩余选项数」按未被删除的项计（`jianzhuanRemovedOptions`）。觉醒时用 `applyJianzhuanOption(…, 1)` 连做三次，把 `caoshuang_mou_jianzhuan` 写进 `lostSkills`（`hasSkill` 随之失效）、`caoshuang_mou_fudou` 写进 `acquiredSkills`，`awakened = true` 防重复。
  - 覆斗：当你使用黑色/红色牌指定其他角色为唯一目标后，若其已对你/未对你造成过伤害，你可以与其各失去 1 点体力/摸一张牌。
  - 实现口径：`maybeFudou`（同一用牌钩子，唯一目标才询问）。「是否对你造成过伤害」用新字段 `fudouDamagedBy`（`dealDamage` 里对持有覆斗的受伤者记录来源座位）。红牌 + 未伤害过 → 各摸一张；黑牌 + 已伤害过 → 各失去 1 点体力；其余情况不询问。询问带 `options: confirm`，响应在 `resolveSkillOption` 的 `caoshuang_mou_fudou`。
  - 简化说明：①「重铸 X 张牌」与「弃置 X 张牌」不弹选牌，自动取保留价值最低的 X 张（重铸 = 弃置后摸等量）；②第 1 项「令一名角色弃置」由被指定者自动弃置价值最低的牌，不弹其本人选择；③返势觉醒时若剩余选项为第 1 项，三次都自动选「手牌最多的其他角色」；④X = 本阶段第几次发动（第一次为 1），与「发动次数」同义。
- 神刘备（`liubei_shen`，4 血男蜀）：龙怒、结营。
  - 龙怒（转换技，锁定）：出牌阶段开始时切换形态。阳：失去 1 点体力并摸「已损失体力值」张牌，本阶段红色手牌均可当火【杀】使用且无距离限制；阴：减 1 点体力上限并摸「体力值」张牌，本阶段锦囊牌均可当雷【杀】使用且无次数限制。
  - 实现口径：`beginActionPhase` 里结算（`longnuYang` 记形态，切换后写 `longnuFirePhase` / `longnuThunderPhase`）；「失去体力」走 `loseHp`（会正常进入濒死流程）。转化入口在 `handleUseCardImpl`：客户端/AI 传 `extra.longnu` 时，阳形态的红色牌转成「火【杀】+`noRange`」，阴形态的锦囊牌转成「雷【杀】+`noAttackLimit`」，再交给 `handleBasicCard` 走正常【杀】结算（无距离/无次数限制直接复用这两个既有标记）。
  - 结营（锁定）：①游戏开始时横置自己；②你即将重置武将牌时取消之；③已横置的角色手牌上限 +2；④结束阶段，你横置一名其他角色并令任意名已横置的角色各摸一张牌。
  - 实现口径：①在 `localDeployGenerals` 的建局钩子里置 `chained = true` 并打 `jieyingBonus`；②新增统一入口 `tryResetChain`（导出），把铁索连环锦囊、属性伤害传导后的重置、精舟、奋威等重置点全部改走它——拥有结营的角色重置会被取消；③`getHandLimit` 里 `jieyingBonus` 时 +2（横置时由 `chainGeneral` / 精舟 / 奋威打标记，重置成功时清掉）；④`runEndPhaseSkills` 里优先横置一名未横置的其他角色，然后所有已横置角色各摸一张。
  - 简化说明：①阳形态不做「整阶段红色手牌视为火杀」的自动转化，改为**转化入口**（界面「龙怒」按钮 / AI 报价传 `extra.longnu`），文本与效果一致但不是无提示自动生效；②③只对被打上 `jieyingBonus` 的角色生效：结营在场时横置的角色会带标记，结营不在场后才横置的角色不加（不再回溯补标记）；④「任意名已横置的角色」简化为全部已横置角色（含神刘备自己，因其重置被取消会一直横置）；⑤「横置一名其他角色」自动挑未横置的其他人（优先手牌多者），不弹选人；⑥结营取消重置时，属性伤害的连环传导本轮不再发生（避免同一伤害反复触发）。
- 状态位：`shared/src/index.ts` 的 `GeneralInstance` 新增 `jianzhuanCount`、`jianzhuanPhaseKey`、`jianzhuanUsedOptions`、`jianzhuanRemovedOptions`、`fudouDamagedBy`、`longnuYang`、`longnuFirePhase`、`longnuThunderPhase`、`jieyingBonus`（均可选，带中文注释）；`GeneralClientView` 新增 `longnuFirePhase` / `longnuThunderPhase`（界面与自对弈判断转化入口用）。
- 界面：`ACTIVE_SKILLS_FOR` 新增 `liubei_shen`（龙怒，切换模式）；`handleUseCard` 在龙怒模式下给用牌请求带上 `extra.longnu`，并把 `liubei_shen_longnu` 加进 `TOGGLE_SKILLS`。渐专 / 返势 / 覆斗都是锁定或觉醒触发，不需要按钮。
- AI：技能权重表补 `caoshuang_mou_jianzhuan`、`caoshuang_mou_fanshi`、`caoshuang_mou_fudou`、`liubei_shen_longnu`、`liubei_shen_jieying`；渐专选项决策（敌方手牌够多就先拆牌，否则摸牌）、渐专目标决策（手牌最多的敌人）、覆斗决策（摸牌项直接发，失去体力项在残血时放弃）；龙怒转化报价补进 `aiPlayOne`（阳形态用红牌当火杀、阴形态用锦囊当雷杀，与武圣同一套评分）。
- 己方检查：`_checks.ts` 新增「洛书扩充：谋曹爽 / 神刘备」一组 25 条，覆盖渐专的询问/摸牌/次数与已选项记录/每项限一次/X=2 弃两张、四项用尽后阶段结束删项、返势觉醒三段收益（上限+2回2血/执行三次剩余选项/换技能）、覆斗的伤害来源记录与红黑两分支、龙怒阳阴两形态的失血/上限/摸牌与形态标记、龙怒把红色手牌当火杀（远距离验证无距离限制）、结营的手牌上限+2、重置取消（含属性伤害路径）、结束阶段横置与已横置者摸牌。
- 自对弈抽查：另用临时脚本强制双方都上「神刘备 / 谋曹爽 / 华佗(甄姬)」跑了 12 局全 AI 对局（固定种子 5000~5011），全部正常结束、0 次被拒动作，日志中渐专/龙怒/结营均实际触发。

### 2026-11-13 竞版调整：伏完-竞、界刘封、貂蝉、界貂蝉、张郃-竞

- 池内替换（总数不变，仍为 196）：乱斗池 `fuwan` → `fuwan_jing`、`liufeng` → `liufeng_jie`、`zhanghe` → `zhanghe_jing`；旧三条仍在 `GENERALS` 里（平衡版/平衡扩展版仍在用 `fuwan`）。定位表补登记 `fuwan_jing: blade`、`liufeng_jie: control`、`zhanghe_jing: control`（`diaochan_jie` 早已登记为 `burst`）。
- 新增伏完-竞（`fuwan_jing`，4 血男群）：谋溃。
  - 谋溃：每当你使用牌指定一名其他角色为目标后，你选择一项：①摸一张牌，此牌结算后若未造成过伤害，你弃置一张牌；②弃置其一张牌，此牌结算后若未造成过伤害，其摸一张牌。你可以同时选择两项，若如此做且此牌未造成过伤害，你失去1点体力。
  - 实现口径：触发点挂在【杀】的“指定目标后”（`handleBasicCard` 与 `handleWushengAttack` 两处），选择后立刻摸1 / 弃其1（弃牌复用 `TRICK_TARGET_CARD_PICK`，`trickType: 'dismantle'`），并在这张牌上留 `__moukuiJing` 标记数组（支持多目标）。目标逐一结算完毕的 `noteSlashTargetResolved` 里统一检查 `didDamage`：造成过伤害则什么都不做；否则按模式反噬——摸一则伏完自动弃一张价值最低的牌，弃其一则目标摸一张，两项都选则伏完失去1点体力（按“都选”的罚则覆盖前两项的自罚，只扣1点）。
  - 简化说明：只覆盖【杀】路径，锦囊牌的使用不询问谋溃。虚拟【杀】（侵凌、峻攻等）不在任何牌区，`dealDamage` 的 `didDamage` 标记挂不上，这类牌会被当作“未造成伤害”处理。
  - 与旧伏完隔离：`skillMatches` 只靠基础 id 匹配，`hasSkill(伏完-竞, 'fuwan_moukui')` 同样为真，所以旧谋溃的两个触发点改成 `hasSkill(general, 'fuwan_moukui') && !hasSkill(general, 'fuwan_jing_moukui')`，旧伏完行为完全不变。
- 新增界刘封（`liufeng_jie`，4 血男蜀）：陷嗣、侵凌。
  - 侵凌：每回合限一次，你可以弃置一张牌，视为使用一张【杀】；若此【杀】造成过伤害，你摸一张牌，否则你将以此法弃置的牌置于你的武将牌上，称为“逆”。
  - 实现口径：主动技走 `handleUseSkillImpl` 的 `liufeng_qinling`，`qinlingTurn` 记本回合是否已发动；视为【杀】通过 `useVirtualSlash` 创建并用 `onCreated` 记下虚拟牌 id，弃置的牌 id 记在 `qinlingDiscardId`。结算在 `noteSlashTargetResolved`：造成伤害摸1，否则把弃置的牌 `pushToGeneralPile` 为“逆”。UI 上“逆”按武将 id 前缀显示（`liufeng` 系列同名标记）。
  - 简化说明：与上一条相同的限制——虚拟【杀】的 `didDamage` 挂不上，实战中目前一律走“置为逆”的分支。
- 貂蝉 / 界貂蝉：离间改为“弃1张牌，令一名男性角色视为对另一名男性角色使用【决斗】”（`useVirtualDuel`，即走锦囊入口、有无懈窗口），方向为“后选的目标对先选的目标”；界貂蝉不再自带离间，改为开局用巧计二选一获得。
  - 界貂蝉（`diaochan_jie`）技能列表：`diaochan_jie_qiaoji`（巧计）+ `diaochan_jie_biyue`（闭月）。
  - 巧计：锁定技，游戏开始时你从【离间】【离魂】中选择一个获得。
  - 实现口径：`triggerQiaojiChoose` 在建局钩子里给每个带巧计的角色压 `SKILL_ACTIVATE_CONFIRM`（`options: lijian / lihun`，`mandatory`），响应走 `resolveSkillOption`，把选中的 `diaochan_lijian` / `diaochan_jie_lihun` 写入 `acquiredSkills` 并记 `qiaojiSkill`；放弃（旧界面）按默认【离间】结算，保证锁定技不会卡住队列。AI 手牌≤2 时选【离魂】，否则选【离间】。界面按钮按 `acquiredSkills` 显示（`requireAcquired`），因此未获得的那个技能不会出现在技能栏，武将悬停里的技能说明也按 `acquiredSkills` 渲染。
  - 离魂（`diaochan_jie_lihun`，巧计获得）：出牌阶段限一次，你可以弃置一张牌并翻面，然后获得一名男性角色的所有手牌；若如此做，该阶段结束时你交给其X张牌（X为其体力值）。
  - 实现口径：主动技走 `handleUseSkillImpl` 的 `diaochan_jie_lihun`；翻面复用 `flipGeneral`（会正常触发设变/法恩/解围），获得手牌时记 `lihunTargetIndex` 与 `lihunDebt = min(目标体力值, 获得张数)`。交还在 `enterDiscardPhaseOrSkip` 开头自动结算：按保留价值从低到高挑 X 张还给目标（目标已阵亡则进弃牌堆），清空记录并 `addLog`。
  - 简化说明：交还由引擎自动选牌，不弹询问。
- 新增张郃-竞（`zhanghe_jing`，4 血男魏）：巧变。
  - 巧变：游戏开始时，你额外摸两张牌；一名角色的回合结束时，若本回合有阶段被跳过，你摸一张牌（另保留原有“弃一张手牌跳过阶段”的巧变主体，见竞版技能文本）。
  - 实现口径：开局额外摸2在 `localDeployGenerals` 的巨贾之后、`state.phase = PLAYING` 之前结算；跳过阶段由 `applyQiaobianSkip` 写入 `skippedPhasesThisTurn`（`runTurnStart` 里随回合重置），回合结束时 `runEndPhaseSkills` 检查该数组非空则摸一张。
- 界面：`ACTIVE_SKILLS_FOR` 新增 `liufeng_jie`（侵凌）与 `diaochan_jie`（离间 / 离魂，均标记 `requireAcquired`），并给这两个技能补了激活提示文案。
- AI：技能权重表补 `fuwan_jing_moukui`、`liufeng_qinling`、`zhanghe_jing_qiaobian`、`diaochan_jie_qiaoji`、`diaochan_jie_lihun`；主动技报价补侵凌（弃废牌视为杀）与离魂（目标手牌数大于其体力值时才发，避免交还亏牌）；响应侧补谋溃（敌方有牌优先弃其一，血厚且手牌少时才两项都选）与巧计。
- 己方检查：`_checks.ts` 新增「竞版调整：伏完-竞 / 界刘封 / 界貂蝉 / 张郃-竞」一组，覆盖武将可查、乱斗池替换、界貂蝉技能组成、巧计开局二选一（含 AI 自动结算）、离魂获得/交还、张郃-竞开局摸2、巧变跳阶段后回合结束摸1、谋溃三种模式与“造成伤害不再反噬”、侵凌的视为【杀】与“逆”。

### 2026-11-13 新增田畴、高览、崔琰、张翼

- 新增田畴（`tianchou`，3 血男群）：善刀。洛书池归入辅助（`support`）。
  - 善刀：出牌阶段限一次，将任意名角色的各一张牌置于牌堆顶，视为对这些角色使用一张【五谷丰登】，然后视为对除这些角色外的其他角色使用一张【万箭齐发】。
  - 实现口径：发动时由玩家点选角色集合（可多选，跳过没有牌的角色），引擎按“手牌价值最低优先、其次装备区、最后判定区”各取一张置顶（`deck.unshift`，后取的压在上面）。五谷丰登的牌数等于被取牌的角色数，只对被取牌的角色逐个询问（沿用 `HARVEST_PICK`，牌不够时剩余进弃牌堆）。万箭齐发的目标 = 所有存活角色 ∖ 被选中角色，**恒不包含田畴自己**（即使他没被选中）；目标按角色集合逐个入队 `AOE_DODGE`，仍尊重【藤甲】【智迟】的免疫与无懈可击窗口。两次结算共用虚拟 ♥A【万箭齐发】牌 id，好让无懈/响应日志可读。
- 新增高览（`gaolan`，4 血男魏）：峻攻、等力。洛书池归入菜刀（`blade`）。
  - 峻攻：出牌阶段，弃置 X 张牌或失去 X 点体力（X = 本阶段此前发动次数 +1），视为使用一张无距离次数限制的【杀】，然后当此【杀】造成伤害后，此技能失效直至本回合结束。
  - 实现口径：X 用 `jungongCount`（出牌阶段重置）计数；代价二选一，弃牌需要手牌+装备合计 ≥ X，失去体力需要当前体力 > X（否则不提供该项，两项都不成立时直接拒绝发动）。视为使用的【杀】通过 `useVirtualSlash` 的 `noRange` + `noLimit` 创建（不计次数、无距离）。伤害结算走 `dealDamage` 的牌 id 钩子（`jungongSlashId`），只有这张【杀】真的造成伤害才把 `jungongDisabledTurn` 置为本回合序号；被【闪】抵消则不失效，可以继续以更高的 X 再发动。
  - 等力：当你使用【杀】指定一名角色为目标时，或当你成为其他角色使用【杀】的目标时，若你与其体力值相等，你可以摸一张牌。
  - 实现口径：在【杀】的目标确定后逐目标询问（使用者一侧与目标一侧各问一次，均按“双方当前体力值相等”过滤），不相等不询问。
- 新增崔琰（`cuiyan`，3 血男魏）：雅俊、尊嫡。洛书池归入辅助（`support`）。
  - 雅俊：①摸牌阶段，你多摸一张牌；②出牌阶段开始时，你可以用一张本回合获得的牌与一名其他角色拼点，若你赢，你可以将其中一张拼点牌置于牌堆顶；若你没赢，你本回合的手牌上限-1。
  - 实现口径：①走 `drawForTurn` 的 +1 分支；②在 `beginActionPhase` 询问，候选牌限定为本回合获得的牌（`gainedCardIdsThisTurn`，摸牌阶段到手的牌在摸牌时当场写入，避免“第X阶段开始”时还没统计到）。拼点走 `pindianStart` 同一套流程（`state.pindian.skillId = 'cuiyan_yajun'`），引擎侧兜底校验发起者只能提交本回合获得的牌。赢则给出“把哪一张拼点牌置于牌堆顶 / 不放置”的选项（两张都来自弃牌堆，可任选）；没赢则 `handLimitDelta -= 1`。
  - 尊嫡：出牌阶段限一次，弃置一张手牌并选择一名角色，然后进行一次判定：黑色其摸三张牌；红色其可以移动场上的一张牌。
  - 实现口径：判定走 `performSkillJudge` / `resolveSkillJudge` 的新类型 `zundi`（鬼才/缓释/鬼道介入后仍按同一 `extraContext.zundiTargetIndex` 结算）。黑色：目标摸三张（`drawForGeneral`）。红色：目标先确认是否移动，再依次选“装备来源 → 获得者”，复用与巧变相同的搬装备逻辑（含被替换装备进弃牌堆）；场上没有装备时直接跳过。不选目标时默认以自己为目标。
- 新增张翼（`zhangyi`，4 血男蜀）：执义。洛书池归入肉盾（`tank`）。
  - 执义：锁定技，一名角色的结束阶段，若你本回合使用或打出过基本牌，你选择一项：1.视为使用任意一张你本回合使用或打出过的基本牌；2.摸一张牌。
  - 实现口径：插在 `runEndPhaseSkills`，遍历全场（含张翼自己）的结束阶段，按 `basicUsedThisTurn` 逐张给出“视为使用”选项；【闪】不能主动使用故不作为选项，【桃】只在已受伤时出现，【杀】类需要攻击范围内有合法目标（无合法目标时只留“摸一张牌”）。选项 1 通过 `useVirtualSlash` 使用（火/雷杀保留属性），【桃】直接回复、【酒】直接醉；选项 2 摸一张。锁定技默认一定会结算：界面上的“放弃”按选项 2 处理，保证队列不卡死。
  - 补齐“打出”记录：出【闪】（含 AOE 万箭）、出【杀】响应南蛮/决斗、濒死出【桃】/【酒】的路径现在都会写入 `basicUsedThisTurn`（原实现只记录“使用”）。
- 洛书池新增 4 名（辅助 +田畴/崔琰，菜刀 +高览，肉盾 +张翼），并在 `POSITION_ROLE_BY_ID` 登记定位。
- 界面：三个主动技能（善刀/峻攻/尊嫡）进入技能按钮栏并给出操作提示；雅俊②、峻攻、尊嫡移装备、执义、等力的询问都由通用 `SKILL_ACTIVATE_CONFIRM` 选项渲染；AI 侧为上述每个询问都写了决策分支（等力/尊嫡自动确认、峻攻优先弃废牌、雅俊手牌不吃紧才拼点、执义优先斩杀/回血否则摸牌）。

### 2026-11-13 新增文鸯；欢乐成双 / 斗地主支持本地对战

- 新增文鸯（`wenyang`，4 血男魏）：却敌、仇决、椎锋。
  - 却敌：每回合限一次，当你使用【杀】或【决斗】指定一名角色为唯一目标后，你可以选择一项：1.获得该角色的一张手牌；2.弃置一张基本牌，令此牌造成的伤害+1。你可以同时选择两项，若如此做，你减1点体力上限。
  - 仇决：锁定技，当你杀死其他角色后，你加1点体力上限并摸两张牌，然后你本回合发动“却敌”的次数上限+1。
  - 椎锋：出牌阶段限两次，你可以失去1点体力，视为使用一张【决斗】，然后若你因此受到伤害，你防止此伤害且本阶段此技能失效。
- 洛书池新增文鸯，定位为菜刀。
- 本地对战扩展至欢乐成双与斗地主：同一窗口分两屏，暖/冷或地主/农民各由一名本地玩家操作；选将阶段双方各自选择本方席位，不跑 AI，复用到断点续局与再战。

### 2026-11-12 神甘宁体力设定

- 神甘宁（`ganning_shen`）：体力上限 6，游戏开始时失去 3 点体力（基础 3/6）。
- 统率三军、斗地主、欢乐成双三处建局钩子同步实现；统率三军主帅与斗地主地主先 +1 上限与体力，再失去 3 点（7 上限 / 4 体力）。

### 2026-11-12 界荀彧节命调整与新增吴景

- 界荀彧（`xunyu`）：节命改为二选一——①令一名角色摸X张牌，然后其将手牌弃置至X张（X为其体力上限且至多为5）；②令一名角色摸两张牌，然后若其手牌数小于体力上限，你可以摸一张牌。
- 新增吴景（`wujing`，4 血男吴）：合击、流兵。
  - 合击：当一名角色对其他角色使用仅指定一个目标的【决斗】或红色【杀】结算结束后，你可以对该目标角色使用一张无距离与次数限制的【杀】或【决斗】，然后若你使用的牌不为转化牌，你随机获得一张红色牌。
  - 流兵：锁定技，①当你于出牌阶段内使用第一张非虚拟【杀】时，此牌的花色视为♦；②当其他角色于其出牌阶段内使用非转化的黑色【杀】结算结束后，若此牌未造成过伤害，你获得之。
- 洛书池新增吴景，定位为菜刀。

### 2026-11-09 洛书版武将池更新（第十一批）

- 文聘：镇卫改为“其他角色成为【杀】/黑色锦囊牌唯一目标且体力低于你时，弃一张牌转移目标（摸一张牌）或令此牌无效（回合结束归还）”。原距离镇卫改名 `文聘-竞`（`wenpin_jing` / `wenpin_zhenwei_jing`），2013 版与平衡版池改指向它。（竞版技能 id 已于 2026-11-15 改为 `wenpin_jing_zhenwei`，见上方记录。）
- 界孙坚（`sunjian_jie`）：体力上限 4 → 5，英魂追加“游戏开始时你失去1点体力”，武烈文本不变。
- 新增界姜维（`jiangwei_jie`）：挑衅改为“由目标选择：若你在其攻击范围内则对你出【杀】，否则令你弃其一张牌”；志继觉醒后获得观星（观看5张，存活不足4人时3张，全置底可于结束阶段再次观星）。
- 新增界孙乾（`sunqian_jie`）：说盟“赢则视为使用【无中生有】，没赢则视为其对你使用【过河拆桥】”；谦雅追加“每阶段限一次，交给一名角色所有手牌或交给的牌数不小于体力值时摸一张”。
- 界华佗（`huatuo_jie`）：除疠改为青囊——弃一张手牌令一名角色回复1点体力，弃置红色牌则本阶段可再次发动，每名角色每阶段限一次。
- 洛书池：控制替换 `jiangwei_jie`、`wenpin`；牌差替换 `sunqian_jie`；数量仍为 184。

### 2026-11-09 洛书版武将池更新（第十批）

- 新增：满宠、骥李典、马忠、胡班、牵招、孟达、罗宪、张华、屈晃、界凌统、SP赵云、SP马超、许劭、谋姜维、族吴苋、势孙綝、郑浑（共 17 名）。
- 界李典沿用既有 `lidian_jie`（恂恂/忘隙）；孙綝保留原 `sunchen`（逆固/戮连），另立 `sunchen_shi` 势孙綝（自固/作威）。
- 诸葛瑾按新文本更新：缓释改为“观看你的手牌并选择一张代替判定牌”，弘援改为“每阶段限一次，一次获得至少两张牌后交给至多两名角色各一张”，明哲改为“出牌阶段外失去红色牌后展示并摸一张”。
- 洛书池 168 → 184 名，按定位插入：辅助 +马忠/许劭，牌差 +骥李典/孟达/罗宪/族吴苋/势孙綝/郑浑/界凌统，菜刀 +SP赵云/SP马超/谋姜维，直伤 +胡班，控制 +满宠/牵招/张华/屈晃。
- 新增头像映射：`huban`、`mazhong`、`mengda`、`luoxian`、`zhanghua`、`quhuang`、`xushao`、`machao_sp`、`zhaoyun_sp`、`jiangwei_mou`、`wuxian_zu`、`sunchen_shi`、`lidian_ji`、`lingtong_jie`；`lidian_jie` 改用 `lidian.jpg`。
- 满宠、牵招、郑浑暂无原画，头像回退为姓名首字。

### 2026-11-09 按类别重排洛书池

- 洛书池武将 168 名，按 辅助/牌差/菜刀/直伤/控制/肉盾/回复 的顺序重排，同类保持原有相对顺序。
- 非洛书池武将位置不变。
- 删除的批次注释：

  - `// 洛书版扩展（二）：新武将`
  - `// 洛书版扩展（二）：界武将`
  - `// ── 洛书版扩展（三）：界将升级 ──`
  - `// ── 洛书版扩展（四）：新增武将 ──`
  - `// ══ 洛书版扩展（五）：新增武将 ══`
  - `// 洛书版扩展（九）：新增武将`

### 2026-11-13 洛书扩充武将（第三批：神司马懿 / 界许劭）

第三批补齐最后两名新将。至此本轮 8 个新将（含界严颜为修改）全部落地，武将定义、将池、定位表、原画（6 张 png/jpg 已转 webp 挂到 `generalImages.ts`）均已就绪。

- 神司马懿（`simayi_shen`，4 血男魏）：忍戒、拜印、连破 + 由拜印授予的极略与五个子技能。
  - 忍戒（锁定）：受到伤害后 / 弃牌阶段弃置手牌后，获得等量的「忍」标记。
  - 实现口径：受伤在 `dealDamage` 落伤后累加 `renjieMarks`；弃牌在 `turn-manager.ts` 的 `handleDiscard` 里按实际弃置张数累加。
  - 拜印（觉醒）：准备阶段若「忍」≥4，减 1 点体力上限并获得【极略】。
  - 实现口径：`runTurnStart` 的准备阶段分支判定，`grantJilue` 把 `simayi_shen_jilue` 与五个子技能一起写进 `acquiredSkills`。
  - 连破：一名角色的回合结束时，若你本回合杀死过角色，你可以执行一个额外的回合。
  - 实现口径：`recordKill` 时写 `lianpoKillTurn = turnSerial`；`advanceAfterTurn` 在放权之前检查该字段并直接 `runTurnStart` 进入额外回合。
  - 极略：每发动 1 次移去 1 枚「忍」，对应子技能各自挂到原有钩子：
    - 制衡：主动技能（出牌阶段限一次），移去 1 枚「忍」，弃任意张牌摸等量牌，弃光手牌再额外摸一张。
    - 集智：使用非转化锦囊牌结算结束后询问，移去 1 枚「忍」摸一张牌。
    - 放逐：受到伤害后询问，选择一名其他角色，移去 1 枚「忍」令其摸「你已损失体力值」张牌并翻面。
    - 鬼才：判定介入候选里加入 `simayi_shen_guicai`（要求「忍」>0 且手牌非空），实际改判时扣 1 枚「忍」。
    - 完杀：`wanshaOwner` 判定扩展为「拥有 `simayi_shen_wansha` 且当前「忍」>0」，效果与贾诩【完杀】同一条禁桃逻辑。
  - 简化说明：①五子技能在拜印后常驻授予，不按「本回合只能选一项」切换，只以「忍」为唯一代价；②【完杀】作为锁定效果不额外扣「忍」；③【放逐】的翻面用 `flipped` 取反，不处理叠加多层的极端情况；④【连破】的额外回合自动执行、不弹确认询问。
- 界许劭（`xushao_jie`，3 血男群）：盈门、评鉴。
  - 盈门（锁定）：游戏开始时将「剩余武将牌堆」随机四张武将牌置于武将牌上称为「访客」；回合开始时补至四张。
  - 实现口径：`refillYingmenVisitors` 在 `local-match.ts` 开局初始化与 `runTurnStart` 的回合开始各调用一次；「剩余武将牌堆」取当前将池中未在本局上场、且尚未成为「访客」的武将 id，存入 `yingmenVisitors`。
  - 评鉴：你可以于对应时机发动「访客」的一个锁定技或无类型标签技能，然后选择一项：1.移去该「访客」并摸一张牌；2.移去另一张「访客」。
  - 实现口径：主动技能入口（`handleUseSkillImpl` 在技能 id 归一化**之前**单独分派，避免 `xushao_jie_pingjian` 被折成旧【评荐】`xushao_pingjian`）。询问列出所有「访客」的「锁定技或无类型标签（PASSIVE）」技能（`action` 形如 `pingjian:<武将id>:<技能id>`），选定后把技能写进 `acquiredSkills` 并记入 `xushaoJieGrants`；随后询问移去该「访客」并摸一张、或移去另一张「访客」（后者再弹一次选择，`action` 形如 `remove:<武将id>`，最弱的排在前面）。
  - 不限发动次数：每次评鉴都会移去一张「访客」，由访客数量自然限次（每回合最多 4 次）。
  - 简化说明：①「访客」来自本局武将池（`state.poolVersion`）而非真实的武将牌堆，被移去后不回收；②`xushaoJieGrants` 记录所有尚未失效的授予技能，每项发动一次即从 `acquiredSkills` 移除，未发动的在下次自己回合开始时统一清空；③评鉴技能池只收锁定技与无类型标签（PASSIVE）技能；④「移去另一张访客」的候选按 `visitorWeakness` 降序排列（最弱在前），由玩家或 AI 选择。
- 状态位：`shared/src/index.ts` 新增 `renjieMarks`、`lianpoKillTurn`、`yingmenVisitors`、`xushaoJieGrants`（均可选、带中文注释）。
- 界面：`ACTIVE_SKILLS_FOR` 新增 `simayi_shen`（制衡，`requireAcquired`）与 `xushao_jie`（评鉴）。
- AI：权重表补 `simayi_shen_*` 与 `xushao_jie_*`；极略·集智默认发动、制衡只换废牌、放逐只挑手牌极少的队友、评鉴优先拿锁定技、覆斗/渐专沿用第二批决策。
- 己方检查：`_checks.ts` 新增「洛书扩充：神司马懿 / 界许劭」16 条，覆盖忍戒两处累加、拜印觉醒与六项技能授予、极略·制衡的扣「忍」与弃光手牌额外摸牌、「忍」不足时拒绝发动、极略·集智的询问与结算、盈门补至四张且不含在场武将、评鉴的授予/移去/摸牌与回合结束失效。
- 汇总：本轮自检 1011 条全部通过（基线 937 → 1011），`tsc -b` 0 错误。

### 2026-11-13 族陈群 / 族陈泰

- 族陈群（`chenqun_zu`，3 血男魏）：革制、明典、士则。
  - 革制：每回合限一次，当你或你攻击范围内的角色受到伤害后，若伤害来源不为你，你可以弃置你与伤害来源各一张牌，且可分配这些牌。若两张牌类别不同，你与伤害来源本回合只能使用这些类别的牌。
  - 实现口径：`triggerExpansionDamageHooks` → `handleZuDamageHooks` 判「受害者是你或在你攻击范围内、来源不是你、双方均有牌、本回合未发动」；确认后先由你选自己一张牌（唯一则自动），伤害来源的一张由引擎按保留价值最低自动取，再逐张弹出分配询问（`chenqun_zu_gezhi_give`，可交给任意存活角色或不分配）。类别不同时给双方写 `gezhiLockTurn` / `gezhiLockCategories`，`handleUseCardImpl` 按 `state.turnSerial` 校验。
  - 明典：出牌阶段或受到伤害后，可重铸任意张基本牌（每轮每个牌名限一次）；若重铸了本回合使用过的牌名，获得一张手牌中未拥有牌名的基本牌。
  - 实现口径：主动技直接结算（`resolveMingdian`），受伤后由 `askSkill` 询问再进入 `SKILL_PICK_CARD` 选牌；牌名记录放在 `mingdianNames` + `mingdianRound`（`currentRound`），「本回合用过的牌名」由 `noteExpansionCardUsed` 写入 `usedCardNamesThisTurn`；获得的新基本牌从牌堆中按「牌名不在手牌」检索。
  - 士则（锁定）：你于回合内使用牌首次被响应后，令一名同族角色攻击范围+1，直到其下次受到伤害。
  - 实现口径：闪避成功（`handleDodgeSucceededAfterRemoval`）与锦囊被无懈（`resolveNegateWindow`）各调一次 `maybeShize`，以 `shizeTurn === turnSerial` 去重；「同族」按武将名姓氏判定（去掉族/界/SP/谋/竞/转/神 等前缀后比较首字），加成写入 `shizeBonus` 并在 `getAttackRange` 计入，受伤时清零。
- 族陈泰（`chentai_zu`，4 血男魏）：奋剑、动虚、士则。
  - 奋剑：出牌阶段每项限一次，视为对一名角色使用【杀】；该角色攻击范围须小于/等于/大于你；若选择角色与上次不同须先弃一张牌；此【杀】造成伤害后本回合攻击范围-1（至多减至0）。
  - 实现口径：主动技先校验目标，按双方「自身攻击范围」筛出本阶段未用过的比较项，再弹选项（`chentai_zu_fenjian_choice`）选择后 `useVirtualSlash`；`fenjianUsed` 按阶段键重置，`fenjianLastTarget` 跨回合保留；伤害结算时把 `fenjianRangePenalty + 1`，`getAttackRange` 中与 `shizeBonus` / `dufengBonus` 合并后下限为 0。
  - 动虚（转换技）：出牌阶段限一次。阳：将装备区一张牌置于其他角色装备区（替换原装备）；阴：将手牌摸至攻击范围（至多5）。然后选择视为使用一张【闪】或令你被抵消的【杀】依然造成伤害。
  - 实现口径：阳形态未选牌时自动取保留价值最低的装备，替换下的原装备进弃牌堆；阴形态按 `ownAttackRange` 补至上限；随后弹二选一，「pierce」写 `dongxuPierceTurn`，在 `handleDodgeSucceededAfterRemoval` 中抵消后仍按 `calcKillDamage` 结算伤害并清标记。
- 状态位：`shared/src/index.ts` 新增 `gezhiTurn`、`gezhiLockTurn`、`gezhiLockCategories`、`gezhiDistributeIds`、`mingdianNames`、`mingdianRound`、`usedCardNamesThisTurn`、`shizeTurn`、`shizeBonus`、`fenjianUsed`、`fenjianPhaseKey`、`fenjianLastTarget`、`fenjianCardId`、`fenjianRangePenalty`、`dongxuYang`、`dongxuPhaseKey`、`dongxuPierceTurn`（均可选、带中文注释）。
- 界面：`ACTIVE_SKILLS_FOR` 新增 `chenqun_zu`（明典）与 `chentai_zu`（奋剑、动虚）；`generalImages.ts` 挂 `chenqun_zu.png` / `chentai_zu.png`。
- AI：革制只在来源为敌人且自己有牌可弃时发动；明典手里有基本牌即发动；革制分配优先留给自己、否则给手牌最少的队友；士则优先给有【杀】的己方角色；动虚有【杀】时选「依然造成伤害」。
- 己方检查：`_checks.ts` 新增「族陈群 / 族陈泰」20 条，覆盖革制询问/选牌/分配/类别限制、明典的重铸与获得新牌名基本牌/同名每轮限一次、士则的询问/加成/受伤清除、奋剑的比较选项/视为出杀/伤害后减范围、动虚的移装备/形态切换/依然造成伤害/阴形态摸牌。
- 汇总：`tsc -b` 0 错误，`npm run check` 全部通过。

### 2026-11-14 族钟氏（族钟会 / 族钟毓 / 族钟繇）

本轮只补技能：三名武将的定义、原画（webp）、乱斗池（+3，共 196）、定位表均由上一轮完成，未改动。新增文件 `client/src/engine/card-name-length.ts` 提供「牌名字数」工具（`cardNameLength` / `cardNameLengthOf`，导出给技能与检查复用）：杀/火杀/雷杀/闪/桃/酒=1、决斗/火攻/闪电=2、过河拆桥/顺手牵羊/无中生有/南蛮入侵/万箭齐发/桃园结义/五谷丰登/借刀杀人/乐不思蜀/兵粮寸断/铁索连环/无懈可击=4，装备按装备名文字数（八卦阵=3、赤兔类坐骑=2、诸葛连弩=4、青龙偃月刀=5…）。

- 族钟会（`zhonghui_zu`，4 血男魏）：迂志、挟术、保族。
  - 迂志（锁定）：①每轮开始展示并标记一张手牌，摸「牌名字数」张；②每轮结束弃置标记牌，若本轮使用牌数或上一轮因此摸的牌数小于 X，二选一（1 点雷电伤害 / 失去【保族】）。
  - 实现口径：每轮开始/结束挂在 `turn-manager.ts` 的 `startNewRound`——进入函数时先结算上一轮的「每轮结束」（`triggerYuzhiRoundEnd`），`roundNumber++` 之后结算「每轮开始」（`triggerYuzhiRoundStart`）。标记牌 id 记 `yuzhiMarkedCardId`、X 记 `yuzhiX`、上一轮摸牌数记 `yuzhiPrevDraw`、本轮用牌数记 `roundCardsUsed`（`noteExpansionCardUsed` 累加、每轮开始清零）。②的二选一用 `SKILL_ACTIVATE_CONFIRM` + `options`，选「thunder」走 `dealDamage(..., {nature:'thunder'})`，选「lose_baozu」把 `zhonghui_zu_baozu` 写进 `lostSkills`（`hasSkill` 会因此返回 false）。
  - 简化说明：①「每轮开始/结束」按大回合号变化点（`startNewRound`）结算，而不是精确判定「本轮第一个回合开始 / 最后一个回合结束」；②展示哪张手牌由引擎自动挑牌名字数最大的一张，不弹选择；③第 1 轮没有「上一轮」，该分支不参与判定（只按「本轮使用牌数 < X」触发）；④两条件按原文用「或」（任一小于 X 即触发）。
- 族钟毓（`zhongyu_zu`，3 血男魏）：捷谏、惶汗、保族。
  - 捷谏：使用非装备牌指定目标后，若此牌为本回合使用的第 X 张牌（X 为此牌牌名字数），可令其中一名目标角色摸 X 张牌。
  - 实现口径：`noteExpansionCardUsed` 里统计 `usedCardsTurnNoResponse`（只计「使用」，不含打出/响应），累加后等于牌名字数时 `askChooseTarget`（候选为此牌的目标）。因 `askChooseTarget` 是追加，询问排在【闪】响应之后。
  - 惶汗：受到牌造成的伤害后，摸牌名字数张牌、弃已损失体力值张牌；本回合第 2 次发动起复原【保族】。
  - 实现口径：`handleZhongshiDamageHooks` 判定「伤害牌名字数 > 0」（无伤害牌的伤害不触发），确认后 `resolveHuanghan` 摸/弃并累加 `huanghanCount`（按 `turnSerial` 分回合），次数 > 1 时用 `restoreLimitedSkill` 从 `usedLimitedSkills` 移除对应【保族】。
  - 简化说明：弃牌由引擎挑保留价值最低的，不弹选牌。
- 族钟繇（`zhongyao_zu`，3 血男魏）：承启、诫厉、保族。
  - 承启：可将至少两张手牌当任意一张「牌名字数 ≤ X」的基本牌/普通锦囊使用（本回合用过的牌名除外，X 为这些牌的牌名字数之和）；牌名字数等于 X 时令一名角色摸一张牌。
  - 实现口径：出牌阶段主动技（`handleZhongshiActiveSkill` → `handleChengqi`），先校验 ≥2 张手牌并算出 X，再用 `SKILL_ACTIVATE_CONFIRM` + `options` 列出合法牌名（选定后才把实体牌置入弃牌堆，放弃则不消耗）；自指牌名（桃/酒/无中生有）与群体锦囊立即结算，单目标牌名再走 `SKILL_CHOOSE_TARGET` 选目标；结算复用 `useVirtualSlash` / `handleTrickCard(cardIdx = -1)`。
  - 简化说明：①可选牌名只开放【闪】【无懈可击】以外的 5 张基本牌，与延时锦囊以外、引擎入口为单目标的普通锦囊（决斗/火攻/无中生有/过河拆桥/顺手牵羊/南蛮入侵/万箭齐发/桃园结义/五谷丰登）；【借刀杀人】（需两名目标）与【铁索连环】（逐目标结算）未开放；②「令一名角色摸一张牌」默认令自己摸，不弹选人；③「本回合使用过的基本牌或普通锦囊牌除外」用 `usedCardNamesThisTurn` 判定。
  - 诫厉：结束阶段，观看一名角色手牌中牌名字数最大的牌，然后可用其中任意张交换牌堆顶的 Y 张牌中的等量张（Y 为本回合使用过的牌中牌名字数的最大值）。
  - 实现口径：`runEndPhaseSkills` 末尾（励战之前）调 `triggerJieliEnd`，Y 由 `usedCardNamesThisTurn` 的最大牌名字数算出；确认后选观看对象，`applyJieli` 取该角色「牌名字数最大」的手牌与牌堆顶等量交换（目标的手牌置顶、牌堆顶的等量牌进其手牌）。
  - 简化说明：①「观看」只在日志记张数与字数，不公开具体牌名；②交换张数自动取上限 `min(该字数的手牌数, Y, 牌堆数)`，交换哪几张由引擎挑（保留价值最低者先交出去），不弹「任意张」选择。
- 保族（三名各一份，限定技）：当一名同族角色进入濒死状态时，可以令其横置并回复 1 点体力。
  - 实现口径：`enterDyingState` 末尾（仁心询问之后）调 `maybeBaozu`，以 `sameClan` 判同族、`usedLimitedSkills` 判限定技，询问用 `unshift` 插到求桃之前；确认后标记限定技已用、`chainGeneral` 横置、`recoverHp` 回复 1 点（求桃询问在体力 > 0 时自动跳过）。
- 状态位：`shared/src/index.ts` 新增 `yuzhiMarkedCardId`、`yuzhiX`、`yuzhiPrevDraw`、`roundCardsUsed`、`usedCardsTurnNoResponse`、`xieshuDisabledTurn`、`xieshuUsedTurn`、`huanghanCount`、`huanghanTurn`、`chengqiX`、`chengqiName`（均可选、带中文注释）。
- 界面：`ACTIVE_SKILLS_FOR` 新增 `zhongyao_zu`（承启，可选任意张手牌）；诫厉、保族、迂志、挟术、惶汗、捷谏都在既有待响应面板里结算，不需要新按钮。
- AI：权重表补 `zhonghui_zu_*` / `zhongyu_zu_*` / `zhongyao_zu_*`，抓将梯度补三名武将；决策上——迂志体力 > 1 时选雷电伤害（保【保族】）、挟术已受伤且手牌够付代价才发动、惶汗必发动、保族对同族必发、诫厉看手牌最多的自己人、承启按「桃 > 无中生有 > 决斗 > 顺手牵羊 > 过河拆桥 > 火攻 > 杀 > …」挑牌名并优先打残血敌人，出牌阶段有 3 张以上手牌时会主动发动承启。
- 己方检查：`_checks.ts` 新增「族钟氏（2026-11-14）」20 条，覆盖牌名字数表、迂志的标记/摸牌/弃置/二选一与雷电伤害、挟术的询问与横置换牌、惶汗的两段结算与第 2 次复原【保族】、保族的濒死询问/横置回血/限定技标记、捷谏的「第 X 张牌」询问与令目标摸牌、诫厉的询问/选人/交换牌堆顶、承启的牌名字数限制/选目标/等值摸牌。
- 汇总：`tsc -b` 0 错误，`npm run check` 1060 条全部通过（基线 1033 → 1060）。
- 遗留：`generals.ts` 里族钟会的技能名写作「抉术」、族钟毓的写作「慑汗」（原文为「挟术」「惶汗」），按「不改 generals.ts 技能文字」的约束未动，只有 id 是正确的（`zhonghui_zu_xieshu` / `zhongyu_zu_huanghan`）。

### 2026-11-14 族王氏（族王浑 / 族王沦 / 族王广）

本轮只补技能：三名武将的定义、原画（`public/generals/`，已登记到 `generalImages.ts`）、乱斗池（+3，共 199）、定位表均由上一轮完成，未改动。三名武将共用宗族技【中流】（`wangling_zu_zhongliu`），沿用族王凌已有的实现，未重复注册。

- 族王浑（`wanghun_zu`，3 血男魏）：抚循、沉雅、中流。
  - 抚循：出牌阶段限一次，选择获得一名其他角色一张手牌，或交给一名其他角色一张手牌；若其手牌数与你相同且于本阶段仅以此法变化过，可将一张牌当任意一张基本牌使用。
  - 实现口径：主动技走 `handleUseSkillImpl` 的 `wanghun_zu_fuxun`（`startFuxun`），先按「有牌可拿 / 有牌可给」生成选项（`SKILL_ACTIVATE_CONFIRM` + `options: fuxun_gain / fuxun_give`），再选人（`wanghun_zu_fuxun_target`）。获得一张手牌由引擎随机取；交出时弹 `wanghun_zu_fuxun_give`（`SKILL_PICK_CARD`）选牌。两种方式结算后都调用 `offerFuxunConvert` 判定转化条件：转化询问 `wanghun_zu_fuxun_convert` 提供【杀】（受伤时另有【桃】）与【酒】，选定后从手牌挑一张作为代价（`wanghun_zu_fuxun_convert_cost`），【酒】直接醉、【桃】直接回复，【杀】再选一名攻击范围内的目标并 `useVirtualSlash`（代价牌置入弃牌堆）。
  - 简化说明：①「本阶段仅以此法变化过」用阶段开始时的手牌数快照（`phaseStartHandCount`）近似——要求双方当前手牌数相等、且你相对快照 +1 / 对方 -1（给对方牌时相反）；阶段内还有摸牌/弃牌等变化时不会误触发，但若有与本法张数相同、方向相反的其他变化则无法区分；②【杀】只受距离限制，按普通【杀】结算。
- 族王沦（`wanglun_zu`，3 血男魏）：求心、简远、中流。
  - 求心：出牌阶段限一次，令一名其他角色选择【杀】或普通锦囊牌；若如此做，当你对其使用的下一张该类型牌结算结束后，视为对其使用一张另一类牌（声明【杀】→任意普通锦囊；声明锦囊→【杀】）。
  - 实现口径：主动技走 `wanglun_zu_qiuxin`（`startQiuxin`）→ 选目标（`wanglun_zu_qiuxin_target`）→ 目标本人二选一（`wanglun_zu_qiuxin_choice`，选项 `qiuxin_slash / qiuxin_trick`），把 `qiuxinTargetIndex` 与 `qiuxinDeclared` 记在使用者身上。命中判定在 `triggerUseCardResolvedHooks` 开头的 `maybeQiuxinResolve`：此牌目标包含约定目标且类别匹配时清空记录，并压一条 `wanglun_zu_qiuxin_reward`。声明【杀】时提供【过河拆桥】/【决斗】/【顺手牵羊】三选一（`reward_trick:*`），声明锦囊时提供【杀】（`reward_slash`，`useVirtualSlash`）。
  - 简化说明：①「任意一种普通锦囊牌」只开放引擎已有的单目标普通锦囊（过河拆桥/决斗/顺手牵羊），视为使用会经过无懈可击窗口，并遵守【帷幕】【空城】与「无牌可弃」的校验；②判定在牌的结算钩子末尾触发（与其他「结算结束后」技能同一时机），无持续时间限制——约定一直保留到打出匹配牌或目标阵亡。
- 族王广（`wangguang_zu`，3 血男魏）：离论、见机、中流。
  - 离论：出牌阶段限一次，重铸两张牌名相同的牌（每种牌名每回合限一次），然后可以使用其中一张。
  - 实现口径：主动技走 `wangguang_zu_lilun`（`startLilun`）→ 选两张同名牌（`wangguang_zu_lilun_pick`，候选牌已按「未在本回合重铸过的牌名」过滤）→ `resolveLilunRecast` 校验牌名相同且本回合未用过后弃两张、摸两张，并记录到 `lilunNames` / `lilunTurn`，随后压 `wangguang_zu_lilun_use` 提供「使用其中一张」。使用走 `useLilunCard`：把牌从弃牌堆取回手牌，依次尝试对其他每名存活角色、自己、无目标三种方式 `dispatchCardUse`；【杀】类临时 +1 次数配额并在尝试后还原；最终未能使用则放回弃牌堆。
  - 简化说明：「然后你可以使用其中一张」的选目标由引擎按固定顺序尝试（先敌方/其他角色，再自己，最后无目标），不在界面额外弹选人；装备牌/【闪】这类无法主动使用的牌会被回收到弃牌堆。
  - 见机（限定技）：一名角色的回合结束时，若与其相邻的角色本回合未使用过牌，你可以与其各摸一张牌；若未成为过【杀】或【决斗】的目标，你可以视为使用一张【杀】。
  - 实现口径：`turn-manager.finishTurn` 在承诏之后、标记 `hasActed` 之前调 `triggerJianjiTurnEnd`，按回合角色的相邻存活座位（`adjacentAliveIndices`，环形、跳过阵亡）检查 `usedCardTurnSerial` / `targetedBySlashDuelTurn` 是否等于本回合序号；满足任一项即给每名持【见机】的存活角色压确认询问（`wangguang_zu_jianji`，`jianjiTurnIndex` 记录回合角色座位）。确认后 `resolveJianji` 标记限定技已用：对每个「本回合未使用过牌」的相邻角色，双方各摸一张（相邻者恰为自己时只摸一张）；再对第一个「本回合未成为【杀】/【决斗】目标」的其他相邻角色 `useVirtualSlash`。
  - 简化说明：①「未使用过牌 / 未成为目标」按全局回合序号记录（`dispatchCardUse` 与 `useVirtualSlash` 写入），不区分主动使用与响应打出；②摸牌与视为【杀】两项按原文一并结算（不额外二选一），视为【杀】仍受距离与响应限制。
- 沉雅（族王浑）/ 简远（族王沦）：当一名角色发动「出牌阶段限一次」的技能后，可令其重铸任意张牌名字数为 X 的牌（X 分别为其手牌数 / 本阶段使用的牌数）。
  - 实现口径：`handleUseSkill` 在主动技成功结算后调 `triggerJianyuanChenya`，用 `getSkillDefById` 判断该技能是否为主动技（`type === ACTIVE` 或 `trigger === ACTIVE`）。对每名持【沉雅】/【简远】的存活角色，若技能发动者的手牌里存在牌名字数恰为 X 的牌，则 `askSkill(..., immediate = false)` 询问（排在队列末尾）；确认后由技能发动者选牌（`wanghun_zu_chenya_pick` / `wanglun_zu_jianyuan_pick`，候选为该字数的牌）重铸等量张。
  - 简化说明：①X 在询问时取快照；②「任意张」上限为所有符合条件的牌（`count = candidates.length`），可全选；重铸牌由 `card-name-length.ts` 的 `cardNameLength` 判定字数。
- 状态位：`shared/src/index.ts` 的 `GeneralInstance` 新增 `phaseStartHandCount`、`qiuxinTargetIndex`、`qiuxinDeclared`、`lilunNames`、`lilunTurn`、`usedCardTurnSerial`、`targetedBySlashDuelTurn`（均可选、带中文注释）；`beginActionPhase` 为全场角色写 `phaseStartHandCount`。
- 界面：`ACTIVE_SKILLS_FOR` 新增 `wanghun_zu`（抚循）、`wanglun_zu`（求心）、`wangguang_zu`（离论）；其余询问都在既有待响应面板里结算，不需要新按钮。
- AI：权重表补 `wanghun_zu_*` / `wanglun_zu_*` / `wangguang_zu_*` / `wangling_zu_zhongliu`；抚循优先拿手牌最多的敌人（交给队友时挑手牌最少的），求心挑最值得压制的敌人，离论在有未重铸同名牌对时发动并自动选两张价值最低的同名牌；沉雅/简远自动确认；目标选择的决策按「敌人优先、手牌/体力」排序。
- 己方检查：`_checks.ts` 新增「族王氏（2026-11-14）」25 条，覆盖抚循的获得/交出与转化条件（含转化【酒】）、求心的目标声明与奖励视为【过河拆桥】、离论的重铸/使用/每牌名每回合限一次、见机的限定询问/各摸一张/视为【杀】、沉雅与简远的触发与字数校验。
- 汇总：新增代码 `tsc -b` 0 错误（仅剩未跟踪的临时文件 `src/engine/_probe-tmp.ts` 既有报错）；主检查脚本 830 条、`npm run check` 全部脚本合计 1084 条全部通过。

### 2026-11-14 族吴苋 / 族荀采 / 族荀谌

本轮给族吴苋（`wuxian_zu`，已有移荣/贵相）补【穆荫】，新增族荀采（`xuncai_zu`）、族荀谌（`xunchen_zu`）两名武将（乱斗池 +2，共 201）；原画已登记到 `generalImages.ts`，定位表分别记为 `burst` / `control`，标签记为 `damage + core` / `control + core`。另外补上了上一批遗漏的族王广（`wangguang_zu`）定义——此前 `BRAWL_POOL_IDS`、定位表、AI、自检都已引用该 id，但 `GENERALS` 中没有定义，构建本地对局时 `getGeneralById` 返回 undefined 会直接抛错。

- 族吴苋（3 血女蜀）：穆荫。
  - 穆荫：回合开始时，可以令一名手牌上限不为全场最大的同族角色手牌上限 +1。
  - 实现口径：`turn-manager.runTurnStart` 在准备阶段询问队列最前面调 `triggerMuyinTurnStart`；候选为存活同族（`sameClan`）且当前 `getHandLimit` 小于全场存活角色最大值的角色（含自己）。选定后累加 `muyinBonus`，`getHandLimit` 把 `muyinBonus` 计入；结算后用 `continueFromPrepPhase` 继续准备阶段（若后面还有其它准备阶段询问，它会自行等待）。
  - 简化说明：「不为全场最大」按当前手牌上限比较，加成可叠加；没有候选时不询问，放弃则不加成。
- 族荀采（`xuncai_zu`，3 血女魏）：烈誓、点盏、还阴、蹈节。
  - 烈誓：出牌阶段，选择一项执行：1.废除判定区并受到 1 点火焰伤害；2.弃置所有【闪】；3.弃置所有【杀】。然后令一名其他角色在其余两项中选择一项执行。
  - 实现口径：主动技 `handleXunZuActiveSkill` → `startLieshi`（`SKILL_ACTIVATE_CONFIRM`，`options` 为三项）。①清空判定区、置 `abolishedJudgeZone = true`，并以无来源 `dealDamage(..., { nature: 'fire' })` 造成 1 点火焰伤害；②③把对应手牌全部置入弃牌堆。随后 `continueLieshi` 用 `SKILL_CHOOSE_TARGET` 选其他角色，再给目标压一条 `xuncai_zu_lieshi_choice`，其选项只含剩余两项。
  - 简化说明：原文对目标只写「选择其他两项中的一项」，实现按官方口径让目标**执行**所选项；判定区已废除后仍可再选①（只再受 1 点火焰伤害）。
  - 点盏（锁定）：每轮第一次使用一种花色的牌后，依次横置此牌的唯一目标、重铸此花色的所有手牌；若两项均执行则摸一张。
  - 实现口径：`maybeDianzhan` 挂在结算钩子上，用 `dianzhanRound`（= `state.roundSerial`）与 `dianzhanSuits` 记录本轮已触发的花色。目标唯一时 `chainGeneral` 横置（已横置也算“执行”）；然后把该花色手牌全部置入弃牌堆并摸等量牌，两项都执行时再摸一张。
  - 简化说明：②视为总能执行（没有该花色手牌时重铸 0 张），因此奖励摸牌实际只取决于横置一项是否成立。
  - 还阴（锁定）：进入濒死状态时，将手牌摸至四张。
  - 实现口径：`enterDyingState` 在记录濒死日志之后、求桃询问之前结算，手牌不足 4 张时摸到 4 张。
  - 蹈节（锁定）：每回合第一次使用非伤害普通锦囊牌结算结束后，选择一项：1.失去 1 点体力；2.失去一个锁定技。然后令一名同族角色获得此牌。
  - 实现口径：`maybeDaojie` 已泛化为识别任意 `*_daojie`（族荀攸沿用同一实现）；排除伤害类普通锦囊（`DAOJIE_DAMAGE_TRICKS`），按 `daoJieTurn === turnSerial` 限每回合一次。选项优先提供「失去【蹈节】自身」，没有其它锁定技时只给自身。获得此牌的结算在响应 case 里：从弃牌堆取回，交给第一个拥有 `*_daojie` 的存活同族；没有同族时自己收回。
  - 简化说明：「失去哪个锁定技」由引擎自动选择（优先【蹈节】），「交给哪名同族」也自动取第一名符合条件的角色，均不弹选择。
- 族荀谌（`xunchen_zu`，3 血男魏）：三恇、卑势、蹈节（同为通用宗族技实现）。
  - 三恇（锁定）：每轮首次使用一种类别的牌后，令一名其他角色交给你至少 X 张牌并获得你使用的牌（X 为其满足的条件数：场上有牌、已受伤、体力值小于手牌数）。
  - 实现口径：`maybeSankuang` 用 `sankuangRound` / `sankuangCategories` 按轮记录已触发的牌类别（基本牌/锦囊/装备），`SKILL_CHOOSE_TARGET` 选其他角色；`resolveSankuang` 用 `sankuangConditionCount` 计算 X（装备区/判定区有牌、已受伤、体力小于手牌数），目标交出 `min(X, 手牌数)` 张保留价值最低的牌，然后从弃牌堆（若不在弃牌堆则从使用者装备区）取回所用牌交给目标。
  - 简化说明：交哪几张由引擎自动挑最低价值手牌；「场上有牌」按目标装备区 + 判定区有牌理解；X 为 0 时不交牌但仍结算「获得所用牌」。
  - 卑势（锁定）：第一次发动「三恇」选择的角色失去最后的手牌后，回复 1 点体力。
  - 实现口径：`resolveSankuang` 在**首次**三恇结算时永久记录目标与交牌前手牌数（`beishiDesignated` / `beishiChosenIndex` / `beishiWatchHandCount`）；`syncCardState` 末尾的 `maybeBeishi` 观测到该角色手牌由 >0 变 0 时立即回复 1 点，但不清除点名，之后再次失去最后手牌仍可触发。
  - 简化说明：点名与轮次无关、跨轮保留；目标阵亡只停止观测，不重新点名；回复自动结算不弹询问；目标若在交牌瞬间失去最后手牌也能触发（先记快照再交牌）。
- 状态位：`shared/src/index.ts` 的 `GeneralInstance` 新增 `muyinBonus`、`dianzhanSuits` / `dianzhanRound`、`sankuangCategories` / `sankuangRound`、`beishiDesignated` / `beishiChosenIndex` / `beishiWatchHandCount`（均可选、带中文注释）。
- 界面：`ACTIVE_SKILLS_FOR` 新增 `xuncai_zu`（烈誓）；穆荫、点盏、还阴、蹈节、三恇、卑势都在既有待响应面板里结算，不需要新按钮。
- AI：`SKILL_WEIGHTS` 补 `wuxian_zu_muyin`、`xuncai_zu_*`、`xunchen_zu_*`；蹈节在体力 ≤2 时选择失去锁定技、否则失去体力；烈誓的使用者与目标都按「零代价优先（没有闪/杀就弃对应的牌）→ 体力充足时废除判定区」决策；三恇选敌方手牌最多者；出牌阶段有零代价烈誓选项、或体力 ≥3 且判定区未废除时会主动发动烈誓。
- 己方检查：`_checks.ts` 新增「族吴苋 / 族荀采 / 族荀谌（2026-11-14）」25 条，覆盖穆荫的候选过滤与上限 +1、烈誓两侧的三选一/弃牌/废除判定区与火焰伤害、点盏的横置/重铸/每轮每花色一次、还阴摸至四张、蹈节的失去体力与同族收牌及每回合一次、三恇的 X 计数/收回所用牌/类别每轮一次、卑势的回血。
- 汇总：`tsc -b` 0 错误，`npm run check` 主脚本 855 条、全部脚本合计 1109 条全部通过（基线合计 1084 → 1109）。

### 2026-11-14 界顾雍 / 界甄姬技能改写

按新规则改写两名界将的技能描述与实现，不新增武将、不改将池。

- 界顾雍（`guyong_jie`）：
  - 慎行：出牌阶段，你可以弃置两张牌，摸一张牌。
  - 实现口径：删除界版「限体力值次」的次数检查与「颜色不同摸两张」分支，与基础顾雍的行为完全合并——固定弃 2 张摸 1 张，不限次数（`skillsUsedThisTurn` 只做记录）。
  - 秉壹：每阶段限一次，当你的牌因弃置而置入弃牌堆后，你可以展示所有手牌，若这些牌颜色均相同，你与至多手牌数名角色各摸一张牌。
  - 实现口径：改为 `ON_DISCARD` 触发，挂在既有的弃置总钩子 `maybeZongxuan` 上（内部新增 `maybeBingyiDiscard`），因此弃牌阶段、过河拆桥/顺手牵羊/寒冰箭、`removeCardFromHandOrEquip` 等所有「因弃置进弃牌堆」的路径都会询问。用 `bingyiPhaseKey = 回合序号:阶段` 做每阶段一次；询问时按弃置后的手牌判定颜色，候选排除自己，`maxPicks` = 当前手牌数，响应后自己与所选角色各摸 1 张（可选 0 名，自己仍摸 1）。不再在结束阶段静态检查，`turn-manager` 的结束阶段秉壹块只保留基础顾雍。
  - 简化说明：X 按弃置后的手牌数取上限，且「你与至多X名角色」理解为「自己固定摸 1，再选至多 X 名其他角色各摸 1」；空手牌不触发。
- 界甄姬（`zhenji_jie`）：
  - 洛神：准备阶段，你可以进行判定，并获得生效后的判定牌，然后若你本次获得的牌颜色均相同，你可以重复此流程；你的手牌上限 +X（X 为你本回合因「洛神」获得的牌数）。
  - 倾国：你可以将一张黑色牌当【闪】使用或打出（沿用共享的 `zhenji_qingguo`，无实现改动）。
  - 实现口径：抽出 `resolveLuoshenJudge` 统一「准备阶段直接判定」与「鬼才/缓释介入后由 `performSkillJudge` 结算」两条路径。界版总是获得生效后的判定牌（不再要求黑色），用 `luoshenTurn` / `luoshenGainedCount` / `luoshenColors` 记录本回合洛神所得牌的颜色序列；牌堆非空且颜色序列全同时才继续询问 `zhenji_luoshen_continue`。手牌上限通过 `handLimitDelta` 每获得一张 +1（下个回合开始时由回合初始化清零），即「本回合因洛神获得的牌数」。
  - 基础甄姬保持原逻辑：仅黑色判定获得，红色停止并走【天妒】，不增加手牌上限。
- 界面：`ACTIVE_SKILLS_FOR` 修正 `guyong` 慎行描述（原描述误写成界版旧效果），并新增 `guyong_jie`（慎行，无次数限制）。
- AI：秉壹沿用目标处理器，AI 选友方至多 `maxPicks` 名；慎行的出价逻辑（手牌 ≥5 时弃两张最废牌）不变。
- 己方检查：`_checks.ts` 新增「界顾雍 / 界甄姬（2026-11-14）」21 条，覆盖慎行无次数限制且固定摸 1、秉壹的弃置触发/每阶段一次/放弃后同阶段可再次询问/候选与上限/自己与目标各摸 1/非弃牌阶段不推进回合/弃牌阶段放弃后结束回合/颜色不同不触发/结束阶段不再触发、界洛神的获得红牌/同色连判/异色停止/上限 +X、基础顾雍结束阶段秉壹保留、基础洛神的红停黑得且不加上限。
- 汇总：`tsc -b` 0 错误，`npm run check` 主脚本 878 条、全部脚本合计 1185 条全部通过。

### 2026-12-06 爬塔战斗改为纯座次回合

爬塔战斗仍复用统率三军的回合结构，第二轮起会出现「选择行动单元 / 主帅先动」面板；
爬塔没有冷暖色阵营、主帅 / 边锋，也没有行动单元选择。

- 现象：`GamePage` 仅在 `getRogueBattleStatus()` 有值时隐藏行动单元面板；爬塔会话状态丢失时
  会退回 3v3 面板。底层 `createRoguelikeBattle` 仍写 `GameMode.CLASSIC`、分配
  `COMMANDER / FLANK_A / FLANK_B`，并由 `autoPickRogueUnit` 替玩家选「主帅先动、边锋半轮」。
- 修复：`GamePage` 改用 `gameState.roomId === 'roguelike'` 判定爬塔，行动单元面板、让先提示、
  座位角色标签都按该判定隐藏；新增 `client/src/modes/Roguelike/rogue-turn.ts`，按存活角色
  `generals` 下标递增（逆时针）推进，一圈结束进入下一轮；`resumeAdvanceAfterTurn` 增加爬塔分支，
  删除 `autoPickRogueUnit`。虎牢关插入行动记录 `returnIndex`，结束后回到触发插入的常规座次。
- 验证：`_checks-roguelike.ts` 新增座次递增 / 一圈回绕 / 日志不出现行动单元、主帅、边锋、
  「大回合」断言；`node scripts/run-engine-checks.mjs checks/modes/Roguelike/_checks-roguelike.ts`
  与 `npm run check:selfplay-roguelike` 通过，`npm run check:regression` 退出码 0。
  `npm run check` 全量仍被既有原画资源检查（`checks/repo/_images-check.ts`）挡住，与本次改动无关。
- 胜利结算：爬塔战斗结束后不再在 `RoguelikePage.finishBattle` 里自动跳回地图，
  改由 `GameOverPage` 识别 `roomId === 'roguelike'`，只显示「继续」按钮（同时把
  「暖色方/冷色方」改为「我方/敌方」）；点「继续」回爬塔地图或通关页。
- 难度 0：新增最低难度，敌人无额外修正；每场战斗结算后己方 roster 全员回复 1 点体力，
  不超个人上限。难度选择列表与 `Difficulty` 类型同步扩到 `0..6`，`_checks-roguelike`
  增加「难度 0 不加敌人修正」「难度 0 战后己方全体回复 1 点体力」断言。
- 爬塔地图连线改为杀戮尖塔式点线：从节点中心沿直线连出，用 `stroke-dasharray` 的小圆点
  取代横平竖直的折线与贝塞尔曲线；已走过的边为高亮实线，可走的边为高亮点线，其余低对比度。
  节点卡片保持不透明底色，连线只从卡片边缘露出，不再穿过卡面。
- 开局流派不再由玩家选择：删掉「流派倾向」按钮组，主将流派由 `general-archetypes` 主分类
  经 `tacticAffinityOf` 隐式映射；选定主将后进入「初始战法三选一」，初始战法从全池抽取，
  选择完成后与主将流派合成 `tacticBias`（两者不同时以主将为准）。`_checks-roguelike`
  增加「主将流派隐式映射」「开局先做初始战法三选一」「不同流派以主将为准」断言。
- 爬塔地图顶栏新增「重开本局」，二次确认后清空当前 run、换新地图种子并回到开局选择；
  不影响其他模式。
- 按作者 2026-12-06 新版 `docs/design/roguelike-mode.md` 同步数值与流程：普通战斗 30 /
  精英 70 / 首领 120 / 事件 30 金币；删牌首删 48、后续 60，升级 90，加牌 50，普通/稀有战法
  80/140，普通/稀有招募 100/160，普通/稀有装备 60/100，普通/稀有额外手牌 50/90，技能 180。
  商店删牌 / 升级 / 加牌改为每店可重复购买，并补稀有装备、稀有手牌货位。
- 招募改为「有空位直接上阵，满员才进预备席」；武将下场时其额外技能回到 `skillPackage`，
  包裹里的技能可再装给任意上阵武将。第三幕首领胜利只结算金币并立即通关，跳过技能、招募与
  牌堆奖励。
- 补入文档附录的新加牌：寒冰剑 / 青釭剑 / 雌雄双股剑 / 诸葛连弩 / 白银狮子 / 仁王盾 /
  八卦阵 / 藤甲，全部走既有 `ADD_POOL` 构造检查。
- 【潜龙在渊】改为按空装备区计数（最多 +5），敌我两侧都按持有者装备区动态结算；
  【厚积薄发】改为摸牌数一半向下取整、至少 +1。
- 战前简报新增「上阵」顺序调整：1 号位固定主将，其余上阵武将可用 ↑ / ↓ 与相邻席位交换，
  开战时按调整后的顺序重建 BattleSpec，避免开局装备 / 技能数组错位。
- 敌方抽战法不再因为玩家已持有同名战法而跳过：同一战法敌我各可持有一份，同一阵营内仍不重复。
- 验证：`npx tsc --noEmit -p .batch/tsconfig.rogue.json`（只含 `src/`，绕开并行改动里的
  `_checks-brawl28.ts` 旧导出名）退出码 0；`_checks-roguelike.ts` 与
  `npm run check:selfplay-roguelike` 全部通过。
- 敌方战法池扩到 71 条（玩家 74 条中排除简政 / 屯田 / 抚恤），同一阵营仍不重复；
  新增的敌方钩子覆盖摸牌、出杀前、伤害增减、击杀 / 阵亡、闪避、铁索、无懈、治疗、
  判定与空手等结算点；零散但无战斗结算含义的条目（如犒军、卧薪尝胆）只保留在池内。
- 技能池补 `rarity` 字段：普通技能 180，限定 / 觉醒技默认稀有 260；商店分普通 / 稀有技能货位。
- 「事件：拾得新兵」不再展示完整加牌池：`deckAddChoice` 增加候选上限，事件只按当前随机游标
  抽 3 个不重复候选；商店加牌与战后奖励仍走完整池。`_checks-roguelike` 增加事件 3 选断言。
- 战斗内可查看战法与公有牌堆：`BattleSpec` / `RogueBrief` 带出 `warmTacticDetails` 与
  `publicDeck`（按牌名合并计数），`GamePage` 战况简报增加「查看详情 / 查看牌堆」只读弹层。
  `_checks-roguelike` 增加牌堆张数与战法详情完整性断言。
- 修复战前简报与实际战斗不一致：原来点「开战」会再调用一次 `battleSpecFor`，把敌人、敌方战法、
  装备重新随机一遍。改为 `reorderBattleSpec` 保留简报里的敌方配置，只按调整后的上阵顺序映射
  我方体力 / 技能数组和带下标的开局装备、额外手牌；`_checks-roguelike` 增加「调整顺序不会重抽
  敌人 / 战法」「我方数组同步换位」断言。
- 修复起始手牌按阵营混算：`createRoguelikeBattle` 原来把 `warmHand` / `stockpile` / 敌方
  `warmHandMinus` 算进双方共用的 `baseHand`，导致玩家拿到【招募后勤】时敌方也少 2 张起手。
  改为 `warmHand` / `coolHand` 分开计算，敌我战法只影响各自阵营；`_checks-roguelike` 增加
  「招募后勤只扣我方初始手牌」「敌方招募后勤只扣敌方初始手牌」断言。
- 群体锦囊方向改为只有统率三军可选：欢乐成双 / 斗地主 / 爬塔统一逆时针。`GamePage` 不再显示
  方向按钮，拖拽与点击都传 `counterclockwise`；引擎在非 `CLASSIC` 模式或
  `roomId === 'roguelike'` 时忽略 `extra.direction`。`_checks-roguelike` 增加「爬塔群体锦囊
  忽略顺时针参数」断言。

### 2026-12-06 承许攸 → SP许攸（id 与技能 id 一并改）

- `id: 'xuyou_cheng'` 改为 `id: 'xuyou_sp'`，三个技能 id 同步：`xuyou_sp_lipan`（离叛）/ `xuyou_sp_qingxi`（轻袭）/
  `xuyou_sp_jinmie`（烬灭）；显示名仍是 `SP许攸`。全仓 244 处引用一次改完（引擎、响应链、AI 报价、
  标签 / 流派 / 定位、将池名单、检查）。
- 改写的坑：`xuyou_chenglue`（许攸本体的【成略】）与旧 id 共享前缀，必须用负向前瞻
  `xuyou_cheng(?![a-zA-Z])` 替换，否则会变成 `xuyou_splue`。
- 原画随 id 对齐成 `xuyou_sp.webp`，共用表里那行（旧的 `xuyou_cheng: 'xuyou_sp'`）删掉。
- `_archetypes-check.ts` 主分类指纹 `2c8697cf → 85ca50f0`：分类与顺位没变，只是指纹里含 id。

### 2026-12-06 刘衿刘佩：`liujin_liupei` → `liujinliupei`

- 去掉 id 里的下划线，与「原画文件名 = 武将 id」的约定一致；技能 id 与全仓 160 处引用同步。
- 原画 `liujinliupei.webp` 本就存在（此前挂在共用表里借自己名字的图），改名后直接成为专属图，
  共用表那行删除。

### 更早的批次说明（原 generals.ts 中的注释）

### 2026-12-06 F-161 主动技选牌多选被一句死代码挡住（P2，已修复）

- **文本依据**：`generals.ts` 里【仁德】「你可以将任意张手牌交给其他角色」，【制衡】【直言】等同样是「任意张」，UI 却只让选一张。
- **修复前现象**：`handSelectionLimit` 在 `isActionPhase` 分支开头无条件 `return 1`，其后的「按技能放开到 Infinity」整段是死代码，`sunquan_zhiheng` / `liubei_rende` 等多选主动技点第二张牌会被直接忽略。
- **改动位置**：`client/src/pages/GamePage.tsx` 删掉该 `return 1`，恢复按技能分派；同时把界刘备的 `liubei_jie_rende` 补进 Infinity 与「单选目标」两处判断（仁德只交出，不追加目标）。
- **验证命令**：`tsc --noEmit` 退出码 0；`npm run check` 80/80；`npm run build` 通过；`npm run check:regression` 六个固定种子跑完整（输出 6 条、无错误字段）。

### 2026-12-06 三条技能改为「先选目标与手牌，再点确认」

- 崔琰【雅俊】、谋陆逊【诱进】：`activationInputsFor` 声明 `targetSelectOnActivate` / `cardSelectOnActivate`（对手 1 名、拼点牌 1 张），确认时直接带 `targetIndices` / `cardIds` 进拼点；拼点起手抽成 `pindianStartWithCard` 复用，参数不合法回落原来的两段式询问。
- 乱武响应出杀：询问上带 `targetSelectOnRespond` 与最近目标候选，客户端点角色即定目标，确认时一并提交 `targetIndex`，不再弹一次「选谁」。
- 断言：`_checks-skills-2b.ts`（雅俊）、`_checks-skills-1b.ts`（乱武）、`_checks-brawl17.ts`（诱进）。

### 2026-12-06 F-162 乱斗池第九批：神吕布 / 郝昭·整备（P2，已实现）

- **文本依据**：作者同日给出的武将牌文本——神吕布（狂暴 / 无谋 / 无前 / 神愤 / ☆无双）、
  郝昭追加「整备」（你或“镇骨”角色的结束阶段开始时二选一：失去 1 点体力摸两张 / 弃两张牌，
  若已受伤回复 1 点）。`generals.ts` 为权威文本，条目内实现按原文逐句落地。
- **新增武将**：`lvbu_shen`（神吕布，5 血群雄，菜刀），`BRAWL_POOL_IDS` 的「加伤」组 14 → 15；
  技能 id 复用已有的 `shenlvbu_kuangbao`（燔心授予的同一份狂暴）与 `lvbu_wushuang`（☆无双，
  与吕布共用的双闪/双杀判定），新增 `lvbu_shen_wumou` / `lvbu_shen_wuqian` / `lvbu_shen_shenfen`。
  旧版「无谋」（`shenlvbu_wumou`：弃 1 枚暴怒否则此牌无效）保持原样，燔心不受影响。
- **实现位置**：
  - `game-actions/brawl29-skills.ts`（新文件）：狂暴开局 +2、无前、神愤、整备询问与结算、
    无谋的转化辅助（`wumouConvertsToSlash` / `asWumouSlash` / `armorDisabledByWuqian`）。
  - `game-actions/setup.ts`：`triggerBrawl28GameStart` 先发狂暴的 2 枚“暴怒”，再走燔心 / 役魂。
  - `legal-actions.ts`：无谋的普通锦囊按【杀】的距离与次数给出目标；`card-use.ts` 在 dispatch
    之前把锦囊换成普通【杀】；`card-play-tail.ts` 的 `isCardUsableAsAttack` 让同一张牌也能
    「打出」为【杀】（南蛮 / 决斗 / 借刀等响应复用同一条判定）。
  - `base.ts`：`slashQuota` 增加无前②的 +X（X = 当前拥有【无双】的存活角色数），并导出
    `wushuangHolderCount`；`damage.ts` 与 `card-play.ts`（藤甲 / 仁王盾）、`dodge-response.ts`
    （八卦阵）接 `armorDisabledByWuqian`，无前的防具失效对伤害与响应都生效。
  - `turn-end-phase.ts`：`maybeWendPhaseTail` 放在镇骨结算之前（镇骨会清 `zhenguBy`），
    负责无前③的补伤害牌与整备询问；`ai-skill-option.ts` 给整备加了选项分支。
  - AI 侧：`local-ai-play.ts` 新增无前 / 神愤两条报价；`local-ai.ts` 的 `SKILL_SCORE` 补 5 条；
    `general-archetypes.ts`（菜刀·强中，384 → 385 条、菜刀 73 → 74、主分类指纹 `00abd455`）、
    `position-roles.ts` / `general-meta.ts`（`lvbu_shen` 输出）、`general-tags.ts`（第十维向量 1 行，
    `TAG_SOURCE.rows` 330 → 331）。
- **口径与差异（需要作者确认的部分）**：
  - 无谋的目标数按转化前的锦囊目标数放行（`slashMaxTargetsOverride`，借刀杀人可指定 2 个）；
    无中这类没有合法【杀】目标的自指锦囊仍然不可用。
  - 神愤「依次弃置四张手牌」与整备「弃置两张牌」由发动者/受害者自选（`SKILL_PICK_CARD`），
    引擎不再按手牌价值代选；神愤的伤害、弃装备（含白银狮子回复）与翻面顺序按原文。
  - 无前：防具失效与【☆无双】都持续到「你下次使用伤害类卡牌未造成伤害」（按【杀】结算结束时的
    `didDamage` 判定），换回合不会自动恢复。☆无双是**衍生技**：`generals.ts` 里挂在 `grantedSkills`，
    开局不拥有，由无前写入 `acquiredSkills`、条件满足时移除；因此无前发动前神吕布的【杀】只需 1 张【闪】。
- **验证命令**：`node scripts/run-engine-checks.mjs checks/engine/_checks-brawl29.ts`（27 条断言全绿）→
  `_skill-id-check`、`_variant-check`、`_archetypes-check`、`_position-check`、`_checks-ai-b`、
  `_checks-core`、`_legal-check`、`_pending-coverage-check`、`_import-guard-check` 逐一通过 →
  `npm run check` **83/83**（349 秒，含 `_checks-brawl29`）→ `npm run check:regression` exit 0 →
  `npm run check:selfplay:fast` 20 局 failures=0 / rejected=0。
- **作者修订（同日）**：
  - 【无前】的防具失效与【☆无双】改为「直至你下次使用伤害类卡牌未造成伤害」：不再按回合清理，
    由 `maybeWuqianExpire` 在【杀】结算结束时按 `card.didDamage` 判定（`card-play-tail.ts` 的
    `noteSlashTargetResolved` 末段调用）。
  - 【☆无双】改为衍生技：`generals.ts` 从 `skills` 移到 `grantedSkills`，开局不拥有；
    `无前` 写入 `acquiredSkills` 并置 `wuqianWushuang`，失效时同步移除、恢复所有被无效的防具。
  - 断言：`_checks-brawl29` 新增「☆无双只登记在 grantedSkills」「无前获得☆无双」「防具失效跨回合持续」
    「未造成伤害后失去☆无双 / 防具恢复」4 条（修复前会失败）。
  - 代选改自选：神愤「依次弃置四张手牌」、整备「弃置两张牌」不再由引擎按价值代选，改为
    `SKILL_PICK_CARD` 询问（前者逐个受害者依次问，全部弃完才翻面；后者由郝昭自己选），
    AI 侧 `respondSkillPickCard` 补两条按价值弃满 `count` 的分支；新增断言「引擎不再代选」
    「AI 会选满 4 张 / 2 张」。
  - 数据侧：`generals-tags.xlsx` 补 `神吕布` 行（`菜刀`，5 血，十维 `[0,2,7,2,5,0,9,0,5,3]`，
    13 列位置分按权重公式重算），`npm run tags:gen` 重新生成 `general-tags.ts`（331 名接入乱斗池，
    另有 52 行三池数据休眠）。本轮误用 `git checkout` 覆盖过未提交的 383 行表，已用
    `.batch/generals-tags.f159.xlsx` + `.batch/3v3-suggest-diff.txt` 的「原向量」重建，抽样核对
    吕布 `A3/O7`、郝昭、末行诸葛恪与覆盖前一致。
- **数据侧**：`general-tags.ts` 是生成物，本轮直接补了 1 行（`lvbu_shen`），
  `docs/武将标签/generals-tags.xlsx` 需下次一起补行并 `npm run tags:gen` 重新生成，避免手改漂移。

### 2026-12-07 爬塔：新增 9 条战法

- 新增「卧薪尝胆、及时雨、守财奴、会员、雷鸣、策定天下、雷震、偏转甲、技艺」。
  「卧薪尝胆」与既有同名战法冲突：旧战法的「全体体力上限 -1、胜利后随机成长」保留并改名为
  **忍辱负重**，卧薪尝胆改为受伤蓄力；9 条均为新增条目，战法池增加 9 条（旧成长逻辑
  `maxHpBonus` 继续由忍辱负重写入）。
- 战斗侧：`tacticEffects` 新增 `revengeDamage / timelyRainDraw / thunderJudge / strategyDraw /
  thunderStart / deflectArmor / craftDamage` 字段；`RogueContext` 新增对应的蓄力、判定、
  反伤与去重状态。新增 `disposeNewTacticsHook` 统一处理卧薪尝胆、策定天下、偏转甲、技艺；
  `settleThunderJudge` 在判定阶段作【闪电】判定；雷震在开场对全场结算 1 点雷电伤害。
- 雷鸣接入完整判定链：`settleThunderJudge` 改为调用 `performSkillJudge(..., 'thunder', ...)`，
  鬼才 / 鬼道 / 缓释可进入 `JUDGE_INTERVENE` 改判，红颜按转换花色判读，天妒可收判定牌；
  `SkillJudgeType` 增加 `thunder`，AI 在改判时按“判定者是否为敌人”选择命中与否。检查新增
  「有鬼才时先入改判链」「鬼才改判后不命中」两条断言。
- 经济侧：`tacticEffects(tactics, gold)` 增加金币参数，守财奴仅在 `gold > 500` 时给初始手牌 +2；
  会员新增 `SHOP_REFRESH_COST=100`、`refreshShop` 与 `RunState.shopRefresh`，每店限刷一次，
  刷新后重建货架并保留删牌累计次数。商店 UI 仅在该局持有会员时显示刷新按钮。
- 敌方池：7 条战斗类战法加入 `SHARED_ENEMY_LABELS` 与 `ENEMY_TACTICS`，守财奴 / 会员因依赖玩家金币
  不进敌方池。
- 检查：`_selfplay-roguelike` 增加及时雨、雷鸣、雷震、卧薪尝胆 + 技艺、偏转甲、策定天下的行为断言，
  并把战法总数 / 敌方池断言改为实际条数；`_checks-roguelike` 增加会员刷新商店断言。
- 文档：`docs/design/mode-roguelike.md` 更新战法表与敌方池说明，并去掉写死的战法条数。

### 2026-12-07 爬塔：牌堆精简三选、回合外手牌与右侧栏折叠

- 牌堆精简不再列出整副牌：新增 `deckTrimCards`，按牌名去重后随机取 3 个候选；营地两次精简、
  事件 / 精英 / 首领奖励与商店删牌统一走该入口，避免三张同名【杀】占满选项。
  `_checks-roguelike` 增加「第一次只给 3 个候选」「候选按牌名去重」「营地第二次仍 3 个」断言。
- 回合外不再跟着敌方行动者显示手牌：`GamePage` 在没有手动查看目标、也没有待响应时，
  默认落到己方第一个存活武将；点击其它己方武将仍可切换查看，手牌只读不可选。
- 【关门捉贼】文案改为「每个己方角色限一次，己方角色使用【杀】不能被【闪】响应」，
  同时把 `lockGateRound` 改为按角色记录的 `lockGateUsed`：同一轮内两名己方角色各自的
  首张【杀】都能生效，不再按轮次只放行一次。`_checks-roguelike` 增加的文案与双角色断言
  在旧实现下会失败。
- 【退避三舍】文案规范为「第一轮内，敌方角色对我方角色使用【杀】的距离 +1」，
  `docs/design/mode-roguelike.md` 同表同步。
- 右侧栏压缩为「队伍 / 战法」两个固定高度按钮：按钮显示上阵 / 预备人数与当前战法数量，
  点击后分别打开队伍与战法弹层；队伍弹层内保留预备席上阵替换与技能包裹。
- 战法、技能、装备补悬浮详情：地图侧战法 chip、队伍技能、消耗品，战前简报的敌方战法与装备，
  以及战斗内敌我战法名都能悬浮查看效果；战斗内技能按钮在禁用时也会先给出技能说明，
  再附禁用原因。装备沿用既有 `equipTooltipContent`。
- 验证：`node scripts/run-engine-checks.mjs checks/modes/Roguelike/_checks-roguelike.ts`、
  `checks/engine/_checks-engine-rules.ts`、`npm run check:selfplay-roguelike`、
  `npx tsc --noEmit -p tsconfig.json`、`npx vite build` 全部退出码 0。

### 2026-12-07 爬塔：战斗人数、首领进幕、商店售罄与牌面显示

- 第一幕全是单挑：`battleSpecFor` 原来 `count = Math.max(1, Math.min(3, run.roster.length))`，
  开局只有主将所以普通 / 精英 / 首领都只出 1 人。改为 `Math.min(3, Math.max(2, run.roster.length))`，
  普通、精英、首领至少 2 人；特殊战役的 `enemyCount` 覆盖不变。`_checks-roguelike` 增加
  「只有主将时第一幕普通战 / 首领战也不是单挑」两条断言。
- 首领胜利后仍显示第一幕首领：纯规则层原本就能进第二幕，问题出在旧存档可能只推进了 `act`
  而没有同步换图。`migrateRun` 现在校验 `actMap.act === act`，不一致就按当前幕重建地图并清空
  `current`；`current` 指向旧图节点时也会清空。新增「旧档幕次自愈」断言。
- 商店删牌改为每店最多 2 次：第一次 48、第二次 60，卖完后货位保留并置灰；`SHOP_REMOVE_LIMIT`
  与 `remaining/sold` 统一由 `shopStock` 计算。升级、加牌改为每店一次。
- 商店货架在进店时抽定并写入 `run.shopOffer`，购买后不再重抽；`resolvePending` 的 shop 分支
  原来用 `!run.pending` 判断，导致直接购买后仍显示旧货架，改为 `run.pending === pending` 后
  刷新同一份货架。已购货位保留为灰色「已售罄」。
- 商店文案：「招募一名武将（普通）」→「招募一名普通武将」，
  「招募一名战役武将（稀有）」→「招募一名稀有武将」。
- 删牌 / 升级列表的 `cardLabel` 改用 `cardDisplayName` 与 `valueName`：牌名显示中文，
  点数 11/12/13 显示为 J/Q/K。`_checks-roguelike` 增加对应断言。
- 验证：`_checks-roguelike`、`_checks-engine-rules`、`npm run check:selfplay-roguelike`、
  `npx tsc --noEmit -p tsconfig.json`、`npx vite build` 全部退出码 0。

### 2026-12-07 F-163 文档相对链接改为 CI 拦截（P1，已修复）

- **文本依据**：`docs/README.md`「命名规则」与根 `AGENTS.md`「文档分流」都要求改名时同步改引用、
  每篇 design 要有「相关文档」块；此前只靠人工 `grep`，没有机器守护。
- **修复前现象**：`generals-changelog.md` 并入根 `CHANGELOG.md` 后，`scripts/audit/skills-inventory.mjs`
  的 `changelogPath` 与 `skill-hooks.ts` 的注释仍指向已删除文件，`tsc` 与 `npm run check` 都不报；
  12 篇 design 改名时同样没有任何检查能发现漏改的 Markdown 链接（Markdown 死链只在读者点击时暴露）。
- **改动位置**：新增 `client/checks/repo/_doc-links-check.ts`，登记进 `client/checks-manifest.json`；
  CI 的「引擎规则自检」步骤跑 `npm run check`，清单驱动，因此无需改 `.github/workflows/ci.yml`。
- **断言（4 条，修复前都会红）**：文档相对链接指向存在的文件；`design/` 文件名符合
  `<领域>-<主题>.md`；每篇 design 有「相关文档」块；`docs/README.md` 索引覆盖全部 design 文档。
  只校验相对链接（跳过 `http(s)`/`mailto`/页内锚点），`docs/reports/` 为生成快照整目录跳过。
- **验证命令**：`node scripts/run-engine-checks.mjs checks/repo/_doc-links-check.ts` 4 条全绿；
  临时在 `docs/README.md` 追加一条 `design/__nope__.md` 链接后同命令 FAIL 并退出码 1，还原后再次全绿；
  `npm run check -- doc-links` 按清单过滤能单独跑到该片。

### 2026-12-07 F-164 文档四义归位：log 命名统一、`audit` 只留脚本盘点、旧台账文件不再复活（P2，已修复）

- **依据**：`docs/README.md` 命名规则（`log/` 用 `YYYY-MM-DD-<主题>.md`）此前没有检查守护，三篇 log 不合规；
  同时 `docs/audit/`（旧目录，已删）、`docs/reports/audit/`（脚本产物）、`2026-12-05-engine-audit.md`、
  `doc-audit-2026-12-06.md` 四者共用 "audit" 一词，读者无法从名字判断是产物还是人写报告。
- **修复前现象**：`doc-audit-2026-06.md` 把日期放在词尾，按文件名排序会插到错误位置；
  `ui-polish-plan.md` 完全没有日期；`docs/audit/confirmed-findings.md`（HEAD 中 1,817 行）内容已整体并入
  根 `CHANGELOG.md` 的 F 台账（169 条 `F-*` 标题全部覆盖），但工作区删除没有进索引——一旦提交会把这 1,817 行复活。
- **改动**：
  - `2026-12-05-engine-audit.md` → `2026-12-05-engine-review.md`、`doc-audit-2026-12-06.md` → `2026-12-06-doc-review.md`、
    `ui-polish-plan.md` → `2026-12-03-ui-polish.md`（创建日 2026-12-03）；人工体检报告统一叫 `*-review`，
    `audit` 一词只留给 `docs/reports/audit/` 的 `client/scripts/audit/*.mjs` 盘点产物。
  - `2026-12-05-engine-review.md` 头部加「范围收窄」：§1–§2 的文档问题清单已被 12-06 体检取代，引擎部分看 §3 起。
  - `git rm --cached docs/audit/confirmed-findings.md`，把删除记入索引。
  - `_doc-links-check.ts` 增第 5 条：`log/` 顶层文件名必须以日期开头（`YYYY-MM-DD-` 或 `YYYY-MM-`）。
  - `docs/README.md`：log 表按时间重排并写明 review/audit 分工；`reports/` 段说明 `audit/` 专指脚本盘点；
    `武将标签/` 段改为「手工数据源（不是 design，也不是快照）」，并注明 3v3 建议值表属一次性产物。
- **验证命令**：`_doc-links-check` 5 条全绿；新建 `docs/log/zz-temp.md` 后同命令 FAIL 且退出码 1，删掉后复原；
  `grep -rn "engine-audit|doc-audit-2026|ui-polish-plan"` 仅剩 `CHANGELOG.md` 里的历史条目。
- **未做**：`武将标签/` 不迁入 `design/`——它是 `gen-general-tags.mjs` 直接读取的 xlsx 数据源，
  迁走要改 32 处代码引用与 4 条 `.gitignore` 模式，收益只是名字整齐。

### 2026-12-07 F-165 引擎结构债写成基线：核心不认武将、技能包注册不重复（P0，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` 的 P0——先把既有结构债变成可拦截的基线，再谈 P1/P2 的还债。
- **修复前现象**：`_import-guard-check` 只守「桶文件引用者」「responses 回引 index」两条窄规则，而实测存在
  6 个强连通环（最大一环 47 个文件），其中两条根因无人看守：核心结算 `damage.ts` / `dying.ts` / `legal-actions.ts`
  直连 20 条具体武将技能包；技能包靠 import 副作用注册，`*-skills` 的纯副作用导入有 601 行散在 16 个文件
  （单文件 40–48 条，同一包被最多 24 个文件重复加载）。
- **改动位置**：`client/checks/engine/_import-guard-check.ts` 新增规则 D：
  - `CORE_SKILL_IMPORTS`：核心三文件的直连条数基线（8 / 8 / 4），`from` 与 `import './x'` 两种形式都计；
  - `PACK_SIDE_IMPORT_ALLOWED`：16 个文件的重复注册基线（合计 601 行），`index.ts` 与 `skill-packages.ts` 为唯一合法加载点。
- **断言规则**：超基线即 FAIL（新增一行就红）；低于基线只打提示，要求把基线调低；基线外文件出现副作用导入直接 FAIL。
- **验证命令**：`node scripts/run-engine-checks.mjs checks/engine/_import-guard-check.ts` 5 条全绿；
  反向注入 `damage.ts` 与 `skill-core.ts` 各一行 `import './brawl6-skills'` → 两条均 FAIL、退出码 1；
  还原后再次全绿；`tsc -b --pretty false` 退出码 0。
- **说明**：这两条是基线不是新规则——现状被固化，后续只许变短；新增技能包走 `skill-packages.ts` 清单，不要往各入口复制 import。

### 2026-12-07 F-166 P1a：`legal-actions` 不再认识具体武将（P1，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` 的 P1a——核心结算四条直连里最安全的一批（只读预测层）。
- **修复前现象**：`legal-actions.ts` 直接 import `xiaceHandCardBlocked`（SP陈宫）/ `yujinBlocks`（谋陆逊）/
  `quHandCardBlocked`（谋周瑜）/ `wumouConvertsToSlash`+`asWumouSlash`（神吕布）五个函数，形成 `legal-actions ↔ 技能包` 的环；
  这也让「诱进把整手牌封住时待劳仍可发动」这类候选层与结算层不一致的 bug 曾经出现（第 107 行的注释记录过一次）。
- **改动**：
  - 新增 `client/src/engine/game-actions/legal-gates.ts`（只依赖 `sgsoffline-shared` 类型）：手牌封锁按 id 注册、按 id 取用，
    【杀】转化登记为 `{ matches, convert }`。
  - 四个技能包在模块求值时自行登记：`chengong-sp-skills`（狭策）、`brawl17-skills`（诱进）、`brawl28-skills`（顾曲）、
    `brawl29-skills`（无谋当【杀】）。
  - `legal-actions.ts` 改调 `handCardGateReason('yujin' | 'xiace' | 'guqu', …)` 与 `slashConversionFor(…)`；三个判据仍在原调用位置，
    多条件同时成立时的报错优先级不变。
- **断言**：`_import-guard-check` 的基线从 20 条降到 16 条——`legal-actions` 移出 `CORE_SKILL_IMPORTS`，改为按 0 条受检，
  再直连技能包就会红。行为侧由既有 `_legal-check` 与 `_checks-brawl17` / `_checks-brawl28` / `_checks-brawl29` / `_checks-skills-11` 守护。
- **验证命令**：上述五片逐一通过；`tsc -b --pretty false` 退出码 0；`_import-guard-check` 5 条全绿。
- **未做（P1b）**：`damage.ts` / `dying.ts` 各有 8 条直连，但它们的调用点夹在结算函数的内联武将判定之间
  （扣血后 1546–1569 一段、濒死入口等），只改 import 不会真正收窄耦合，且会重排结算顺序；按锚点整段搬迁另起批次。

### 2026-12-07 F-167 P1b 第一段：`damage` 的「扣血后」外导调用改注册表（P1，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` 的 §6.2——P1b 必须按锚点整段搬迁，不能只改 import。
- **修复前现象**：`damage.ts` 扣血后依次直连 5 个武将函数：`maybeQianlongDamage` / `maybeFangzhuAfterDamage`（SP曹髦）、
  `noteLvbosheQingjunDamage`（吕伯奢）、`maybeMadaiXingYinfeng`（星马岱）、`maybeHuanshiMission`（朱绩），
  与四个技能包互相 import；且前四个排在覆火之前、还施排在领戍之后，位置由行号顺序隐含。
- **改动**：
  - 新增 `client/src/engine/game-actions/damage-aftershock.ts`：两个锚点 `afterHp` / `afterDamage`，
    `registerDamageAftershock(stage, order, fn)` 按 `order` 升序执行；只依赖 `sgsoffline-shared` 类型。
  - 四个技能包在模块求值时登记：潜龙 10 → 放逐 20 → 请君 30 → 隐锋 40 走 `afterHp`，还施 10 走 `afterDamage`，
    与原调用点先后一一对应；`amount > 0`、`target.alive` 等条件搬进各 hook 内部，保证 0 伤害时仍调用请君 / 隐锋的原行为。
  - `damage.ts` 删掉 4 条技能包 import，原 5 个调用点改为两处 `runDamageAftershocks(...)`，覆火 / 领戍 / 顽抗 / 忍戒内联块位置不动。
- **断言**：`_import-guard-check` 中 `damage.ts` 基线 8 → 4（核心直连总数 16 → 12），再新增直连即红。
- **验证命令**：`_import-guard-check`、`_checks-caomao-sp`、`_checks-qingjun`、`_checks-brawl25`（朱绩）、`_checks-skills-5`（星马岱）全绿；
  `tsc -b --pretty false` 退出码 0；`check:selfplay:fast` 20 局 `failures=0 rejected=0`，`hashAgg=44137645dc95bbde`（与改前一致）；
  `check:regression` 退出码 0。
- **未做（P1b 余下）**：`damage.ts` 仍直连 4 条（brawl6 ×2 / brawl7 / caoren ×2 / brawl29）；内联武将块（覆火、领戍、顽抗、忍戒，
  以及 1582 起的流兵 / 覆阵 / 竭逐 / 烬灭等）仍在扣血函数里；`dying.ts` 的 8 条与 8 个调用点尚未动。

### 2026-12-07 F-168 P1b 第二段：`damage` 最后 4 条直连清零（P1，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §6.3 尾段——`damage` 剩 4 条里三条是「结算中间要问的判定」，
  一条是另一处后效，不能都塞进扣血锚点。
- **修复前现象**：`damage.ts` 仍 import `maybeXujingShangyuDamage` + `maybeXujingSpCaixia`（SP许靖）、`hongyiOwnerActive`（羊徽瑜）、
  `yinfengDamageConverted` + `maybeCaorenYinfengAfterDamage`（曹仁）、`armorDisabledByWuqian`（神吕布）。
- **改动**：
  - 新增 `client/src/engine/game-actions/damage-hooks.ts`：三个前置查询注册表——`registerDamageAsHpLoss`（阴锋：视为失去体力）、
    `registerArmorIgnore`（无前：防具失效）、`registerHongyiOwnerLookup`（弘仪：标记持有者解析，单例、重复登记抛错）。
  - `damage-aftershock.ts` 扩两个锚点：`afterDamageAny`（原 1838 行，函数自判条件）、`afterDamageAlive`（原 1854–1857 行，
    位于目标存活且未濒死块内）。赏誉 / 才瑕按 10 / 20 / 30 登记，阴锋按 10 登记；锚点落在原调用行，与相邻内联块先后不变。
  - `damage.ts` 删除最后 4 条技能包 import，三处查询改调注册表，两处调用改 `runDamageAftershocks`。
  - 守卫基线：`damage` 移出 `CORE_SKILL_IMPORTS`，改由 `CORE_FILES` 按 0 条受检；核心直连 12 → 8（只剩 `dying`）。
- **顺带**：`src/modes/Roguelike/roguelike-battle.ts` 的 `performSkillJudge` 由 game-actions 桶改为 `game-actions/judge`
  （这行是同期别处新增的桶引用，曾让守卫先红一项，与本次改动无关）。
- **验证命令**：`tsc -b --pretty false` 退出码 0；`_import-guard-check` 5/5；`_checks-skills-4b`（SP许靖 + 羊徽瑜）、
  `_checks-caoren`、`_checks-brawl29` 全绿；`check:selfplay:fast` 20 局 `failures=0 rejected=0`，
  `hashAgg=44137645dc95bbde` 与改前一致；`check:regression` 退出码 0。
- **未做（P1b 余下）**：`damage.ts` 的结算内联块（覆火、领戍、顽抗、忍戒，及 1582 起的流兵 / 覆阵 / 竭逐 / 烬灭）；
  `dying.ts` 的 8 条与 8 个调用点（含「返回 true 则中止」语义，需单独设计锚点）。

### 2026-12-07 F-169 P1b 第三段：`dying` 的 8 条直连清零，核心直连基线归零（P1，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §6.2 的「按锚点整段搬迁」——`dying` 八个调用点分布在
  进濒死、求桃询问、询问收尾、阵亡弃牌前后，且龙烬 / 命定两处带短路语义。
- **修复前现象**：`dying.ts` 直接 import 龙烬（brawl19）、奋剑（xiahourong）、遗计（brawl26）、命定（brawl18）、
  行殇（brawl4）、行殇（caomao-sp）、弘仪清理（brawl7）、焚心（brawl28）八个函数，形成 `dying ↔ 技能包` 的环。
- **改动**：
  - 新增 `client/src/engine/game-actions/dying-hooks.ts`（只依赖 shared 类型）：按阶段设锚点——
    `dyingStart`（短路）、`dyingAsk` / `dyingTail` / `deathBeforeDiscard` / `deathAfterDiscard`（order 升序）、
    `lostSkillCleanup`（清理列表）、命定单例解析。
  - 七个技能包在模块求值时登记；行殇两条按 10 / 20 保持「曹婴 → 界曹丕」原序，焚心留在弃牌后锚点。
  - `dying.ts` 删掉 8 条技能包 import，八处调用改为对应锚点，锚点落在原调用行，与相邻内联块先后不变。
  - `_import-guard-check`：删除 `CORE_SKILL_IMPORTS` 基线表与 `coreEmpty` 提示，`damage` / `dying` / `legal-actions`
    三个核心文件统一按 0 条受检。
- **验证命令**：`tsc -b --pretty false` 退出码 0；`_import-guard-check` 5/5；`_checks-brawl19`（龙烬）、`_checks-xiahourong`（奋剑）、
  `_checks-brawl27`（遗计）、`_checks-brawl18`（命定）、`_checks-brawl28`（焚心）、`_checks-caomao-sp`（行殇）、
  `_checks-skills-4b`（弘仪 / 行殇）全绿；`check:selfplay:fast` 20 局 `failures=0 rejected=0`，
  `hashAgg=44137645dc95bbde` 与前几轮一致；`check:regression` 退出码 0。
- **未做（P1c）**：两个结算函数内部的内联武将块（`damage` 的覆火、领戍、顽抗、忍戒与 1582 起的流兵 / 覆阵 / 竭逐 / 烬灭等），
  需要把 `hasSkill` 判定与副作用一起搬进技能模块，另立批次。

### 2026-12-07 F-174 P1c 第一段：覆火 / 领戍 从 `damage` 搬入技能包（P1c，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §6.2——核心文件里的 `hasSkill` 内联块要整段搬进技能模块。
- **修复前现象**：`damage.ts` 里仍有两段武将专属实现——覆火（谋庞统）的「改为火焰伤害」询问会从结算中途 `return`，
  以及火焰伤害后双方摸牌；另有领戍（谋淳于琼）的 30 行实现（含 `SKILL_ACTIVATE_CONFIRM` 响应）直接住在核心文件里。
- **改动**：
  - `damage-hooks.ts` 增加 `registerDamageNatureAsk` / `runDamageNatureAsks`：伤害属性改动类询问的钩子，
    条件（是否火焰、是否 `skipFuhuo`、是否持技）与询问整体在钩子里，返回 true 时 `damage` 直接返回。
  - 新增 `pangtong-skills.ts`：覆火①走上述钩子（`resume({ skipFuhuo: true })` 恢复参数由核心以工厂传入），
    覆火②登记 `afterHp` order 50（在隐锋 40 之后、领戍之前，保持原顺序）。
  - 新增 `chunyuqiong-mou-skills.ts`：领戍函数与确认响应整段搬入，伤害后触发登记 `afterDamage` order 5（来源）/ 7（受伤者），
    都排在还施 10 之前。
  - `damage.ts` 删除两处内联块与领戍实现，改调注册表；文件内已无 `pangtong_fuhuo` / `chunyuqiong_mou_lingshu` 字样。
  - 两个新包登记进 `skill-packages.ts` 清单，并在 `index.ts` 补副作用导入（`_skill-packages-check` 守护）。
- **验证命令**：`_import-guard-check` 5/5（核心文件仍为 0 条直连）；`_checks-skills-1b`（覆火）、`_checks-skills-4` /
  `_checks-skills-4b`（领戍）全绿；`_skill-packages-check` 中与本次两个包相关的断言全绿。
- **门禁受阻（并行新增内容，与本次无关）**：`_checks-brawl30.ts` / `_tmp-ruanyu.ts` 引用不存在的 `BasicCardName.SLASH`
  使仓库级 `tsc -b` 红；新武将族王沈【岸然】与界朱桓【平寇】在 seed 1004 互触发死循环（`check:selfplay:fast` 60000 步 STUCK，
  `.batch/repro-1004.json`）。已做归因：临时停用本轮两个新包的 `index` 导入后，同一 seed 仍复现同一循环（`.batch/repro-1004b.json`），
  确认与覆火 / 领戍搬迁无关；因此本轮 `hashAgg` 与将池变化前不可比。
- **未做（P1c 余下）**：`damage` 的顽抗 / 忍戒 / 流兵 / 覆阵 / 竭逐 / 烬灭等内联块，`dying` 的不屈 / 陈情等内联块。

### 2026-12-07 F-175 P1c 第二段：扣血后整段清空 + 不屈（P1c，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §6.7。
- **修复前现象**：`damage.ts` 扣血后仍内联顽抗（写 `wankangSources`）、忍戒（加“忍”），以及覆阵 / 竭逐 / 烬灭三段
  读牌字段的逻辑；`dying.ts` 濒死入口内联不屈（翻“创”并可能提前 `return`）。
- **改动**：
  - `damage-aftershock.ts` 增 `afterDamageCard` 锚点（携带造成伤害的 `card`）；`damage` 保留「标记 `didDamage`」这一跨技能通用动作。
  - 顽抗登记在 `chunyuqiong-mou-skills.ts`（`afterDamage` 15）、忍戒登记进新包 `simayi-shen-skills.ts`（`afterDamage` 20）；
    覆阵 → `brawl23-skills.ts`（10）、竭逐 → `brawl24-skills.ts`（20）、烬灭 → `skill-asks-b.ts`（30）。
  - 不屈整块移入新包 `zhoutai-skills.ts`，登记 `dyingStart`；`dying-hooks.ts` 的该锚点改为带 `order`，龙烬 10、不屈 20，
    不再依赖模块加载顺序。
  - 两个新包登记进 `skill-packages.ts` 清单与 `index.ts` 副作用导入。
- **验证命令**：`_import-guard-check` 5/5；`_checks-skills-4`（顽抗/领戍）、`_checks-skills-2b`（忍戒）、`_checks-brawl23`（覆阵）、
  `_checks-brawl25`（竭逐）、`_checks-skills-1` / `_checks-engine-rules`（烬灭）、`_checks-core`（不屈）全绿。
- **门禁说明**：`check:selfplay:fast` 仍被并行新增的族王沈【岸然】死循环挡住（见 F-174 的归因），本轮无法给出新基线。
- **未做（P1c 余下）**：`dying.ts` 的濒死入队块（涅槃 / 顽抗 / 劝封 / 命定），以及 `damage` 中其余 `hasSkill` 判定
  （御策、矢北、刚烈、奸雄、遗计等数十处，需按武将建包逐批搬）。

### 2026-12-07 F-181 P1c 第三段：`damage` 的「受伤后收尾」七段搬入技能包（P1c，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §6.7/§6.9——`damage.ts` 受伤后段落里成片的内联武将块。
- **修复前现象**：`damage.ts` 在「牌生效、伤害日志之后」连续内联七段武将逻辑（狭援 / 悲歌 / 酒池 / 耀武 / 推锋 /
  狂骨 / 智迟），每段各自 `hasSkill` + 入队相同的 `SKILL_ACTIVATE_CONFIRM`，顺序靠代码先后维持；`damage.ts` 因此仍有 85 处内联判定。
- **改动**：
  - `damage-aftershock.ts` 增 `afterDamageSettled` 锚点，上下文补 `fromSlash` / `fromDuel` / `armorBroken` 三个字段。
  - `damage.ts` 七段合并为一次 `runDamageAftershocks('afterDamageSettled', …)`，位置在原内联块起点（伤害日志、龙临之后）。
  - 归位与顺序：狭援 10 → `yujin-mou-skills.ts`、悲歌 20 → `caiwenji-jie-skills.ts`、酒池 30 → `dongzhuo-jie-skills.ts`、
    耀武 40 → `huaxiong-jie-skills.ts`、推锋 50 → `litong-jie-skills.ts`、狂骨 60 → `weiyan-skills.ts`、智迟 70 → `chengong-skills.ts`。
  - 条件原样保留，含耀武「决斗的虚拟【决斗】没有实体卡 id 也触发」、智迟「濒死仍置位、自己回合不置位」、
    狂骨「距离 1 以内才询问」等易回归点。
  - 七个新包登记进 `skill-packages.ts` 清单与 `index.ts` 副作用导入。
- **断言**：`_checks-core.ts` 新增「受伤后收尾锚点」段——酒池酒杀后置 `banghuaiDisabledTurn`、狂骨近距离造成伤害后入队
  `SKILL_KUANGGU_CHOICE`、智迟回合外置位且自己回合不置位（前两项此前完全没有断言）。狭援 / 悲歌 / 耀武 / 推锋已有断言覆盖。
- **验证命令**：`_import-guard-check` 5/5；`_checks-core`（含新增七条）、`_checks-engine-rules`（悲歌）、`_checks-skills-1b`（耀武、
  谋庞统）、`_checks-litong-jie`（推锋）全绿；`tsc -b` 对本轮涉及文件无报错；`_skill-packages-check` 全绿。
  `check:selfplay:fast` 20 局 `hashAgg=75716e178b89be84`，连续两次运行完全一致（确定性确认）。
- **基线说明**：本轮 `hashAgg` 与 F-176 的 `17233e5eb213e1f4` 不同，原因是并行改动在 12:10–12:12 修掉了
  族王沈【岸然】↔界朱桓【平寇】的死循环（`pending-context.ts` 增设伏续接上下文、`brawl20-skills.ts` 同步）——
  seed 1004 已从 STUCK 变为正常完成（307 步），将池行为本身变了，不是本次搬迁造成。
- **编号说明**：本篇跳过 176～180——176 是本轮上一批（濒死入队），177～180 已被并行落地的爬塔切片、【岸然】死循环修复
  与统率三军隔离占用；编号保持唯一，条目位置按写入时间。
- **未做（P1c 余下）**：`damage.ts` 仍有 85 处 `hasSkill` 内联判定（御策 / 平俭 / 死志 / 辟田 / 穿屋 / 抚蛮 / 流兵 / 刚烈 /
  奸雄 / 遗计 / 天香 / 制蛮 / 绝情 / 利熏 / 弘仪 / 倾袭 / 却敌 / 追命 / 誓仇 / 抚蛮 / 流兵…），
  `dying.ts` 仍有 20 余处（补益 / 仁心 / 完杀 / 求桃段），需继续按武将逐批建包。

### 2026-12-07 F-182 P1c 第四段：`dying` 的阵亡 push 型询问三段搬入技能包（P1c，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §6.7——`handleDeath` 里「其他角色可发动」的三段连续 `push` 型询问。
- **修复前现象**：`dying.ts` 的 `handleDeath` 在断肠 / 追忆之后内联三段结构相同的询问生成（送丧 / 托孤 / 劝封①），
  每段各自遍历全场 `hasSkill`、组装 context 再 `push`，先后顺序只靠代码位置维持。
- **改动**：
  - `dying-hooks.ts` 增 `registerDeathAskHook(order, fn)` / `runDeathAskHooks(state, dead)`：钩子自行 `push`，
    与原来「按顺序追加到队尾」等价。
  - `dying.ts` 三段合并为一次 `runDeathAskHooks(state, target)`，位置不变（断肠、追忆之后）。
  - 归位：送丧 10 → `pangtong-sp-skills.ts`、托孤 20 → `caoshuang-skills.ts`、劝封① 30 → `brawl7-skills.ts`
    （与弘仪清理、劝封濒死入队同处一个包）。
  - 条件原样保留：限定技已用即跳过、劝封「拿不到技能但还持有【弘仪】时仍可发动」、托孤候选排除限定技 / 觉醒技。
  - 两个新包登记进 `skill-packages.ts` 清单与 `index.ts` 副作用导入。
- **验证命令**：`_import-guard-check` 5/5；`_checks-skills-1`（送丧）、`_checks-skills-4b`（托孤、劝封①及濒死分支）、
  `_checks-core` 全绿；`_skill-packages-check` 通过；`tsc -b` 对本轮涉及文件无报错（仓库级红的是并行改动的
  `GamePage.tsx` 里 `RogueBrief.warmTacticDetails`，与本轮无关）；`check:selfplay:fast` 20 局
  `hashAgg=75716e178b89be84`，与 F-181 完全一致（同一并行基线下可证明行为未变）；`check:regression` 六场景失误计数全 0。
- **未做（P1c 余下）**：`dying.ts` 仍有 16 处 `hasSkill` 内联（赍志 / 还阴 / 完杀 / 仁心 / 补益 / 断肠 / 追忆 / 绝烈 / 仇决 等），
  `damage.ts` 仍有 85 处，需继续按武将逐批建包。

### 2026-12-07 F-187 P1c 第五段：`damage` 的「存活且未濒死段」尾部五块搬入技能包（P1c，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §6.7。
- **修复前现象**：`damage.ts` 的 `if (target.alive && target.hp > 0)` 段尾部连续五块内联武将逻辑
  （忘隙 / 点虎 / 智愚 / 推锋(受伤侧) / 引兵），都在 `unshift` 同构询问，顺序靠代码先后维持。
- **改动**：
  - `damage-aftershock.ts` 增 `afterDamageAliveTail` 锚点：位置在流矢、刚烈、解围之后，
    所以这三块留在原处就仍是「先于锚点」，与原来的先后完全一致。
  - `damage.ts` 五块合并为一次 `runDamageAftershocks('afterDamageAliveTail', …)`。
  - 归位：忘隙 10 → `lidian-skills.ts`、点虎 20 → `huangquan-skills.ts`、智愚 30 → `xunyou-skills.ts`、
    推锋（受伤侧）40 → `litong-skills.ts`、引兵 50 → `zumao-skills.ts`。
  - `litong-jie-skills.ts` 更名 `litong-skills.ts`：界李通的「造成伤害侧」与李通/界李通的「受到伤害侧」同在一个包。
  - 四个新包登记进 `skill-packages.ts` 与 `index.ts`；旧包名从清单移除。
- **踩坑记录（重要）**：搬移时曾按「伤害后效都该 `amount > 0`」的习惯给忘隙 / 推锋 / 引兵补了 `amount <= 0` 提前返回，
  而这三块在原内联代码里**没有**这道门槛（0 点伤害照常询问）。补门槛后 20 局 `hashAgg` 从
  `75716e178b89be84` 变为 `07048ab1430717f7`；去掉门槛后并未恢复，说明并非这条引起——
  随后用对照实验（把原内联块临时放回 + 屏蔽锚点）得到的哈希与挂钩点启用时**完全相同**，证明搬迁本身是等价的；
  真正的基线变化来自同期并行改动（`local-ai.ts` 14:27、`generals.ts` 15:04）。
  结论：`amount` 门槛已撤掉，恢复原判据；对照组代码已删除。
- **验证命令**：`_import-guard-check` 5/5；`_checks-lidian`、`_checks-litong-jie`、`_checks-skills-1`、`_checks-skills-2`、
  `_checks-skills-4`、`_checks-core` 全绿；`_skill-packages-check` 通过；`tsc -b` 对本轮涉及文件无报错；
  `check:selfplay:fast` 20 局 `hashAgg=07048ab1430717f7`（当前并行基线下），与对照组一致；`check:regression` 六场景 0 失误。
- **未做（P1c 余下）**：`damage.ts` 仍有 80 处 `hasSkill` 内联（御策 / 辟田 / 穿屋 / 抚蛮 / 恩怨 / 权计 / 刚烈三变体 /
  奸雄 / 遗计 / 天香 / 制蛮 / 绝情 / 利熏 / 弘仪 等），`dying.ts` 16 处，需继续逐批建包。

### 2026-12-09 F-246 斗地主【强易】改为「对每名其他角色各限一次」，按钮不再用一次就变灰（P2，已实现）

- **文本依据**：`client/src/engine/generals.ts:7025`「整局游戏每个角色限一次，你可以获得一名其他角色的一张手牌，
  然后交给其一张牌。」＋作者口径「应当可以对每个其他角色发动一次，目前使用一次按钮就变灰了」。
- **修复前现象**：`runQiangyiSkill` 用 `usedLimitedSkills.includes('doudizhu_qiangyi')` 判「整局一次」并 push，
  UI 的 `usedLimited` 直接看 `usedLimitedSkills` ⇒ 对一名农民用过后按钮立刻变灰；AI 也只判一次；
  技能本身是 `SkillType.ACTIVE`，写进限定技列表属于语义错位。
- **只读探针输出**：旧实现下 `npm run check -- ddz` 新增的「强易换另一名农民仍可发动」直接红
  （`usedLimitedSkills` 已含该 id，第二次调用返回「此限定技已使用」）。
- **改动位置**：
  - `shared/src/types/general.ts`：`GeneralInstance` 增 `qiangyiUsedSeats?: number[]`（按座位记录已发动过的目标）。
  - `client/src/engine/game-actions/card-play-tail.ts`：`runQiangyiSkill` 改为校验「该目标是否已用过 / 是否无手牌」，
    成功时把目标座位写进 `qiangyiUsedSeats`，不再碰 `usedLimitedSkills`。
  - `client/src/engine/local-ai-play.ts`：AI 候选按 `qiangyiUsedSeats` 过滤，换目标仍可报价。
  - `client/src/pages/GamePage.tsx`：按钮的 `usedLimited` 对强易单独判「已没有可发动的其他角色（存活且有手牌）」，
    其余技能保持原逻辑。
- **验证命令**：`npm run check -- ddz` 全绿（新增 7 条断言：首用不报错、记录座位、不写限定技列表、获得一张牌、
  进入交牌询问、换目标可再发动、同目标重复被拒）。

### 2026-12-09 F-247 闪孙坚【绝烈】改为「先询问绝烈，再结算【杀】」（P2，已实现）

- **文本依据**：`client/src/engine/generals.ts:4041`「绝烈」——「当你使用【杀】指定目标后……」，
  即询问发生在【杀】结算之前；作者以自对弈种子 `2783780442` 报出顺序反了。
- **修复前现象**：`maybeSunjianShanJuelie` 在 `handleBasicCard` **之前** `unshift` 询问，
  但 `handleSlashUse` 里推 `DODGE` 询问也用 `unshift`，于是【闪】询问抢到队首，表现为先出闪/先结算再问【绝烈】。
- **只读探针输出**（`_checks-skills-4b.ts` 新增断言，临时把调用挪回旧位置时的 `queue` 打印）：
  `['dodge/', 'skill_activate_confirm/sunjian_shan_juelie']` → 两条断言红；恢复修复后为
  `['skill_activate_confirm/sunjian_shan_juelie', 'dodge/']` → 全绿。
- **改动位置**：`client/src/engine/game-actions/card-play.ts` 的 `handleUseCardImpl`：把 `maybeSunjianShanJuelie`
  从「用牌时（伤害结算前）」区块移到 BASIC 分支 `handleBasicCard` 结算之后（与【分敌】同法靠 `unshift` 抢到队首），
  注释写清「先问绝烈、再问闪、最后结算伤害」的入队原理。
- **验证命令**：`npm run check -- skills-4b` 全绿（含新增「队首就是【绝烈】」「排在【闪】询问之前」两条）。

### 2026-12-09 F-249 本局统计的「技能发动」不再把一次发动拆成多次（强易一局记 6 次）（P2，已实现）

- **文本依据**：结算页「技能发动」的口径是「技能实际发动的次数」（`GameOverPage.tsx` 的列提示），
  作者反馈「目前『本局统计』根据日志文字匹配，是不准确的，例如将『强易』统计作一局发动了 6 次」。
- **修复前现象**：主动技在 `handleUseSkill` 里先经 `noteSkillUsed` 记一次（钩子），
  随后技能体内「发动【强易】」文案靠 `hookPending` 只压掉**紧随其后**的那一条；
  「交给其一张牌」那一步又打了一条「发动【强易】，将…交给…」（`respond.ts` 的 `SKILL_GIVE_CARDS`），
  这条在钩子之后才出现、不再被压，于是每次发动被记 2 次；文案一旦被别的日志插队，
  主文案也会再记一次 → 2 次发动能记成 6 次。
- **只读探针输出**：斗地主检查里两次强易的 `battleStats.warm.skillUsesByName['强易']` 实测为 **4**，
  断言「两次发动记 2 次」红。
- **改动位置**：
  - `client/src/engine/combat-stats.ts`：`SkillEvidence` 增 `hookedTurn`；
    `noteSkillUsed` 记下本次发动发生在哪一回合；`recordSkillMeta` 的文案路径先判
    「本回合该技能已被钩子记过 → 同回合一切『发动【技能】』文案都是同一次的分步，直接跳过」，
    与日志先后无关（撤销钩子时一并还原该标记）。
  - `client/src/engine/game-actions/respond.ts`：「交给其一张牌」的日志改为 `skillDetail`，
    明确它是同一次发动的后续步骤（同时覆盖仁德 / 弘援 / 谦雅 / 密图 等同类技能）。
- **验证命令**：`npm run check -- ddz` 全绿（新增断言「强易两次发动，本局统计记 2 次」）；全量 `npm run check` 无新增红点。

### 2026-12-09 F-248 横置（铁索连环）状态改为「斜挂铁链」，并修好被势力配色盖掉的描边（P2，已实现）

- **文本依据**：`tooltipData.ts`「指定 1-2 名角色，横置或重置其武将牌」；作者要求「用更真实更精致的展现方式」，
  随后明确口径：「牌面不要横放、覆膜、冷影，用斜挂铁链体现就够了」。
- **修复前现象**：横置只有 `GamePage.css:130` 一行 `border-color: var(--indigo-400)`，
  而 `.general-panel.faction-warm/.faction-cool`（同特异性、位置更靠后）又各自设了 border-color / box-shadow，
  实际把这一行盖掉；牌面上只有两段近乎白色的粗条纹，读起来像贴了胶带。
- **改动位置**：
  - `client/src/pages/GamePage.css`：`.general-panel.chained`（锁边 + 冷光）移到 faction-* 规则之后；
    斜挂铁链改用内联 SVG 平铺（横环/竖环交替互扣、冷钢渐变环缘），替换原来的 `repeating-linear-gradient` 条纹；
    `chain-overlay` 只做裁剪容器（不覆膜、不压冷影），牌面不旋转、不做冷色调。
  - `client/src/pages/game/display-parts.tsx`：横置覆盖层从面板级挪进 `.general-card-img`（只盖牌面、不压姓名的可读性）。
- **验证命令**：无头 Edge 截图 `docs/reports/2026-12-09-chain-state-preview.png`（正常 / 横置 / 横置+冷方+当前行动 三态对比）；
  `npx tsc -b --force` 对本轮改动文件无报错；`npm run check -- ddz skills-4b` 通过。

### 2026-12-09 F-222 谋马超【铁骑】双黑时改为「马超挑牌」，不再由目标交牌（P2，已实现）

- **依据**：作者反馈「『你获得其一张牌』应该是谋马超挑」，原文「黑，你获得其一张牌」的挑牌权在获得方。
- **修复前现象**：`machao_mou_tieqi_gain` 的询问发给了**目标**，界面文案是「交给【马超】一张牌」，
  即由被指定者自己挑一张交出去。
- **改动位置**：
  - `client/src/engine/game-actions/respond-confirm-cases.ts`：双黑分支把询问发给发动者（`targetGeneralIndex = ownerIdx`），
    文案改「选择【目标】的一张牌获得」，上下文 `tieqiReceiverIndex` 换成 `tieqiVictimIndex`；
    响应处理改成从 `tieqiVictimIndex` 的手里取牌、进响应者（马超）手牌，日志记「获得【目标】的某牌」。
  - `client/src/engine/pending-context.ts`：`PendingContext` 新增 `tieqiVictimIndex?: number`。
  - `client/src/engine/ai-respond-targets.ts`：新增 `machao_mou_tieqi_gain` 分支——候选牌在目标手里，
    通用池（自己的手牌 ∩ 候选）必为空，按保留价值从目标手牌里挑最高的一张。
  - `client/src/pages/GamePage.tsx`：新增专用面板（列出目标手牌，点一张即获得），
    并从通用「选择自己的一张牌」面板里排除该 skillId（否则会渲染成一套永远点不亮的按钮）。
- **断言**：`_checks-engine-rules.ts` 与 `_checks-brawl44.ts` 的双黑用例改为「询问发给发动者 + 马超挑中即获得 +
  被挑走的牌离开目标手牌」；旧的「交给马超一张牌」断言删除。
- **验证命令**：`npx tsc -b --force` 通过；`_checks-engine-rules.ts`、`_checks-brawl44.ts` 全部通过；
  20 局自对弈（种子 6950–6969）完成 20 / 卡死 0 / 超时 0 / 拒绝 0。

### 2026-12-08 F-221 【火攻】不能对自己使用、且被拒时牌从手里消失（P2，已实现）

- **依据**：作者反馈「角色对自己使用火攻时提示『不能对自己使用火攻』，且火攻从手牌中消失，实际是允许使用的」。
- **修复前现象**：两处各错一半。
  1. `legal-actions.ts` 的单体锦囊候选统一 `i !== 自己`，界面里根本没有「自己」这个可点目标；
  2. 绕过候选层提交时，`handleTrickCard` 在 switch 之前就把牌从手牌移除并推进弃牌堆，
     `resolveTrickFireAttack` 才判 `fireTarget === general` 报错——校验发生在付牌之后，于是提示与丢牌同时出现。
- **改动位置**：
  - `client/src/engine/legal-actions.ts`：`OTHER_TARGET_TRICKS` 里火攻允许自己进候选；打自己时手牌数按「付完这张之后」算，
    只剩最后一张【火攻】时自己不给选（没有手牌可展示）。
  - `client/src/engine/game-actions/card-play-tricks.ts`：火攻的目标校验（存活 / 有手牌 / 黑色撞【帷幕】）前移到
    「即时锦囊统一移除手牌」之前，被拒不付牌。
  - `client/src/engine/game-actions/card-play.ts`：`resolveTrickFireAttack` 删掉「不能对自己使用」，保留兜底校验。
  - `client/src/engine/game-actions/card-play-tail.ts`：【晖云】视为【火攻】同样允许自己，手牌数按付完后算。
- **断言**：`checks/engine/_checks-engine-rules.ts` 新增两节共 8 条：目标候选含自己、可以对自己使用、
  先问自己展示一张、展示后自己弃同花色牌、照常造成 1 点火焰伤害；以及只剩一张时被拒、牌仍在手里、没进弃牌堆。
  顺带把该片里过期的「谋弈」版谋马超铁骑断言换成现行的「双方各展示一张手牌比颜色」4 条（与 `generals.ts` 的技能文本一致）。
- **顺带同步的旧断言**（都因前几批改版而失效，与本次修复一起扶正）：
  `_checks-skills-1.ts` 的「界华佗不再拥有除疠」改为 3 个技能并新增「界华佗拥有普济」；
  变体一致性清单里去掉 `ganning_qixi`（界甘宁奇袭已是独立改版 id `ganning_jie_qixi`，登记在 `SEPARATE_BASE_SKILL_IDS`）。
- **验证命令**：`npx tsc -b --force` 通过；`node scripts/run-engine-checks.mjs checks/engine/_checks-engine-rules.ts` 全部通过；
  `npm run check` 通过。

### 2026-12-08 F-220 卡死：两个用牌拦截钩子互相重触发（佐定 / 伏枭，seed 6573）

- **依据**：`npm run selfplay:bug` 种子 6470–6669 里唯一的超时 `seed=6573`；`--trace-all` 落盘的决策序列是
  `zhongyao_sp_zuoding/decline` 与 `simayi_sp_fuxiao/decline` 无限交替。
- **修复前现象**：`【佐定】` 与 `【伏枭】` 都在 `registerCardUseInterceptHook` 里接管同一张黑桃【杀】。
  佐定放弃 → `dispatchCardUse(..., { __zuodingResume: true })` 续跑；伏枭的钩子只认 `__fuxiaoResume`，
  认为这是新的一次用牌又拦一次；伏枭放弃 → 带 `__fuxiaoResume` 续跑 → 佐定再拦……每次都是 `decline`、局面不变，步数无限。
- **根因**：拦截钩子的续跑标记是各技能私有的，A 的续跑对 B 来说等于「全新的用牌请求」。
- **改动位置**：
  - `client/src/engine/game-actions/card-use-intercept.ts`：注册表入口统一按 `__xxxResume` 识别续跑（`RESUME_FLAG`），
    并把「这张牌已经接管过的钩子下标」记在 `state.cardUseInterceptAsked`；续跑时跳过已问过的钩子、未问过的照常询问，
    全新的一次用牌清空记录。这样既不会循环，也不会把后一个钩子一刀切跳过。
  - `shared/src/types/state.ts`：`GameState` 新增 `cardUseInterceptAsked?: { cardId: string; hooks: number[] }`。
  - 其它带私有续跑标记的技能（弘雅 / 会盟 / 空城 / 连理 / 业炎 / 狂傲 / 舍宴 / 集智）自动受益，不需要逐个改。
- **断言**：`checks/engine/_checks-brawl36.ts` 新增一节（顺序无关）：黑桃【杀】指定同时持有佐定 / 伏枭的角色时，
  （1）先问其中一个钩子；（2）它放弃后另一个仍会被问到；（3）两者各问一次后不再互相重触发；（4）原【杀】继续进入结算。
  第（3）（4）条在修复前必然失败。
- **验证命令**：`npx tsc -b --force` 通过；`_checks-brawl28`（弘雅）/ `_checks-brawl34`（会盟）/ `_checks-brawl35`（空城）/
  `_checks-brawl39`（伏枭）/ `_checks-brawl36`（佐定）全通过；seed 6573 由卡死变为 round 30 正常结束；
  种子 6670–6869 的 200 局批次完成 200 / 卡死 0 / 超时 0 / 拒绝 0。
- **顺带**：`checks/engine/_regression.ts` 逐局打印开始与耗时——完整搜索单局 0.6–2.7 分钟、六局面合计约 11 分钟，
  之前「长时间无输出」被误判成卡死，其实是慢。

### 2026-12-09 F-245 `generals-tags.xlsx` 位置分缓存列漂移：整列分母写错 + 一行没跟着重算（数据，已修复）

- **依据**：跑 `gen-general-tags.mjs` 时它自己报的告警——13 个位置分缓存列里有 13 列与「维度权重 + 公式」
  不一致；`--strict` 下直接失败。之前记的遗留项「表缺 `lvbu_shen` 行导致脚本失败」已经自然消失
  （脚本现在能生成 362 名武将），但暴露出这个更实质的漂移。
- **现象（修复前）**：
  - `暖色先动边锋适配性`（`warmFlankB`）：**324 行**不一致，最大偏差 6.20，
    例：界许劭表内 62.0455 / 公式 68.25；张裕 56.3636 / 62。
  - `SP孙权`：**整行 13 个缓存值**都与自己的十维对不上，例：冷主 29.5455 / 30.91、冷 A 36 / 38.5。
  - 合计 **336 个单元格**过期。
- **根因**：
  - `warmFlankB` 那一列整列按 `Σ|w| = 44` 算，而它自己的权重行 `Σ|w| = 40`。用界许劭反算：
    `10 × 273 / 44 = 62.045`，`10 × 273 / 40 = 68.25` —— 分子对、分母错，说明这一列是从别的权重行
    （Σ|w| = 44 的座位）复制来的，或权重行改成 40 之后没重算。
  - `SP孙权` 是十维改过、整行缓存没重算。
- **改动**：
  - 只改 `docs/武将标签/generals-tags.xlsx` 里那 336 个缓存单元格的文本值（`xl/worksheets/sheet1.xml`
    就地替换，其余条目、样式、冻结窗格、列宽都原样保留），按公式重算后写回。
  - `npm run tags:gen` 重生成 `client/src/engine/general-tags.ts`——`git diff` 只有 `xlsxSha256` 一行变，
    证明缓存列不参与引擎：位置分在运行时按公式现算，引擎行为零变化。
  - `_position-check.ts` 补 2 条断言：界许劭暖B = 68.25、SP孙权冷主 = 30.91（对应两处根因；改表前会红）。
  - 备份在 `client/.batch/generals-tags.backup.xlsx`，对照清单在 `client/.batch/tags-cache-fix.csv`。
- **验证**：`node scripts/gen-general-tags.mjs --strict` 退出码 0（此前报 13 列不一致）；
  控制台「武将 362 名 / 位置 13 个」不变；`run-checks.mjs position` 全绿（含新增 2 条）；
  重生成后 `check:selfplay:fast` 20 局 `failures=0` `rejected=0` `hashAgg=ffc50d913210dff4`，与改表前一致
  （`general-tags.ts` 的 `git diff` 也只有 `xlsxSha256` 一行，缓存列不进引擎）。
  本次核验时 `tsc -b --force` 另有一处报错在 `checks/repo/_design-token-check.ts`、`responses/support.ts`
  引了尚未导出的 `offerFuxunConvert`，均为并行作者在建的文件，与本批无关（前者是 UI 设计 token 检查）。

### 2026-12-09 F-244 P1c 第三十三段：`dying.ts` 最后一处武将判定归位（劝封①的技能拥有性判断）

- **依据**：F-237 之后的 P1c 余项——`HAS_SKILL_BASELINE` 里 `dying.ts` 仍记 1 处。
  先前的批次记录把它写成「断肠」，实际读下来是 `resolveYanghuiyuQuanfengDeath`（劝封①），
  也就是羊徽瑜获得阵亡者技能时的那句 `.filter(id => !lostOnCard.includes(id) && !hasSkill(yh, id))`。
  本条目同时更正旧记录中的技能名。
- **判断**：这句**不是**「核心认识某个武将」。它拿的是 `getGeneralById(target.generalId).skills` 里的
  **动态 id**，问的是「这个技能此刻是否仍在该角色身上」。所以既不该照空城那样做纯谓词，
  也不该照伤害那样开 stage——真正的问题是**命名**：核心文件里只要出现 `hasSkill(` 这个别名，
  ratchet 就不区分「字面量 id 的单点判定」与「动态 id 的拥有性查询」，把后者也算进结构债。
- **改动**：
  - `dying.ts` 改为从 `../skill-state` 直接引 `generalHasSkill`，`:242` 的 `hasSkill(yh, id)` →
    `generalHasSkill(yh, id)`；同时删掉从 `./base` 引的 `hasSkill`（`./base` 里它只是
    `generalHasSkill as hasSkill` 的别名，两者同一函数）。
  - `resolveYanghuiyuQuanfengDeath` 由模块内 `function` 改为 `export function`，让检查能直接驱动它
    （此前只能通过一整条响应链间接到达）。
  - `_import-guard-check.ts` 的 `HAS_SKILL_BASELINE`：`dying.ts` 1 → **0**。核心三个文件全部为 0。
- **等价性说明**：同函数换名，行为零变化——`hasSkill` 与 `generalHasSkill` 是同一实现，
  形态归一并由 `skillMatches` 负责；判据顺序（先 `lostOnCard` 再拥有性）也未改。
- **回归断言**（`_checks-core.ts` 新增 2 条）：预置羊徽瑜已持有【武圣】，劝封关羽后
  只新增【忠义】、不重复计【武圣】，且体力上限 +1、回复 1 点；结算前【弘仪】进 `lostSkills`。
  这两条在把 `generalHasSkill` 换回 `hasSkill` 时仍然通过（同函数），
  真正的 ratchet 是 `_import-guard-check` 的基线：退回 `hasSkill(` 会让 `dying.ts` 计数变 1 > 0 直接报红。
- **验证命令**：`tsc -b --force --pretty false` 无输出；`_checks-core` 全绿；`import-guard` / `skill-packages` / `doc-links` 全通过
  （`skill-packages` 本批已无遗留红项）；`check:selfplay:fast` 20 局 `failures=0` `rejected=0`
  `hashAgg=ffc50d913210dff4`（与 F-236 / F-237 一致）；`check:regression` 六场景 `mistakes` 全 0。
- **步数漂移归因（`ddz-landlord` 186 → 156）**：本批回归里只有这一项步数变了，其余五项（303 / 227 / 199 / 250 / 121）
  与 F-230～F-237 逐批一致。做了三步核对：
  ① 回归日志里 `yanghuiyu` / `劝封` 命中数为 0，说明劝封那条路径根本没跑；
  ② 单跑 `runDdzSelfPlay('landlord', 8000)` 复现 156；把 `dying.ts` 临时改回 `hasSkill` 再跑，**仍是 156**，
     改回 `generalHasSkill` 后一致 —— 与本批改动无关；
  ③ 时间线：上一批回归 00:25 结束，之后到本批启动之间，并行作者改了 `respond-helpers` / `ai-respond-targets` /
     `respond-batch` / `respond-simple` / `turn-discard-phase` / `turn-manager` / `pending-context` / `base` /
     `respond-confirm*` 一批文件。
  结论：漂移来自并行的响应与回合改动，不是本批；本批不改任何判据。

### 2026-12-09 F-237 P1c 第三十二段：旧版无谋判据收敛，`legal-actions` 的武将判定归零

- **依据**：F-236 的遗留项。燔心授予的旧版【无谋】（`shenlvbu_wumou`）判据被拆在两层：
  `legal-actions.ts` 判「没有“暴怒”则此牌无效」，`card-use.ts` 结算时再判一次并扣标记。
- **修复前现象**：两处各自内联「非延时锦囊 + `hasSkill('shenlvbu_wumou')`」，
  可用性侧只判 `fanxinBaoNu <= 0`，结算侧才真正扣 1 枚；两份判据一旦不一致，
  就会出现「候选层说能出、结算层说无效」或反之。
- **改动**：
  - 新建 `src/engine/fanxin-predicates.ts`（放 `engine/` 根：`legal-actions.ts` 属核心文件，
    `card-use.ts` 不在按值导入技能包的白名单里），导出三个函数：
    - `wumouApplies(g, card)`：非延时锦囊且持有旧版无谋；
    - `wumouBlocked(g, card)`：适用但「暴怒」不足 → 此牌无效；
    - `wumouPay(state, g, card)`：结算时支付，返回 null 表示放行（已扣标记并记日志）、
      字符串表示被拦下的原因。**扣标记与日志一起搬进这里**，调用方不再各写一份。
  - `legal-actions.ts` 改为 `if (wumouBlocked(active, card)) return '【无谋】：…'`；
    `card-use.ts` 改为 `const wumouErr = wumouPay(state, general, card)`。
  - `_import-guard-check.ts` 新增检查「旧版无谋的引擎判据只有 `fanxin-predicates.ts` 一处」；
    `HAS_SKILL_BASELINE` 的 `legal-actions.ts` 1 → **0**（核心三个文件的单点判定全部归零）。
- **不混淆新版无谋**：神吕布的 `lvbu_shen_wumou`（普通锦囊当【杀】使用）是另一个技能，
  实现在 `brawl29-skills.ts`，本批完全没碰；新检查的参数也只匹配旧版 id。
- **等价性说明**：牌型判据、`fanxinBaoNu <= 0` 门槛、错误文案、扣 1 枚与日志文案全部原样；
  唯一的结构变化是「结算侧不再先判技能、再判标记」，而是由 `wumouApplies` 统一短路。
- **回归断言**（`_checks-core.ts` 新增 2 条）：无“暴怒”时非延时锦囊被拦、基本牌不受影响、
  `wumouPay` 返回原因；有 1 枚时 `wumouPay` 放行且标记扣到 0。
- **验证命令**：`tsc -b --force --pretty false` 无输出；`_checks-core` 全绿；`import-guard` 通过（含三条单点检查）；
  `check:selfplay:fast` 20 局 `failures=0` `rejected=0` `hashAgg=ffc50d913210dff4`
  ——与上一批（F-236）相同，说明 F-236 与本批都未改行为，上一批那次 `hashAgg` 变化来自同期并行改动；
  `check:regression` 六场景 `mistakes` 全 0。

### 2026-12-08 F-236 P1c 第三十一段：流转判据收敛（标记 / 拦截 / 回收共用一份查找）

- **依据**：F-235 的遗留项——流转的三段（标记、拦截、回收）各自 `findIndex` 找刘巴，
  候选层与结算层是两份实现。
- **改动**：新建 `src/engine/liuzhuan-predicates.ts`，导出
  `liubaOwnerIndex(state)`（存活且持有【流转】的角色下标）与
  `liuzhuanAllowsTarget(state, activeIdx, card, idx)`（带本回合 `liubaBlockTurn` 的牌能否指定该下标）。
  调用方改为 `card-use.ts`（结算剔除）、`liuba-skills.ts`（候选层守卫）、
  `brawl16-skills.ts`（标记① 与回收②）。
  `_import-guard-check.ts` 新增「流转的引擎判据只有 `liuzhuan-predicates.ts` 一处」。
- **等价性说明**：`liubaBlockTurn === state.turnSerial` 门槛、`target !== active` 的排除、
  存活判定与 `hasSkill('liuba_liuzhuan')` 全部原样；只是把「谁是刘巴」收敛成一次查找。
- **回归断言**（`_checks-core.ts` 新增 1 条）：谓词与标记一致——非刘巴目标放行、刘巴本人目标拦截，
  且 `liubaOwnerIndex` 指向刘巴。
- **验证命令**：`tsc -b --force` 无输出；`_checks-core` 全绿；`import-guard` 通过；
  `check:selfplay:fast` `failures=0` `rejected=0`；`check:regression` 六场景 0 失误。
- **备注**：本批 `hashAgg` 由 `8b2ef92c5dc717ef` 变为 `ffc50d913210dff4`。核对后判定为同期并行改动
  （`local-ai-play-candidates.ts` 在本批写入过程中被改写）；下一批（F-237）在同一 `hashAgg` 下跑出相同值，
  反证 F-236 本身未改行为。

### 2026-12-08 F-235 P1c 第三十段：空城判据单点收敛（31 处内联 → 一个谓词）

- **依据**：F-234 的遗留项。空城的守卫表与结算层当时是两份实现：守卫表在 `legal-target-hooks`，
  结算/候选/技能包里还有二十余处各自内联「`hasSkill('zhugeliang_kongcheng')` + 无手牌」，
  写法有三种变体（先判技能 / 先判手牌 / 外层取反），迟早会漂移。
- **修复前现象**：`src/engine` 内（不含 `ai/`）共 31 处内联该判据，分布在 18 个文件：
  `card-play.ts`(3)、`skill-hooks.ts`(5)、`skill-resolve.ts`(4)、`card-play-tail.ts`(2)、
  `respond-batch.ts`(2)、`skill-core.ts`(2)、`skill-use.ts`(2)，以及 `brawl5-skills` /
  `card-play-tricks` / `classic-extra-skills` / `huatuo-sp-skills` / `options` / `respond-confirm-cases` /
  `skill-asks` / `skill-asks-b` / `skill-response` / `wenqin-kuangao` / `responses/support` 各 1 处。
- **改动**：
  - 新建 `src/engine/target-predicates.ts`，导出一个谓词 `kongchengBlocksTarget(g)`：
    「无手牌且持有【空城】」。放在 `engine/` 根而不是技能包，是因为它要被 18 个文件按值引用，
    而其中多数不在 `PACK_VALUE_IMPORT_ALLOWED` 名单里——谓词模块不是技能包，不受该规则约束。
  - 31 处内联全部换成 `kongchengBlocksTarget(...)`，只换调用不改逻辑（取反仍在原处）。
    两处手牌优先的写法（`hand.length === 0 && hasSkill(...)`）与技能优先的写法一起收敛。
  - `zhugeliang-skills.ts` 的守卫也改为调谓词，守卫表与结算层从此只有一份判据。
  - `_import-guard-check.ts` 新增一条检查「空城的引擎判据只有 `target-predicates.ts` 一处」：
    扫描 `src/engine`（跳过 `ai/`）里仍出现 `hasSkill(..., 'zhugeliang_kongcheng')` 的文件并列出来。
    这条在收敛前会列出 18 个文件，是这批的「修复前会失败」的断言。
  - 同批把 `HAS_SKILL_OUTSIDE_BASELINE` 的 `card-play.ts` 93→90、`skill-resolve.ts` 40→36 下调。
- **等价性说明**：`hasSkill` 与 `hand.length === 0` 都是纯读，交换顺序不改变结果，
  因此三种变体收敛成同一谓词是等价变换。AI 侧（`local-ai*` / `ai-*`）用的是 `knowsSkill`
  （「玩家是否知道这个技能」），与引擎的「是否真持有」不是一回事，**未动**，
  也因此新检查显式跳过 `ai/` 目录。
- **验证命令**：`tsc -b --force --pretty false` 无输出；`_checks-core` 全绿（F-234 那 4 条空城/流转/奇才断言照旧）；
  `import-guard` 通过（含新增的单点检查）；`check:selfplay:fast` 20 局
  `failures=0` `rejected=0` `hashAgg=8b2ef92c5dc717ef`（连续五批一致）；
  `check:regression` 六场景 `mistakes` 全 0。
- **注意（批量替换的操作坑）**：给 18 个文件插 import 时，按「最后一行以 `import ` 开头」定位会命中
  多行 import 的 `import {` 首行，把语句插进花括号里（`respond-confirm-cases.ts` 等 5 个文件因此语法报错）。
  正确锚点是「以 `} from '...'` 结尾的行或单行 import」，或直接按既有 import 段落收尾定位。

### 2026-12-08 F-234 P1c 第二十九段：空城 / 流转 / 奇才①的合法目标守卫（`legal-actions` 的武将判定 4 → 1）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §3 第一处结构债在 `legal-actions.ts` 的余项。
  这三处都是**纯查询**（只读状态、不弹询问），因此可以作为合法性守卫搬走，不必像伤害那样开 stage。
- **修复前现象**：`targetAllowed` 里内联判「无手牌 + 空城 + 【杀】/【决斗】」；
  `liubaBlocks` 判「本回合获得的牌 + 刘巴」；`nearOnly` 里 `hasSkill(active,'huangyueying_qicai')` 直接
  返回「无距离限制」。三处都把武将 id 与语义写在核心。
- **改动**：
  - 新建 `legal-target-hooks.ts`，两张表：
    `target` / `trickTarget` 守卫（返回 false = 不可指定）与 `rangeFree`（返回 true = 无视距离）。
    **分两 stage 是必须的**：`targetAllowed` 也服务借刀的双目标校验，而流转只作用于 `trickTargetAllowed`，
    合进同一 stage 会把借刀的持刀者/被杀者一起过滤掉。
  - 空城 → 新建 `zhugeliang-skills.ts`（`target` stage）；
    流转 → 新建 `liuba-skills.ts`（`trickTarget` stage，`liubaBlockTurn` 判据原样）；
    奇才① → 并入 `huangyueying-skills.ts`（`rangeFree` 表，基 id 查询同时命中界版）。
  - `legal-actions.ts` 删掉 `liubaBlocks`，`trickTargetAllowed` 与 `cardUseInfoOutsideAction`
    都改为调守卫表；`nearOnly` 改为查 `rangeFree` 表。
  - `hasSkill` 出现次数 4 → 1（只剩神吕布【无谋】，它的判据带「暴怒」标记计数与转化语义，单独一批）。
- **等价性说明**：三条判据的入参顺序与短路次序原样；空城只挡【杀】/【决斗】，不影响【顺手牵羊】；
  流转仍只作用于锦囊目标层。`rangeFree` 的签名只带「谁在出牌 + 目标下标」不带牌，
  因为落点（顺手牵羊/兵粮寸断的距离检查）本来就不看具体牌——带牌参数会让钩子误以为可以对任意牌生效。
- **回归断言**（`_checks-core.ts` 新增 4 条）：空城无手牌时不能被【杀】指定、有手牌后可以；
  空城不对【顺手牵羊】设限；流转：本回合获得的牌不能指定刘巴、换回合后放行；
  奇才①：持有者命中 `rangeFree`、未持有者不命中。
- **验证命令**：`tsc -b --force --pretty false` 无输出；`_checks-core` 全绿；`import-guard` 通过（棘轮 1）；
  `skill-packages` 仅剩并行作者的 `brawl43-skills`；`check:selfplay:fast` 20 局
  `failures=0` `rejected=0` `hashAgg=8b2ef92c5dc717ef`（连续四批一致）；
  `check:regression` 六场景 `mistakes` 全 0。
- **遗留（后续批次）**：
  - 空城的**结算侧**判据仍内联在 `card-play.ts` / `respond-*.ts` / `skill-resolve.ts` 等十余处，
    与守卫表是两份实现；收敛成同一个谓词函数属「空城单点收敛」批次（只换调用，不改逻辑）。
  - 流转的结算侧剔除仍在 `card-use.ts`、`brawl16-skills.ts`。
  - `legal-actions.ts` 剩神吕布【无谋】1 处；`dying.ts` 剩断肠 1 处。

### 2026-12-08 F-233 P1c 第二十八段：奇才② / 寸目 / 展骥——共用 helper 钩子化，`damage.ts` 的武将判定清零

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §3 第一处结构债的最后一组余项。
  这三处不在 `dealDamage` 里，而嵌在两个**共用 helper** 内部：
  `removeCardFromHandOrEquip`（所有「从手牌/装备区取一张牌」的路径都走它）与
  `drawForGeneral`（所有经由核心的摸牌都走它）。因此不能整函数搬走，只能钩子化。
- **修复前现象**：奇才② 在 `removeCardFromHandOrEquip` 的装备分支里直接判
  「防具 + 界黄月英 + 非自己回合」，命中后记日志并返回 `{ error }`；
  寸目在 `drawForGeneral` 里用 `hasSkill('xuyou_cunmu') || hasSkill('pengyang_cunmu')` 决定从牌堆底摸；
  展骥在同一个函数尾部判「出牌阶段 + 非重入 + 有技能」后自己摸一张。
- **改动**：
  - 新建 `equip-loss-hooks.ts`：`registerEquipLossVetoHook` / `runEquipLossVeto`，钩子返回**否决原因字符串**
    （`null` 表示放行），核心把它原样作为 `{ error }` 返回——这样「取消原因」仍由技能自己定义，
    不会在核心里留下一句技能文案。
  - 奇才② → 新建 `huangyueying-skills.ts`（奇才① 仍散在 `card-play-tricks.ts` / `skill-use.ts` 等处，
    归位时并进这个包）。
  - `draw-event-hooks.ts` 新增两条表：`registerDrawSourceHook` / `runDrawSourceHooks`（返回 true 即从牌堆底摸）
    与 `registerDrawExtraHook` / `runDrawExtraHooks`（摸牌并记账之后追加一次独立摸牌）。
    来源与张数各用一张表：合并会让后来者只能二选一。
    「牌堆底摸出的牌仍要 `noteDeckDraws`」这一步留在核心，属于牌堆框架而不是技能。
  - 寸目 → 新建 `xuyou-skills.ts`（许攸 / 彭羕两个 id 共用同一实现，与原 `hasSkill` 双 id 判断等价）。
  - 展骥 → 并入 `pangtong-sp-skills.ts`（该包已有送丧），`zhanjiDrawing` 重入保护原样保留；
    落点仍在「获得牌计数」之后、泽烈之前。
  - `damage.ts` 的 `hasSkill` 出现次数 4 → **0**，`_import-guard-check` 基线同步降到 0
    （保留该条基线而不是删除条目：之后任何人往 `damage.ts` 里加武将单点判定都会被拦下）。
- **等价性说明**：奇才② 的三条判据、日志文案、取消原因字符串一字未改；否决表按注册顺序取第一条命中，
  其它装备槽位直接放行。寸目只换了「谁决定方向」，从牌堆底摸仍是 `pop()` + `noteDeckDraws`。
  展骥仍是 `drawCards(1)` 直接进手牌、计入 `gainedCardsThisTurn`、日志文案不变。
- **回归断言**（`_checks-core.ts` 新增 4 条）：他人弃置界黄月英的防具被否决且防具仍在；
  她自己回合内不否决（防具正常离区）；许攸摸牌取自牌堆底且牌堆顺序不变；
  出牌阶段内 SP庞统经 `drawForGeneral` 摸一张后再追加一张。
- **验证命令**：`tsc -b --force --pretty false` 无输出（首次增量构建报过一条假的「重复声明」，
  `--force` 后消失，属 `.tsbuildinfo` 陈旧）；`_checks-core` 全绿；`import-guard` 通过（棘轮 0）；
  `skill-packages` 仅剩并行作者的 `brawl43-skills`；`check:selfplay:fast` 20 局
  `failures=0` `rejected=0` `hashAgg=8b2ef92c5dc717ef`（与前两批一致）；
  `check:regression` 六场景 `mistakes` 全 0。
- **收尾状态**：`damage.ts` 已不再直接认任何武将 id（P1c 的第一处结构债在 `damage.ts` 侧清零）；
  全仓仍剩 `dying.ts` 1 处、`legal-actions.ts` 4 处，属后续批次。

### 2026-12-08 F-232 P1c 第二十七段：仁政 / 死志——共用 helper 里的一处记账与一处重复判定

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §3 第一处结构债的余项。这两个点都在
  `dealDamage` 中段，但不是内联块：仁政是通过 `notifyRenzhengOnce` 被两处调用（护甲吸收、减伤记账），
  死志则是「外层前置判 + 内层实现已判」的重复。
- **修复前现象**：`notifyRenzhengOnce` 自己 `find` 持有【仁政】的存活角色，并把 `renzheng` 去重键
  写在核心；死志在调 `sizhiAskHook?.()` 之前多判一次 `hasSkill(target,'diaochan_sp_sizhi')`，
  而注入的实现 `maybeDiaochanSpSizhi` 第一行就是同一个判定。
- **改动**：
  - 仁政 → 实现搬进 `luotong-skills.ts`，核心加 `initRenzhengHook` setter，`notifyRenzhengOnce`
    只留 `hook?.(state, done)`；两个调用点（护甲吸收 / 减伤记账）签名与位置不变。
  - 死志 → 删掉 `dealDamage` 里那句外层 `hasSkill`，改由实现内的判定负责；`initDiaochanSpSizhi`
    的注入方式不动（它是因为 `pindian` 反向依赖才做成 setter 的，见 F-1xx 既有的环说明）。
  - `hasSkill` 出现次数 6 → 4。
- **等价性说明**：仁政的去重键、摸牌数量（2）、日志文案原样；`done.add('renzheng')` 仍发生在
  「找到持有者之前」——保持「本次伤害只结算一次仁政」的语义，即使持有者已阵亡也不会二次触发。
  死志去掉外层判后，判定改在实现内进行，未持有者仍在第一行 `return false`，不会误弹询问。
- **回归断言**（`_checks-core.ts` 新增 3 条）：护甲吸收伤害后骆统摸两张、护甲按吸收量减少；
  死志持有者受伤后弹出询问；非持有者受伤不询问（后两条一起把「去掉外层判」钉住）。
- **验证命令**：`tsc -b --pretty false` 无输出；`_checks-core` 全绿；`import-guard` 通过（棘轮 4）；
  `check:selfplay:fast` 20 局 `failures=0` `rejected=0` `hashAgg=8b2ef92c5dc717ef`（与上一批一致，
  说明本段未改行为）；`check:regression` 六场景 `mistakes` 全 0。

### 2026-12-08 F-231 P1c 第二十六段：明哲 / 泥首 / 评荐三个整函数下沉（核心只留注入式出口）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §3 第一处结构债的「整函数只服务一个技能」余项。
  这三个函数不是 `dealDamage` 里的内联块，而是**被十余处调用点静态 import 的模块级函数**，所以不能照前几批
  开钩子 stage——那样调用点要全改签名。
- **修复前现象**：`damage.ts` 里 `checkMingzhe`（约 107 行，进 10 余处弃牌/失去牌路径）、`triggerNishou`
  （约 202 行，弃牌路径）、`maybePingjian`（约 382 行，行动/结束/受伤三时机）各自把技能 id 写死在核心；
  `dealDamage` 在调 `maybePingjian` 之前还多判一次 `hasSkill(target,'xushao_pingjian')`，与函数内部的同一判重复。
- **改动**：
  - `damage.ts` 三处改为「`initXxx` 注入 + 同名出口」：新增 `initMingzheCheck` / `initNishouHook` /
    `initPingjianHook` 三个 setter，`checkMingzhe` / `triggerNishou` / `maybePingjian` 只保留 `hook?.(...)` 一行。
    **外部调用点的 import 路径与签名都不变**，因此 `options.ts`、`respond*.ts`、`skill-asks*.ts`、
    `turn-end-phase.ts`、`turn-manager.ts`、`dying.ts` 的 deps 一处都不用动。
  - 明哲 → 新建 `zhugejin-skills.ts`（诸葛瑾可发动版与界版锁定技的形态判定一起搬）；
    泥首 → 新建 `quhuang-skills.ts`（含 `nishouSwapPhase` 同回合去重）；
    评荐 → 新建 `xushao-skills.ts`（含【评鉴】共用基 id 的排除与 `pingjianSkillPool` 的调用方过滤）。
  - 三个包都在**模块求值时自行注册**（包内直接调 `initXxx`），不依赖 `index.ts` 额外调用初始化；
    `index.ts` 仍按侧载惯例加三条副作用 import，`skill-packages.ts` 清单同步登记。
  - 删掉 `dealDamage` 里那句冗余的 `hasSkill(target,'xushao_pingjian')` 前置判断（判在本实现内）。
  - `hasSkill` 出现次数 12 → 6，`_import-guard-check` 的棘轮基线同步降到 6。
- **等价性说明**：三处判据、队列去重键（`skillId`）、日志文案、询问字段（`nishouCardId` / `pingjianTiming`）
  与选项生成全部原样；`checkMingzhe` 的 `immediate` 参数照样透传到 `askSkill`；评荐池仍由核心的
  `pingjianSkillPool` 产出，包只做「已获得过滤 + 随机抽三」。
  唯一的行为差异是「未注册实现时这三个出口是空操作」——等价于原来「没有该技能」，不会静默改判。
- **回归断言**（`_checks-core.ts` 新增 4 条）：界诸葛瑾于出牌阶段外失去红牌直接摸一张且不入队；
  诸葛瑾可发动形态弹出询问、未直接摸牌；泥首装备牌进弃牌堆后弹出「当闪电 / 交换手牌」二选一；
  评荐在行动阶段抽三张入队，且界许劭的【评鉴】形态不触发。
- **验证命令**：`tsc -b --pretty false` 无输出；`_checks-core` 全绿（含本节 4 条）；`import-guard` 通过（棘轮 6）；
  `skill-packages` 仅剩并行作者的 `brawl43-skills`；`check:selfplay:fast` 20 局 `failures=0` `rejected=0`；
  `check:regression` 六场景 `mistakes` 全 0。
- **备注**：本批 `selfplay` 的 `hashAgg` 为 `8b2ef92c5dc717ef`，与近四批的 `29aec62b46afdfc1` 不同，
  原因是同期并行改动（`index.ts` / `respond-tail.ts` / `audio/voice.ts` 等）在跑批过程中被反复改写；
  胜平负分布仍是 12/8、`rejected=0`，且完整回归六场景 0 失误，故不作为本批的等价性证据。

### 2026-12-08 F-230 P1c 第二十五段：狞恶 / 覆斗归位（本回合受伤计数随技能一起搬走）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §3 第一处结构债余项。狞恶与覆斗都挂在
  `dealDamage` 的尾部记账段，前者在濒死之前、后者在本回合受伤累加之后。
- **修复前现象**：狞恶读 `target.damageTimesThisTurn` 自增并判断「本回合第二次受伤」，然后让界典韦摸一张、
  弃受伤者装备区一张牌；覆斗在「受伤者是谋曹爽且伤害来自其他角色」时把来源座位写进 `fudouDamagedBy`（同名去重）。
  两段都把技能 id 与全部结算细节写在核心。
- **改动**：
  - `damage-aftershock.ts` 新增 stage `ninge` / `fudou`（仍是一 stage 一位置：中间夹着濒死与其它尾部记账）。
  - 狞恶 → 新建 `dianwei-jie-skills.ts`，把只服务它的 `damageTimesThisTurn` 自增与计数读取一并搬进包；
    `turn-start-phase.ts` 的回合清零仍留在核心（那是回合框架，不属于某个技能）。
  - 覆斗 → 新建 `caoshuang-mou-skills.ts`；`damage.ts` 两段内联换成两条钩子调用。
  - `hasSkill` 出现次数 14 → 12。
- **等价性说明**：计数累加时机、`damageTimesThisTurn === 2` 的判据、弃装备的选牌顺序、日志文案与
  `fudouDamagedBy` 的去重语义全部原样。
- **回归断言**（`_checks-core.ts` 新增 2 条）：狞恶在第二次受伤后典韦摸一张并弃其装备、计数变 2；
  覆斗受到伤害后记录来源且同名来源只记一次。
- **夹具坑**：`caoshuang_mou_fudou` 由【返势】授予、不在谋曹爽的原生技能表，`hasSkill` 恒 false，
  夹具必须写 `acquiredSkills = ['caoshuang_mou_fudou']` 才触发。
- **验证命令**：`tsc -b` 无输出；`_checks-core` 全绿；`import-guard` 通过（棘轮 12）；
  `check:selfplay:fast` 20 局 `failures=0` `rejected=0` `hashAgg=29aec62b46afdfc1`；
  `check:regression` 六场景 `mistakes` 全 0。

### 2026-12-08 F-229 P1c 第二十四段：恪守 / 竭缘两个询问型归位（`jieyuanOptions` 一并搬走）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §3 第一处结构债余项。恪守与竭缘是
  `dealDamage` 里最后两个「弹询问就中断结算」的内联块，位置在绝烈之后、武烈之前。
- **修复前现象**：恪守在 `amount > 0 && attacker !== target && 双方存活` 的判断里读
  `opts.keshouDone` 与 `sameColorPairAvailable`，然后 `unshift` 询问并 `return`；竭缘紧随其后，
  用 `jieyuanOptions` / `isJieyuanCard` 两个模块级 helper 生成选项，按「造成侧先、受方侧后」顺序询问。
  三个函数都把技能 id 写死在核心。
- **改动**：
  - `damage-prevent-hooks.ts` 新增 stage `keshou` / `jieyuan`（仍是一 stage 一位置；两侧之间夹着武烈、
    宽释、绝情等防止块，顺序不能合并）。
  - 恪守 → 新建 `lukang-skills.ts`（`keshouDone` 去重键原样保留在 `keshouOpts`）；
    竭缘 → 新建 `lingju-skills.ts`，并把 `jieyuanOptions` / `isJieyuanCard` 一起搬进该包。
  - `damage.ts` 两段内联换成两条钩子调用，删掉两个 helper；`hasSkill` 出现次数 18 → 14。
- **等价性说明**：判据、选项生成、询问字段（`keshou*` / `jieyuan*`）、`resume()` 的恢复 opts 全部原样；
  竭缘仍然是「遇到第一个有空选项的持有者就询问并中断」，没有选项时返回 false 继续结算。
- **回归断言**（`_checks-core.ts` 新增 3 条）：恪守有两张同色手牌时询问且伤害未入账；同色牌不足时不询问；
  竭缘造成伤害时询问、选项里带「不发动」且伤害未入账。
- **验证命令**：`tsc -b` 无输出；`_checks-core` 全绿；`import-guard` 通过（棘轮降到 14）；
  `skill-packages` 仅剩并行作者的 `brawl43-skills`；`check:selfplay:fast` `failures=0` `rejected=0`
  （`hashAgg` 与前两批一致）；`check:regression` 六场景 `mistakes` 全 0。

### 2026-12-08 F-228 P1c 第二十三段：修好 / 公清 / 无双②三块中段归位（各自按原位开 stage）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §3 第一处结构债余项。这三块都在
  `dealDamage` 扣血之前的中段，且**位置卡在别的通用逻辑中间**，不能并进已有的 `amount` / 早期 stage。
- **修复前现象**：
  - 修好（邓芝）是完整的内联块，判断「造成/受到其他角色伤害」并 `unshift` 询问后 `return`，
    位置在同协之后、潜袭之前；
  - 公清（潘濬）把 `amount` 直接改成 1 或 +1，位置在誓仇之后、逆固之前，两头都串着别的锁定修正；
  - 无双②（谋吕布）判断【杀】/【决斗】、回合限一次后 `amount += 1`，位置在凌人与绝烈之间。
- **改动**：
  - `damage-prevent-hooks.ts` 新增 stage `xiuhao`；`damage-modify-hooks.ts` 新增 stage `gongqing` / `wushuang`
    （都是「一个 stage 只服务一个位置」的形态，理由与 §6.27 / §6.28 相同：顺序比聚合更重要）。
  - 修好 → 新建 `dengzhi-skills.ts`（返回 true 表示已被接走，询问里带 `xiuhaoOpts` 含 `skipXiuhao`）；
    公清 → 新建 `panjun-skills.ts`（返回增量 `1 - amount`，等价把值改成 1，且原值已是 1 时不重复记日志）；
    无双② → 并入 `brawl2-skills.ts`（谋吕布的利驭已在该包）。
  - `damage.ts` 三块内联换成三条钩子调用；`hasSkill` 出现次数 22 → 18。
- **等价性说明**：三处判据、`staticDone` 键（`gongqing` / `lvbuMouWushuang`）、`xiuhaoTurn` 记账、
  询问字段与日志文案都原样搬走。修好是唯一提前到 `preventCtx()` 的调用点，因此把
  `const nature = opts?.nature ?? 'normal'` 的定义从「造成伤害时改属性」之前**提前到 `preventCtx` 定义之前**——
  否则 `preventCtx()` 会读在初始化之前的 `nature`（TDZ，表现为 `ReferenceError: Cannot access 'nature' before initialization`）。
- **回归断言**（`_checks-core.ts` 新增 3 条）：修好造成其他角色伤害时询问且伤害未入账；
  公清在来源攻击范围 <3 时把 2 点伤害压成 1；无双②使用【杀】的伤害 +1。
- **验证命令**：`tsc -b` 无输出；`_checks-core` 全绿；`import-guard` 通过（`hasSkill` 棘轮降到 18）；
  `skill-packages` 仅剩并行作者的 `brawl43-skills`；`check:selfplay:fast` `failures=0` `rejected=0`
  （`hashAgg` 与上一批一致）；`check:regression` 六场景 0。

### 2026-12-08 F-227 P1c 第二十二段：亢锐 / 失路 / 勤励 / 放逐四个整函数归位（存活段早段新锚点）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §3 第一处结构债余项——`damage.ts` 里
  还有四个**整函数只服务一个技能**的模块级 helper（亢锐 `maybeKangrui`、失路 `maybeWangguanShilu`、
  勤励 `maybeWangaiQinliDamage`、极略·放逐 `maybeJilueFangzhu`），它们靠函数名就把技能 id 写死在核心。
- **修复前现象**：四段在存活段里按 亢锐 → 失路 → 勤励 → 矜谨 → … → 潜龙 → 放逐 → 评鉴 的顺序内联，
  核心直接用 `hasSkill(g, 'zhangyi_sp_kangrui')` 等四个 id 找持有者。其中亢锐的判据是
  `target.damageTakenThisTurn`，必须在本次伤害累加之前，所以它的位置比矜谨更早。
- **改动**：
  - `damage-aftershock.ts` 新增锚点 `afterDamageAliveEarly`（在 `afterDamageAliveJinjin` 之前），
    亢锐 order 10 / 失路 order 20 / 勤励 order 30 复原原顺序。
  - 亢锐 → 新建 `zhangyi-sp-skills.ts`（SP张翼的包此前不存在，基版在 `zhangyi-skills.ts`）；
    失路 → 新建 `wangguan-skills.ts`；勤励 → 并入已有 `new-brawl-skills.ts`（该包已有勤励的
    「摸牌」与「回合结束弃置结算」两段）；放逐 → 并入 `simayi-shen-skills.ts`（该包已有忍戒 / 连破 / 完杀）。
  - 放逐登记在 `afterDamageAliveCard` 的 order 50：它原位置在潜龙（order 40）之后、评鉴之前，同锚点续号即可。
  - `damage.ts` 删掉四个函数与两处注释，调用点换成一次 `runDamageAftershocks('afterDamageAliveEarly', …)`；
    `maybeKangrui` / `maybeJilueFangzhu` 从文件尾部的外导清单移除（无外部引用）。
- **等价性说明**：四个函数的判据与副作用原样搬走，唯一的结构变化是「调用点从三次函数调用变成一次锚点」；
  亢锐仍在累加之前，放逐仍在潜龙之后。`zhangyi-sp-skills.ts` 里把 `unshift` 入队单独抽成
  `enqueueKangruiAsk`，仅为可读性，行为不变。
- **回归断言**（`_checks-core.ts` 新增 4 条）：亢锐本回合首次受伤询问并记下 `kangruiTurn`；
  失路受伤后摸体力值数张；勤励受 2 点伤害摸 2 张且全部标记为“勤励”牌；放逐有“忍”时询问选目标。
  放逐夹具的坑：`simayi_shen_fangzhu` **不在武将原生技能表里**（由【极略】授予），
  夹具必须写 `acquiredSkills = ['simayi_shen_fangzhu']`，否则 `hasSkill` 恒为 false、断言假红。
- **守卫棘轮**：`_import-guard-check` 的 `HAS_SKILL_BASELINE` 中 `damage.ts` 由 26 降到 22。
- **验证命令**：`tsc -b` 无输出；`_checks-core` 全绿；`import-guard` 通过；`skill-packages` 仅剩并行作者的
  `brawl43-skills` 未登记；`check:selfplay:fast` `failures=0` `rejected=0`；`check:regression` 六场景 0。
- **编号避让**：本批复核台账时发现并行作者已用掉 F-213 / F-214 / F-215 / F-216 / F-217 / F-218 / F-219 / F-220，
  与本侧此前六条（原 F-210 P2、F-210 收尾、F-211~F-214）撞车。按既有处置（§6.22 记过同样一次），
  把这六条改记为 F-221~F-226（P2 主体 221 / P2 收尾 222 / 第十八段 223 / 第十九段 224 /
  第二十段 225 / 第二十一段 226），本批用 F-227。文档 §6.26–§6.31 只引用 § 编号，不受影响。

### 2026-12-08 F-217 自对弈卡死：相赴 / 灼然的 AI 选目标与选项又按 playerId 找「自己」（P1，已实现）

- **依据**：`npm run selfplay:bug` 的卡死签名 `stuck phase=playing turn=discard pending=none` 与
  `timeout >30s`；`--trace-all` 落盘的每条决策显示同一局面里 `skill:liulanzhi_xiangfu` / `skill:xuncan_zhuoran`
  被反复选择，步数刷到上限。
- **修复前现象**：
  - seed 6013：`【SP司马懿】【相赴】手牌差由1变为-1，对应【闪】本轮已发动过` / `【徐盛】将♦5【贯石斧】交给【SP司马懿】`
    两句在日志里无限交替——两名「相赴」持有者把同一张牌来回换。
  - seed 6180：`skill:xuncan_zhuoran_use` 的选项是 `decline`，但同一手牌在下一轮又报 `skill:xuncan_zhuoran`，
    出牌阶段不结束。
- **根因（一个根因，两处表现）**：这三名武将（刘兰芝 / 徐盛 / 荀粲）同属一个玩家，`general.playerId` 相同。
  `ai-respond-targets.ts` 的相赴选目标、`ai-skill-option.ts` 的灼然 / 暮锐 / 神君 / 奇袭复原 / 普济分支都用
  `state.generals.find(g => g.playerId === playerId)` 取「自己」，拿到的是同队**第一名**武将的体力与手牌数；
  报价（`local-ai-play.ts` 用真正的 `active`）与选目标/选项（用错人）口径不一致：
  报价说「这次能换到【酒】」，选目标却挑到只能换到已用过的【闪】的目标；报价说有收益，面板按别人的体力放弃。
  每一步都被引擎当成一次成功动作，局面不变，AI 继续报同一技能 → 无限循环。
- **改动位置**：
  - `client/src/engine/ai-respond-targets.ts`：相赴选目标改用响应者本人 `state.generals[targetIndex]`。
  - `client/src/engine/ai-skill-option.ts`：`xuncan_zhuoran_use`（`zrSelf`）、`zhangyi_murui`（`mrSelf`）、
    `xunshu_zu_shenjun_use`（`sjSelf`）、`ganning_jie_qixi_recover`（`gqSelf`）、
    `huatuo_jie_puji_recast` / `_show`（`pjSelf` / `pjSelf2`）一律改用入参 `self`（就是响应者本人，类型即 `GameInstance`）。
- **断言**：`checks/engine/_checks-brawl33.ts` 新增两节——「相赴选目标按响应者自己的手牌数算」与
  「灼然面板按响应者自己的体力算」，两条都先把三名武将的 `playerId` 设成同一个值，
  修复前分别会挑到下标 0、返回 `decline`。
- **验证命令**：`npx tsc -b --force` 通过；`_checks-brawl33` / `_checks-brawl44` / `_checks-brawl38` / `_checks-brawl43` / `_checks-core` 全绿；
  seed 6013 复现由 30s 超时变为 round 5 正常结束，seed 6180 由 30s 超时变为 round 16 正常结束。
- **未做**：`ai-respond-targets.ts` 里其余同类 `find(g => g.playerId === playerId)`（狭策、备战、某些选项分支）
  仍按同队第一名武将取值，本轮只改了被实测卡死/拒绝命中的技能，余下待逐条核对。

### 2026-12-08 F-218 自对弈两处拒绝动作：定叛上限、无前下的八卦阵（P2，已实现）

- **依据**：200 局批次里的拒绝样本
  `use_skill：本回合还没有使用过牌，【定叛】可用次数为 0`（seed 6165）与
  `respond：【无前】：防具牌失效，无法使用八卦阵`（seed 6038 / 6152）。
- **修复前现象**：AI 报价与引擎判据不一致——定叛的上限在引擎里是「本回合使用过的类别数」，
  AI 仍按「敌对存活人数」报价；八卦阵候选只看青釭剑与陷阵，没看 `damage-hooks` 里登记的无前等防具失效。
- **改动位置**：
  - `client/src/engine/local-ai-play.ts`：定叛报价门槛改为 `(active.usedCardCategories ?? []).length`，
    与 `brawl15-skills.ts` 的 `runDingpan` 同一口径（上限为 0 不报价）。
  - `client/src/engine/ai-respond-branches.ts`：`armorIgnored` 追加 `armorIgnoredByHook(state, target)`，
    与 `dodge-response.ts` 判定所用的 `armorDisabledByWuqian` 同源。
- **验证命令**：`npx tsc -b --force` 通过；随后 200 局 `selfplay:bug` 批次拒绝 0 次。

### 2026-12-08 F-216 乱斗池第十五批 C-4：界甘宁【奋威】改为限定技 + 其余目标额外结算（P3，已实现）

- **依据**：作者文本「奋威：限定技，当一张锦囊牌指定多个目标后，你可以令此牌对其中任意个目标无效，此牌结算后，再对其余目标额外结算一次。」
  旧实现是「每轮限一次」的被动询问，且只做到「令目标无效」，没有第二段结算。
- **修复前现象**：`generals.ts` 文本为「每轮限一次……令此牌对其中任意个目标无效」；`card-play-tricks.ts` 的触发门槛是
  `g.fenweiRound !== currentRound(state)`（每轮一次），询问结束后没有任何「其余目标再结算」的动作。
- **改动位置**：
  - `client/src/engine/generals.ts`（界甘宁）：文本换成作者版，`SkillType.PASSIVE` → `SkillType.LIMITED`。
  - `shared/src/types/general.ts`：`fenweiRound?: number` 换成 `fenweiUsed?: boolean`（限定技整局一次）。
  - `client/src/engine/pending-context.ts`：新增 `fenweiAll` / `fenweiNegated` / `fenweiSourceIndex` 三个上下文字段——
    多步选择里要知道「本条锦囊的全部目标」「已判无效的目标」「锦囊的使用者」。
  - `client/src/engine/game-actions/card-play-tricks.ts`：触发门槛改 `!g.fenweiUsed`，询问上下文带上 `fenweiAll` / `fenweiNegated: []` / `fenweiSourceIndex`。
  - `client/src/engine/game-actions/respond-confirm-cases.ts`：把补算逻辑抽成 `finishFenweiExtraSettle`，
    按 `fenweiAll` 去掉已判无效的目标，逐个 `push` 通用的 `extra_target_use` 自动执行事件（与巧说 / 陷阵同一通道，
    因为是 `push` 到队尾，天然排在所有目标响应之后 = 「此牌结算后再结算」）。
  - `client/src/engine/game-actions/respond-skill-activate.ts`：多步选择里的「结束」（`decline`）不能走通用的
    `handleConfirmDecline`（那儿只记「放弃发动」），改为先 shift 再调 `finishFenweiExtraSettle`；第一次询问就放弃仍算不发动。
- **口径差异**：`allFriendly` 一次豁免全部己方目标后，剩余（敌方）目标各自补一次结算；「其余目标」含桃园结义 / 五谷丰登里的自己。
- **断言**：`checks/engine/_checks-core.ts` 的奋威两节改成新口径——`fenweiUsed === true`、「其余目标入队 `extra_target_use`（`extraTargetIndex` 命中未被判无效的目标）」、
  「限定技整局只询问一次」「下一轮不再恢复」；`_checks-core` 全绿。
- **验证命令**：`npx tsc -b --force` 通过；`_checks-core` / `_checks-brawl44` / `_variant-check` / `_skill-id-check` / `_checks-skill-text` 全通过。
- **未做**：`generals-tags.xlsx` 补行（5 名新将 + 界华佗 / 谋马超 / 界甘宁 / 界周瑜文本变更）与 `tags:gen`。

### 2026-12-08 F-215 乱斗池第十五批 C-3：界甘宁【奇袭】改版（P3，已实现）

- **依据**：作者文本「奇袭：出牌阶段限一次，你可以弃置一名角色区域内的一张牌，然后你可以弃置一张黑色牌并复原此技能。」
  原实现是基础甘宁的「一张黑色牌当【过河拆桥】使用」，两者机制不同。
- **实现**：
  - `client/src/engine/game-actions/brawl46-skills.ts`（新建）：`registerSkillHandler('ganning_jie_qixi')` 校验出牌阶段 / 本阶段是否已发动 / 目标区域内是否有牌，
    记 `ganningJieQixiPhase` 后直接复用引擎的拆牌通道（`TRICK_TARGET_CARD_PICK` + `trickType: 'dismantle'`），因此手牌 / 装备 / 判定区都能拆，且由发动者挑**区域**。
  - 「然后可以弃一张黑色牌复原」以同一队列的后续 `SKILL_ACTIVATE_CONFIRM`（`ganning_jie_qixi_recover`）承载，确认后走 `ganning_jie_qixi_pick` 选一张黑色手牌弃掉并清空阶段标记，可再次发动。
  - `generals.ts` 把界甘宁的 `ganning_qixi` 换成 `ganning_jie_qixi`（基础甘宁不动），并按「同名但机制不同」登记进 `SEPARATE_BASE_SKILL_IDS`。
  - `shared/src/types/general.ts` 新增 `ganningJieQixiPhase`；`local-ai.ts` 加 `ganning_jie_qixi: 14`；`ai-skill-option.ts` 给 `ganning_jie_qixi_recover` 写分支（有黑色手牌且手里不止一张才弃牌复原）。
  - 检查：`_checks-brawl44.ts` 扩到 34 条（新增奇袭 12 条：登记、拆除基础转化奇袭、拆牌通道、后续复原询问、同阶段拒绝二次发动、目标失去牌、弃黑牌复原、标记清空、复原后可再发动）。
- **口径差异**：拆牌沿用过河拆桥的「选区域、由引擎在该区域内代选牌」，不逐张点选；复原只认黑色**手牌**。
- **踩坑**：`skillBaseId('ganning_jie_qixi')` 会把 `_jie_` 归一成 `ganning_qixi`，`skill-use.ts` 里既有的 `case 'ganning_qixi'` 会先接走并报「请选择1张黑色牌」——必须登记 `SEPARATE_BASE_SKILL_IDS` 才能走自己的注册表 handler。
- **验证命令**：`npx tsc -b --force` 通过；`_checks-brawl44` / `_variant-check` / `_skill-id-check` / `_checks-skill-text` / `_checks-brawl38` / `_checks-brawl43` 全通过。
- **未做**：`generals-tags.xlsx` 补行（5 名新将 + 界华佗/谋马超/界甘宁文本变更）与 `tags:gen`。（奋威改版已由 F-216 补上）


### 2026-12-08 F-213 乱斗池第十五批 C-1：界周瑜【英姿】改口径（P3，已实现）

- **依据**：作者改版文本「英姿：锁定技，摸牌阶段你多摸一张牌；弃牌阶段，你改为调整手牌至三张。」
  （旧口径是「手牌上限等于体力上限」）。同一条技能被界孙策的魂姿作为衍生技复用，文本一并改。
- **修复前现象**：`getHandLimit` 里 `zhouyu_jie_yingzi` 走 `general.maxHp` 分支，界周瑜 1 血时上限只有 1、
  2 血时只有 2，与作者新口径（固定三张）不符。
- **改动位置**：`client/src/engine/game-state.ts` 的 `getHandLimit` —— 把 `zhouyu_jie_yingzi` 从
  「上限=体力上限」的合并分支拆出来，单独 `limit = 3`；`client/src/engine/generals.ts` 两处
  （界周瑜本体 + 界孙策 `grantedSkills`）的 `description` 同步为新文本。
- **断言**：`client/checks/engine/_checks-brawl44.ts`（新建，8 条，登记进 `checks-manifest.json`）：
  2 血上限=3、手牌 2 张时上限仍=3、1 血上限=3、`hasYingziSkill` 命中界周瑜、其他武将不受影响、
  张飞等同池武将仍按体力计上限、反间文本含「至少两张」、界周瑜仍是 3 血吴男。
- **顺带确认**：【反间】实现（`card-play-tail.ts` 的 `runFanJianSkill` + `respond.ts` 的
  `SKILL_FANJIAN_CHOICE`）本来就按「同花色不足两张只能失去体力」判定，与新文本一致，未改实现。
- **验证命令**：`npx tsc -b --force` 通过；`node scripts/run-engine-checks.mjs checks/engine/_checks-brawl44.ts`
  8 条全通过；`_checks-brawl38` / `_checks-brawl43` / `_variant-check` 均通过；
  `_variant-text-data.ts` 由 `_variant-text-gen.ts` 重生成（差异 70 条不变）。
- **未做**：界甘宁【奇袭】改版（限一次 + 弃黑牌复原）、【奋威】追加「其余目标额外结算一次」尚未开始（谋马超【铁骑】、界华佗【普济】已由 F-214 补上）。


### 2026-12-08 F-214 乱斗池第十五批 C-2：界华佗【普济】+ 谋马超【铁骑】改版（P3，已实现）

- **依据**：作者给的两条改版文本，逐字写入 `generals.ts`：
  - 普济：「当你对一名角色使用【桃】后，你令目标角色选择是否重铸一张黑色牌，然后其可以展示所有手牌，若均为红色，你摸一张牌。」
  - 铁骑：「当你使用【杀】指定一名角色为目标后，你可以令此【杀】不可响应并令该角色非锁定技于本回合内失效，然后你与其同时展示一张手牌，若你与其展示牌的颜色均为：红，你摸两张牌；黑，你获得其一张牌。」
- **实现**：
  - `client/src/engine/game-actions/brawl45-skills.ts`（新建）承载普济：`maybeHuatuoJiePuji(state, healer, healed)` 由 `respond-confirm.ts` 的 `action === 'peach'` 与 `action === 'jijiu'` 两个救活分支调用（只对**其他**角色用桃时触发）。三段询问全部复用通用响应类型：`huatuo_jie_puji_recast`（是否重铸）→ `huatuo_jie_puji_pick`（SKILL_PICK_CARD，候选限定黑色手牌，弃一张摸一张）→ `huatuo_jie_puji_show`（是否展示，全红则普济主人摸一张）。依赖 `initBrawl45Skills({ askPickCard, drawForGeneral })` 由 `skill-packages.ts` 注入，`game-actions/index.ts` 侧效应 import。
  - 铁骑在原 `confirmCaseMachaoMouTieqi`（`respond-confirm-cases.ts`）里把「谋弈」换成判色：`startTieqiReveal` 先请马超选一张手牌展示（`machao_mou_tieqi_self`），再请目标展示（`machao_mou_tieqi_opp`），双红由马超摸两张，双黑以 `mode: 'give'` 请目标交一张给马超（`machao_mou_tieqi_gain`）。“不可响应 + 非锁定技失效”沿用原逻辑（`yijueNoSkillTurn` + 摘除 DODGE 询问）。
  - `shared/src/types/general.ts` 新增 `tieqiVictimIndex` / `tieqiSelfCardId` / `tieqiFoeCardId` 三个标记位。
  - AI：`local-ai.ts` 的 `SKILL_SCORE` 加 `huatuo_jie_puji: 10`；`ai-skill-option.ts` 给 `huatuo_jie_puji_recast` / `huatuo_jie_puji_show` 各写一个 case（有黑色牌就重铸、全红才展示，否则按通用语义兜底）。
  - 检查：`_checks-brawl44.ts` 扩到 21 条（英姿 6 + 反间文本 1 + 普济 8 + 铁骑 7）；`_variant-check.ts` 把 `huatuo_jie_puji` 登记进 `VARIANT_ONLY_SKILL_IDS`（基武将华佗无同名技能）。
- **口径差异（写进文件头/日志）**：
  - 普济的「重铸」按「弃一张 + 摸一张」落地，与引擎其它重铸同口径；「展示所有手牌」只做合法性判定与日志，不把目标手牌逐张公开给界面（引擎没有该通道）。
  - 铁骑的「同时展示」在引擎里是先后两次选牌（马超先、目标后），只在结果判色上等价；「你获得其一张牌」由**目标**选择交哪张（`mode: 'give'` 的既有语义），与「由马超挑」有小偏差。
  - 铁骑原来的「谋弈」入口（`machao_mou_tieqi_mouyi` 的 skill option 与 AI 分支）保留未删，已不再被调用。
- **踩坑**：合成技能 id 不得自造后缀——`machao_mou_tieqi_foe` 被 `_skill-id-check` 拒绝，改用已登记的 `opp`；变体技能要在 `VARIANT_ONLY_SKILL_IDS` 里写**带 _jie 的完整 id**，写基 id 会被「每条都指向真实技能」断言打回。
- **验证命令**：`npx tsc -b --force` 通过；`_checks-brawl44.ts` 22 条全通过；`_checks-brawl38` / `_checks-brawl43` / `_variant-check` / `_skill-id-check` / `_checks-skill-text` 均通过。
- **未做**：界甘宁【奇袭】改版、【奋威】「其余目标额外结算一次」；`generals-tags.xlsx` 补行（本批 5 名新将 + 界华佗/谋马超文本变更）与 `tags:gen`。


### 2026-12-07 F-222 P2 收尾：收敛后的十五个文件冻结包依赖 + 核心 `hasSkill` 计数棘轮（守卫，已落地）

- **依据**：F-221 把 601 行包导入收敛成 loader 之后，留下的两个「可以慢慢长回去」的口子。
- **改动**（`client/checks/engine/_import-guard-check.ts`）：
  - 新增 `PACK_VALUE_IMPORT_ALLOWED`：冻结十五个收敛文件「还剩几条 value 依赖」的存量
    （`respond-confirm-cases` 39、`card-play` 21、`card-play-tail` 18、`card-play-tricks` 17、
    `skill-core` 8、`respond` / `respond-tail` 6、`respond-target-pick` / `respond-skill-activate` 5、
    `skill-resolve` 2、`skill-use` 1、其余 0），新增即红，减少就给「请调低基线」的提示。
  - 新增 `HAS_SKILL_BASELINE`：`damage.ts` 39 处、`dying.ts` 1 处、`legal-actions.ts` 4 处，
    核心结算的「如果某武将有某技能」单点判定只许减少。这条在本次 P1c 第十八段之前是 43 处，会红。
- **踩坑**：`respond-confirm-cases.ts` 的 value 依赖里有一条是 `wenqin-kuangao`（不是 `-skills` 结尾），
  守卫按 `-skills$|-kuangao$` 判，按「`-skills`」数会少 1 条。

### 2026-12-07 F-226 P1c 第二十一段：最前段的刚直 / 异合 / 进谏（第三种形状：可能中断、可能改值）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §3 第一处结构债余项。这三块不是纯防止、
  也不是纯追加，而是「可能弹出询问中断结算、也可能就地改伤害值」的第三种形状。
- **修复前现象**：刚直（审配，视为失去体力）在 `dealDamage` 最前面、**在 `staticDone` 之前**；
  异合（SP荀彧，+1 或双方摸两张）在 `staticDone` 之后；进谏（骆统，±1 并留反向修正）在后面且要
  `resumeOpts()` 恢复结算。三者都直接 `hasSkill` 判武将。
- **改动**：
  - 新建 `damage-pre-hooks.ts`：`registerDamagePreHook(stage, order, fn)` + `runDamagePreHooks(stage, ctx)`，
    ctx 的 `amount` 是**可变盒子**（`{ value }`），钩子改值后调用方读回；返回 `true` = 本次伤害到此结束。
    与 `damage-prevent-hooks.ts` 的分工写在两个文件头部：一个管「防止 / 改判」，一个管「最前段的换算与中断」。
  - `shenpei-skills.ts` 登记 `convert`（刚直）、`xunyu-sp-skills.ts` 登记 `yihe`（异合）、
    新建 `luotong-skills.ts` 登记 `jinjian`（进谏）。
  - `damage.ts`：把 `staticDone` 与 `resumeOpts` 的定义提到「刚直」之前（`preAdjustAmount` 位置不变），
    新增 `preCtx()` 构造器；三段内联换成三次钩子调用。
- **等价性说明**：进谏的两个分支仍按「来源侧先、受方侧后」执行；受方分支的 `amount > 1` 判据用的是
  来源侧可能已减过的值（`amount.value`），与原实现里 `amount` 被重新赋值后的行为一致。
- **回归断言**（`_checks-core.ts` 新增 4 条）：刚直视为失去体力且护甲不抵扣；异合关系不同 +1；
  异合关系相同双方各摸两张且伤害不变；进谏造成伤害时询问、伤害尚未入账。
- **验证命令**：`tsc -b` 无输出；`_checks-core` 全绿；`import-guard`（`hasSkill` 棘轮 26、核心零包直连）通过；
  `check:selfplay:fast` `failures=0` `rejected=0` `maxSteps=534`；`check:regression` 六场景 `mistakes` 全 0。

### 2026-12-07 F-225 P1c 第二十段：天香 / 别君② / 帷幕②（伤害防止三连）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §3 第一处结构债余项；这三块在 `damage.ts`
  里紧挨着（弘仪 → 天香 → 别君 → 帷幕 → 护甲抵扣），都是「防止本次伤害并 push 询问」。
- **修复前现象**：天香（小乔 / 界小乔，界版可弃装备区的♥牌）、别君②（李婉，翻面防止）、
  帷幕②（界贾诩，自己回合内防止并摸伤害值两倍）三段内联，各自带 `skipXxx` 与 `resumeOpts`。
- **改动**：
  - `damage-prevent-hooks.ts` 扩三个 stage：`tianxiang` / `biejun` / `weimu`。
  - 新建 `xiaoqiao-skills.ts`：天香（`isHongyanHeart` 决定「♠也算♥」，界版把装备区也纳入候选）；
  - `brawl10-skills.ts` 追加别君②（该包本来就有别君①与响应结算，成对放在一起）；
  - `jiaxu-skills.ts` 追加帷幕②（该包本来就有完杀的濒死解析器）。
  - `damage.ts` 三段删除，原位置三行钩子；`hasSkill` 从 35 处降到 31 处，`damage.ts` 1599 行。
- **踩坑**：普通小乔的【红颜】同样把♠当♥，所以「手里没有♥牌」的负例必须用♣；
  别君的「本回合已防过」判据是 `biejunPreventTurn === state.turnSerial`，夹具里两边都 `undefined` 时会
  误判为「已防过」，必须先给 `turnSerial`；帷幕的摸牌依赖牌堆，`build()` 不给牌堆时摸 0 张但伤害照样防止。
- **回归断言**（`_checks-core.ts` 新增 5 条）：天香有♥询问且伤害未入账；♣不算♥（普通小乔）；
  别君②询问；帷幕②自己回合防止并摸 2 张；非自己回合不防止。
- **验证命令**：`tsc -b` 无输出；`_checks-core` 全绿；`import-guard`（`hasSkill` 棘轮 31）通过；
  `check:selfplay:fast` `failures=0` `rejected=0`；`check:regression` 六场景 `mistakes` 全 0。

### 2026-12-07 F-224 P1c 第十九段：伤害值修正（链祸 / 骄恣 / 畜鸣）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §3 第一处结构债余项；这批是「不结束结算、只把
  `amount` 加一」的一类，与第十八段的「防止 / 整段换成失去体力」共用同一段位置但语义相反。
- **修复前现象**：三块连续内联在 `damage.ts` 的「怀橘之后、防具修正之前」：链祸（受方 +1）、骄恣（来源 +1 / 受方 +1）、
  畜鸣（来源与受方各 +1 或记账）。它们共用 `staticDone` 的三把钥匙（`lianhuo` / `jiaozi_atk` / `jiaozi_def` / `chuming`），
  顺序一改就会重复叠加。
- **改动**：
  - 新建 `damage-modify-hooks.ts`：`registerDamageModifyHook(stage, order, fn)` + `runDamageModifyHooks(stage, base, amount)`
    **返回修正后的伤害值**；钩子读当前 `ctx.amount`、返回自己的增量（可为 0 / +1 / +2），核心一行 `amount = run…` 落地。
  - 新建 `cenhun-skills.ts`（链祸，order 10）、`quyi-skills.ts`（骄恣来源 20 / 受方 30）、`chengji-skills.ts`（畜鸣 40）；
    `staticDone` 与日志文案逐字搬走，畜鸣「来源与受方各加 1」用累加增量表达。
  - `damage.ts` 三段删除，原位一次 `runDamageModifyHooks`；`hasSkill` 从 39 处降到 35 处，三个技能 id 离开核心。
- **回归断言**（`_checks-core.ts` 新增 4 条）：链祸连环角色吃火焰伤害 −2 体力；骄恣手牌唯一最多时 −2；
  畜鸣非实体牌 +1 且不记账；畜鸣实体牌不 +1、在受方记下 1 条欠债。
- **验证命令**：`tsc -b` 无输出；`_checks-core` 全绿；`import-guard`（`hasSkill` 棘轮 35）与 `skill-packages` 通过；
  `check:selfplay:fast` `failures=0` `rejected=0` `maxSteps=379`；`check:regression` 六场景 `mistakes` 全 0。

### 2026-12-07 F-223 P1c 第十八段：结算前段的四个防止 / 改判块（绝情 / 利熏 / 制蛮 / 倾袭曹休）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §3 第一处结构债余项；这批是 `dealDamage`
  主流程里「单点判定 + 整段 return」的一类，与前面「受伤后」的批次不同，位置夹在通用逻辑之间。
- **修复前现象**：四处内联都住在 `damage.ts` 的伤害结算前段，且各自卡在两段通用逻辑之间——
  绝情在「武烈移标记」之后、「阴锋」之前；利熏在「阴锋」之后、「制蛮」之前；制蛮在「利熏」之后、
  「倾袭」之前；倾袭（曹休）在「制蛮」之后、「怀橘」之前。位置一动就是另一套结算顺序。
- **改动**：
  - 新建 `damage-prevent-hooks.ts`：**按结算位置开 stage** 的钩子表
    （`jueqing` / `lixun` / `zhiman` / `qingxi`），`registerDamagePreventHook(stage, order, fn)` +
    `runDamagePreventHooks(stage, ctx) → boolean`，钩子返回 `true` 表示「这次的伤害已经处理完」，
    与原来的 `return` 等价；ctx 带 `amount / damageCardId / nature / opts / staticDone`、
    `resume(extra)`（中断恢复用的 opts）、`loseHp`（绝情要用）。
  - 新建 `zhangchunhua-skills.ts`（界张春华·绝情）、`lisu-skills.ts`（李肃·利熏①）、
    `masu-skills.ts`（界马谡·制蛮），`caoxiu-skills.ts` 追加曹休基础版倾袭（与原界版同包）。
  - `damage.ts`：四处整段删除，原位置各留一行 `if (runDamagePreventHooks('xxx', preventCtx())) return`；
    新增 `preventCtx()` 构造器（挂在 `resumeOpts` 之后，每次调用现取当时已叠完的 `amount`）。
  - `skill-packages.ts` / `index.ts`：登记并侧载三个新包。
- **等价性说明**：四个钩子逐字搬走原条件（含 `skipZhiman` / `skipQingxi` / `fromSlash` / 武器与手牌数前置），
  `staticDone.add('lixun')` 的「每次结算只发动一次」也原样保留；核心只保留「在哪个位置跑哪一组钩子」。
- **回归断言**（`_checks-core.ts` 新增 7 条）：绝情造成伤害改为失去体力（护甲不抵扣、体力 −2）；
  利熏防止伤害并得 2 个「珠」；制蛮询问时伤害尚未入账；倾袭（曹休）用 `tempSkills` 挂上后询问且弃牌数=攻击范围（2）；
  没有武器时不询问。另在 `_import-guard-check` 加 `hasSkill` 计数棘轮（修复前 43 处会红，现 39 处）。
- **验证命令**：`tsc -b` 无输出；`_checks-core` 全绿；`import-guard` / `skill-packages` 通过；
  `check:selfplay:fast` `failures=0` `rejected=0` `maxSteps=379`；`check:regression` 六场景 `mistakes` 全 0。
- **并行红项（非本批）**：复跑全量时 `_checks-core` 被并行作者当轮在 09:29 改的奋威弄红
  （`ganning_jie_fenwei` 不再写 `fenweiRound`，三条「记录本轮 / 下一轮重新可用」断言 fail），
  本批改动不涉及奋威路径；`_skill-packages-check` 仍挂着未登记的 `brawl43-skills`。

### 2026-12-07 F-221 P2：十五个文件的技能包副作用导入收敛到一个 loader（引擎结构债，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §3 第二处结构债、§4 的 P2。
- **修复前现象**：P1c 把武将逻辑都搬进了各自的包，但「谁来 import 一次这些包」散在十五个文件里：
  `skill-asks.ts` / `skill-asks-b.ts` / `skill-hooks.ts` / `skill-response.ts` 各 48 行纯副作用导入，
  `skill-resolve.ts` / `skill-use.ts` 47 行，四个 `respond*.ts` 43 行，`skill-core.ts` 40 行，
  三个 `card-play*.ts` 31 行，`respond-confirm-cases.ts` 9 行，合计 **601 行**；
  另 `local-ai-play-candidates.ts` 1 行。加一个新包要在十几个文件里找插入位置，漏一处就是「技能永远不触发」。
- **改动**：
  - 新建 `game-actions/skill-packs-load.ts`：把这十五个文件的包并集（**43 个**）按字母序 import，文件头注明
    「这里列的顺序即求值顺序」，新包只往这里加。
  - 十五个文件各在原第一处包导入的位置换成一行 `import './skill-packs-load'`，其余包行整段删除（601 行 → 15 行）；
    `local-ai-play-candidates.ts` 那一条也改指 loader。
  - `_import-guard-check.ts`：`PACK_SIDE_IMPORT_ALLOWED` 清空（四项基线归零）、`PACK_LOADERS` 收成
    `index.ts` + `skill-packs-load.ts`；文件头注释与报错文案同步。
  - `_skill-packages-check.ts` 新增三条：技能包只允许 loader 与 `index.ts` 侧载（递归扫全 `src`）、
    loader 里列的包都有对应文件、每个包都能被 loader / index / `skill-packages` 三者之一加载到（防孤儿包）。
- **形态说明**：收敛后是**两层**——`skill-packs-load.ts` 管「核心文件共用的 43 个」，`index.ts` 仍直载其余
  七十余个（多带 `init*Skills`，由 `skill-packages.ts` 清单驱动）。与体检文档 §4「48 个包都在一处」有差距，
  但 loader 与「核心文件的真实依赖」对齐、`index.ts` 只服务启动初始化，比把全部包混在一处更可读。
- **踩坑**：守卫里比较的是「相对 `src` 的路径」，`allowedLoaders` 写成 `game-actions/index.ts` 会永不匹配，
  症状是检查把 `index.ts` 自己也判成违规；必须写 `engine/game-actions/index.ts`。
- **验证命令**：`tsc -b` 无输出；`_checks-core` 全绿（确认 loader 的求值顺序没破坏受伤 / 濒死 / 询问链）；
  `skill-packages` / `_import-guard-check` 通过；`check:selfplay:fast` 第一次 `failures=2`（同一批 1000–1019
  的种子重跑即 `failures=0` `rejected=0` `maxSteps=422`，失败来自并行作者正在改的包与机器负载，非本批）；
  `check:regression` 六场景 `mistakes` 全 0。
- **并行红项（非本批，未动）**：`_checks-ai-b.ts` 4 项——`feishi_zanhe / feishi_anzuo / xumu_xiaohuang /
  xumu_shegeng / tiaoxin / xumu_yanjiao` 未登记（6/774）、`feishi`+`xumu` 的定位表与布阵表缺口、以及
  「分敌：只从展示过的牌里挑【闪】」的 AI 侧断言（引擎侧的分敌断言在 `_checks-core` 全绿）。
  这些技能与断言都出自并行作者当轮新增的乱斗池批次。

### 2026-12-07 F-206 P1c 第十七段：清俭 / 倾袭归位，`drawForGeneral` 补「获得牌后」钩子（P1c，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §6.7 余下清单的最后两条。
- **修复前现象**：`triggerQingjian`（界夏侯惇·清俭）与 `maybeJieQingxiOnUse`（界曹休·倾袭）都定义在 `damage.ts` 并对外导出。
  清俭在 `drawForGeneral` 内部（`runDrawDoneHooks` 与本回合获得牌数累加之后）被调用，另有三个文件显式调用；
  倾袭虽然住在核心文件里，调用点其实全在 `card-play*.ts`（非核心）。
- **改动**：
  - `draw-event-hooks.ts`：新增「获得牌后」表 `registerDrawGainedHook` / `runDrawGainedHooks`，与 `runDrawDoneHooks` 分开，
    因为两者在 `drawForGeneral` 里被「本回合获得牌数累加」隔开。
  - `xiahoudun-skills.ts`：清俭原样搬入并导出，登记该钩子；`drawForGeneral` 里的调用行改为 `runDrawGainedHooks`（落点不变）。
  - 新包 `caoxiu-skills.ts`：倾袭原样搬入并导出；`card-play.ts` / `card-play-tricks.ts` / `card-play-tail.ts` 改为从本包 import。
  - `respond-confirm.ts` / `respond-confirm-cases.ts` / `skill-resolve.ts` 的清俭调用改为从 `xiahoudun-skills` import；
    `damage.ts` 删除两段定义与两个 re-export 名。
- **回归断言**（`_checks-core.ts` 新增 6 条）：清俭在出牌阶段获得牌后询问交牌（`qingjianTargetIndex` 有值）、摸牌阶段内不问；
  倾袭使用【杀】时询问（`qingxiJieAttackerIndex` / `qingxiTargetIndices` 正确）、目标全部阵亡时不问。
- **验证命令**：`tsc -b` 无输出；`_checks-core` 全绿；`skill-packages` / `_import-guard-check` / `_skill-id-check` /
  `_context-keys-check` 通过；`check:selfplay:fast` `failures=0` `rejected=0` `maxSteps=509`；
  `check:regression` 六场景 `mistakes` 全 0。
- **并行红项（非本批）**：`doc-links` 报 `docs/log/2026-12-07-tower-defense-p6-calibration.md` 里一条绝对路径链接；
  `_variant-check` 报 `zhouyu_jie_fanjian` 文本快照漂移。两者都在并行作者的范围内，未动。
- **编号避让**：F-203 被「乱斗池第十四批第一组」与「AI 报价→面板放弃卡死」同时占用、F-204 被「SP钟繇」占用，
  故上一批（第十六段）改记 F-205，本批用 F-206。

### 2026-12-07 F-205 P1c 第十六段：擅专 / 分敌归位（含擅专的响应处理器），存活段新增中间锚点（P1c，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §6.7 余下清单；擅专是「helper + 响应处理器」成对搬的一类。
- **修复前现象**：`maybeCaoshuangShanzhuan` 与它的 `confirmCaoshuangShanzhuan`（`registerSkillResponse`）都住在 `damage.ts`；
  `settleShanzhujunFendi` 同段内联。位置在存活段的「矜谨·来源侧」之后、`afterDamageAliveCard` 之前。
- **改动**：
  - `caoshuang-skills.ts`：追加 `maybeCaoshuangShanzhuan` + `confirmCaoshuangShanzhuan` + `registerSkillResponse`，
    挂新锚点 `afterDamageAliveShanzhuan` order 10。
  - 新包 `shanzhujun-skills.ts`：分敌原样搬入，挂同一锚点 order 20。
  - `damage-aftershock.ts`：新增 `afterDamageAliveShanzhuan` stage。
  - `damage.ts`：两段定义与响应处理器删除，原位改为一次锚点调用（放在原 `if (attacker && attacker !== target && attacker.alive)`
    **之外**：擅专钩子自带同样的判定，分敌原本就在 if 外）；矜谨·来源侧仍在 if 内。
- **等价性说明**：擅专的 `attacker && attacker !== target && attacker.alive` 三个条件与包内钩子的
  `!attacker || attacker === target || !attacker.alive → return` 一一对应；其余判定（目标判定区、牌池、队列去重）逐字未改。
- **回归断言**（`_checks-core.ts` 新增 6 条）：擅专造成伤害后询问且 `shanzhuanTargetIndex`=目标座位、
  目标判定区已有牌时不问；分敌收回手牌与弃牌堆两处的展示牌并清空记录、伤害牌 id 不匹配时不结算。
- **验证命令**：`tsc -b` 无输出；`_checks-core` 全绿；`skill-packages` / `doc-links` /
  `_import-guard-check` / `_skill-id-check` / `_context-keys-check` / `_variant-check` 全部通过；
  `check:selfplay:fast` 重跑两次：第一次 `failures=1`（seed=1004 stuck，日志尾部是族王沈【岸然】无限重复
  「可发动【岸然】（第4次）」，该局阵容无曹爽 / 朱儁，且同批 `brawl35-skills.ts` 在 22:30 被并行改写），
  重跑 `failures=0` `rejected=0`；`check:regression` 六场景 `mistakes` 全 0。
- **并行失败的归属**：岸然循环与本批三个函数无调用关系（钩子只按 `caoshuang_shanzhuan` / `shanzhujun_fendi`
  技能 id 命中），未在本批范围内修；按纪律记录现象与复现（`repro --seed=1004 --pool=brawl --fast`）留给该技能作者。

### 2026-12-07 F-201 P1c 第十五段：矢北 / 诈降归位，`loseHp` 与濒死去重改走钩子（P1c，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §6.7 余下清单；这两条是「核心原语里的武将逻辑」，
  与 §6.22 的纯询问 helper 不同，必须先给核心补钩子。
- **修复前现象**：`damage.ts` 里 `triggerShibei`（沮授·矢北）内联在 `dealDamage` 的
  「damageTakenThisTurn 累加之前」位置，并带一个 `dyingHandledByShibei` 局部标记防止末尾重复入队濒死；
  `triggerZhaxiang`（界黄盖·诈降）则被核心原语 `loseHp` 直接调用。两个都是「武将住在原语里」。
- **改动**：
  - 新注册表 `hp-lost-hooks.ts`：`registerHpLostHook(order, fn)` + `runHpLostHooks(ctx)`；
    `loseHp` 在 `notifyHpChanged` 之后、濒死判定之前跑一次。
  - 新包 `huanggai-skills.ts`：诈降原样搬入，登记 `registerHpLostHook(10, ...)`。
  - 新包 `jushou-skills.ts`：矢北原样搬入（含 `recoverHp` / `loseHp` 与日志文案），登记新锚点
    `beforeDamageTakenAccrual` order 10；`amount > 0 && alive && hp > 0` 与技能 id 判定一并搬进包里。
  - `damage-aftershock.ts`：新增 `beforeDamageTakenAccrual` stage，并给 `DamageAftershockCtx` 加**出参**
    `dyingQueued?: boolean`——钩子若已自行入队濒死（矢北的「失去1点体力」触发了 `loseHp` 内入队）就置 true。
  - `damage.ts`：矢北块改成「构造 ctx → 跑锚点 → 读 `dyingQueued` 赋给 `dyingHandledByShibei`」，
    `loseHp` 里的 `triggerZhaxiang` 调用改成 `runHpLostHooks`；两段定义删除、re-export 表摘掉两个名字。
  - `skill-packages.ts` / `index.ts`：登记并副作用导入两个新包。
- **顺序保持**：矢北仍在「受伤后被动技能触发」之前、`damageTakenThisTurn` 累加之前；
  诈降仍在体力已扣 + 日志 + `notifyHpChanged` 之后、濒死判定之前。诈降在 `hp <= 0` 时仍是
  push `huanggai_zhaxiang_draw` 自动询问把摸牌排到濒死之后，逻辑未改。
- **回归断言**（`_checks-core.ts` 新增 7 条）：矢北首次受伤净不变、非首次净 -2、失血致命时
  `PEACH_SAVE_ASK` 只入队 1 条（去重仍生效）；诈降失去体力摸三张、濒死时走自动询问且当场不摸牌。
- **验证命令**：`tsc -b` 无输出；`_checks-core` 全绿；`skill-packages` / `doc-links` /
  `_import-guard-check` / `_skill-id-check` / `_context-keys-check` / `_variant-check` 全部通过；
  `check:selfplay:fast` `failures=0` `rejected=0`，`hashAgg=ec838c237737657d`（与本批前一次**完全相同**，
  该批无并行改动扰动，可视为本批行为不变的正面信号）；
  `check:regression` 六场景 `mistakes` 全 0。
- **编号避让**：本批写档时 F-198 已被并行作者「振翼取牌询问」占用、F-199 被「乱斗池第十三批」占用，
  故上一批（第十四段）由 F-198 改记 F-200，本批用 F-201。

### 2026-12-07 F-200 P1c 第十四段：最后三个纯询问 helper（慨公 / 解围 / 矜谨）归位，注入面缩到 4 项（P1c，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §6.7 余下清单；延续 §6.21 的「模块级 helper」分类。
- **修复前现象**：`damage.ts` 里还剩三个「只负责发询问」的模块级 helper——`triggerKaigong`（骥李典·慨公）、
  `queueCaorenMouJieweiPrompt`（谋曹仁·解围）、`maybeQinlangSpJinjin`（SP秦朗·矜谨）。
  概公还占着 `initDamageTriggers` 的一条注入，矜谨则在存活段里被调用两次（受伤者侧 + 来源侧）。
- **改动**：
  - `lidian-skills.ts`：追加并导出 `triggerKaigong`（补 `pendingCtx`、`addLog`、`GameState` 导入）。
  - `caoren-skills.ts`：注册 `afterDamageAliveAsk` order 50（刚烈 40 之后），内含解围询问与去重。
  - 新包 `qinlang-sp-skills.ts`：矜谨原样搬入，挂两个新锚点 `afterDamageAliveJinjin`（勤励之后、赏誉之前）
    与 `afterDamageAliveJinjinSource`（`afterDamageAlive` 之后、擅专之前），两者 order 均 10。
  - `damage-aftershock.ts`：新增上述两个 stage（含注释说明块位置）。
  - `damage.ts`：删掉三段定义与三处调用，改为两个锚点调用 + 解围注释；`triggerKaigong` 从 re-export 表摘除；
    `initDamageTriggers({...})` 参数 5 项缩到 4 项（只余 `askChooseTarget / askSkill / drawForGeneral / loseHp`）。
  - `damage-triggers.ts`：直接 import `triggerKaigong`，`DamageTriggersDeps` 去掉该键。
  - `skill-packages.ts` / `index.ts`：登记并副作用导入 `qinlang-sp-skills`。
- **回归断言**（`_checks-core.ts` 新增 9 条）：慨公造成伤害后询问且 `kaigongOtherIndex`=对面座位、两项选项、
  同一次伤害只入队一次；解围背面朝上受伤后两项选项、正面朝上不问；矜谨受伤侧 `jinjinSourceIndex`=来源座位、
  `jinjinX`≥1，造成伤害侧来源座位=受伤者。
- **验证命令**：`tsc -b` 无输出；`_checks-core` 全绿；`_import-guard-check` / `skill-packages` /
  `_skill-id-check` / `_context-keys-check` / `_variant-check` 全部通过；`check:selfplay:fast`
  `failures=0` `rejected=0` `maxSteps=548`（`hashAgg=ec838c237737657d`，按 §6.21 结论不作为判等依据）；
  `check:regression` 六场景（3v3-warm / 3v3-cool / pair-warm / pair-cool / ddz-landlord / ddz-farmers）`mistakes` 全 0。
- **踩坑**：夹具把被测武将放在 `build()` 第二组时，`generals[3]` 仍是 `caocao`，8 条断言全红——第一组才落在
  `generals[3..5]`；慨公在双方手牌皆空时直接 return（原实现），夹具必须给手牌。

### 2026-12-07 F-197 P1c 第十三段：注入型 helper 第二名（潜龙 / 刚烈）归位，注入面缩两项（P1c，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §6.7 余下清单里的「另一类搬迁」。
- **修复前现象**：`damage.ts` 里有两个「只发询问」的模块级 helper——`queueQianlongPrompt`（曹髦·潜龙）
  与 `queueGangliePrompts`（夏侯惇四版·刚烈）。它们既在 `damage.ts` 的存活段被直接调用，
  又被当作依赖塞进 `initDamageTriggers({...})`，供 `damage-triggers.ts` 的受伤管线复用。
  结果核心结算里同时存在「曹操式的内联」和「注入式 helper」两种形态。
- **改动**：
  - 新包 `caomao-skills.ts`：导出 `queueQianlongPrompt`，并注册 `afterDamageAliveCard` order 40
    （同一次锚点调用内排在奸雄 30 之后，与原来「奸雄 → 潜龙」相邻一致）。
  - 新包 `xiahoudun-skills.ts`：导出 `queueGangliePrompts`，并注册 `afterDamageAliveAsk` order 40
    （排在流矢 30 之后、解围之前）。四版差异（谋 / 竞 / 基础）逐字保留。
  - `damage.ts`：删掉两段定义与两处调用、从文件尾 re-export 表里摘掉这两个名字、
    `initDamageTriggers({...})` 的参数从 7 项缩到 5 项。
  - `damage-triggers.ts`：改为从两个包直接 import，`DamageTriggersDeps` 去掉这两个键。
  - `respond-confirm-cases.ts` 里对这两个名字的未用导入一并摘除。
- **回归断言**（`_checks-core.ts` 新增 7 条）：潜龙受伤后询问且 `qianlongMax`=已损失体力值、未受伤不询问；
  刚烈基础版询问带来源座位、竞版无来源也能问。
- **验证命令**：`_checks-core` 全绿；`_import-guard-check`、`skill-packages` 通过；
  `check:selfplay:fast` `rejected=0`、`failures=0`（`maxSteps` 548）。
- **关于 `hashAgg`（今天已不可用作判等）**：本批两次相邻批量运行的 `hashAgg` 分别是 `9fabe7432d2cdfc3`
  与 `e41859de75ec1de0`，而两次之间我只改了一行注释——差异全部来自并行改动：
  `generals.ts` 把「第十三批 袁绍 / 公孙瓒 / 袁术」加进乱斗池（阵容重抽，20/20 局全变），
  随后 `card-use-intercept.ts`、`position-roles.ts`、`brawl34-skills.ts` 又被他人改写（1003、1008 两局再变）。
  所以本批不做 hash 判等，靠 7 条断言 + `check:regression` 把关。

### 2026-12-07 F-196 P1c 第十二段：`damage` 存活未濒死段的伤害牌询问（先著 / 利驭 / 奸雄）搬入技能包（P1c，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §6.7 余下清单。
- **修复前现象**：`damage.ts` 的「存活且未濒死」段里，`分敌` 之后连着三块内联：先著（闪张郃，按
  `xianzhuSlashId` / `xianzhuDiscardCardId` 标记入队“是否使用本次弃置的牌”）、利驭（界吕布，以【杀】
  造成伤害后询问获得目标一张牌）、奸雄（曹操 / 界曹操，获得造成伤害的牌，界曹操额外摸一张且每局限一次）。
- **改动**：
  - `damage-aftershock.ts` 增锚点 `afterDamageAliveCard`，调用点停在 `settleShanzhujunFendi` 之后。
  - 归位：先著 → `shanzhanghe-skills.ts`（新，order 10）、利驭 → `lvbu-jie-skills.ts`（新，order 20）、
    奸雄 → `brawl4-skills.ts`（order 30，与【凌人】授予的临时奸雄放在一起）；两个新包登记
    `skill-packages.ts` 与 `index.ts`。
- **回归断言**（`_checks-core.ts` 新增 10 条）：先著伤害牌匹配才询问且清标记 / 不匹配时保留标记、
  利驭只对【杀】伤害询问且落点正确、奸雄有牌时询问、界曹操无伤害牌仍询问。
- **验证命令**：`tsc -b` 干净；`_checks-core` 全绿；`_import-guard-check`、`skill-packages`、
  `doc-links` 通过；`check:selfplay:fast` 20 局 `rejected=0`、`hashAgg=9b74d72328d59832`；
  `check:regression` 六场景 mistakes 全 0。
- **判等（本批最重要的一条）**：`hashAgg` 相对上一批 `0f83854cb75a866b` 变了（seed=1013、1017 两局漂移），
  但**不是本批引入**。做法是把三段内联临时还原、三个钩子临时停用，用同一批次口径再跑一次：
  旧内联版同样得到 `hashAgg=9b74d72328d59832`，与新锚点版逐位相同 → 漂移来自并行改动
  （`brawl31-skills.ts` 的孟获落在 seed=1013 的阵容里；`local-ai-play.ts` / `pending-context.ts` /
  `ai-respond-targets.ts` 在 20:03–20:06 被他人改写），本批是纯搬家。对照代码已删净（无 `TEMP` 残留）。
- **踩坑**：单局 `repro`（`_batch-game.ts`）与批量 `check:selfplay:fast`（`_selfplay.ts`）入口不同，
  同一 seed 的 `hash` 不可互换比较；判等必须走同一入口。

### 2026-12-07 F-195 P1c 第十一段：`damage` 的 `afterDamageCard` 之后四块（抚蛮 / 御策 / 辟田 / 穿屋）搬入技能包（P1c，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §6.7 余下清单。
- **修复前现象**：`damage.ts` 在 `afterDamageCard`（只标记「此牌造成过伤害」）之后，依次内联着
  抚蛮（马忠补牌）、御策（满宠展示手牌二选一）、辟田（郑浑手牌上限 +1）、穿屋（张华失技能并摸牌），
  中间还隔着 评荐 / 死志 / 酒诗 三个仍在 `damage.ts` 的模块级 helper。
- **改动**：
  - `damage-aftershock.ts` 增三个锚点：`afterDamageCardPost`（抚蛮 10 → 御策 20）、
    `afterDamagePitian`（辟田 10）、`afterDamageChuanwu`（穿屋 10）。被 helper 隔开的三段各自独立成锚点，
    是为了不改顺序：挤进同一个锚点会把辟田、穿屋提到 helper 之前。
  - `damage.ts` 四处内联换成三次 `runDamageAftershocks` 调用，调用点停在原位置；顺手清掉因此不再使用的
    `cardKeepValue` / `getGeneralById` 导入（`cardCategoryLabel` 仍被文件尾 re-export 使用，保留）。
  - 归位：抚蛮 → `mazhong-skills.ts`、御策 → `manchong-skills.ts`、辟田 → `zhenghun-skills.ts`、
    穿屋 → `zhanghua-skills.ts`（四个新包）；登记 `skill-packages.ts` 与 `index.ts` 副作用导入。
- **回归断言**（`_checks-core.ts` 新增 8 条）：御策询问落点（询问对象是来源、`yuceOwnerIndex` 是持有者）、
  辟田累计 +1、穿屋失去 1 个技能并摸 1 张、抚蛮给标记持有者补 1 张且清空 `fumanDamageOwner`。
  四条“测试武将持有 X”写在前面——夹具方向错了会先在这里报错，而不是在后面报一个假失败。
- **验证命令**：`tsc -b` 干净；`_checks-core` 全绿；`_import-guard-check`、`skill-packages`、
  `doc-links` 通过；`check:selfplay:fast` 20 局 `rejected=0`、`hashAgg=0f83854cb75a866b`
  （与 F-194 后基线完全一致，佐证本批是纯搬家）；`check:regression` 六场景 mistakes 全 0。
- **踩坑**：`build(warm, cool, seed)` 的 warm 阵容落在 `generals[3..5]`、cool 落在 `generals[0..2]`，
  第一批断言把武将放反，四条“持有 X”全报 `caocao`。

### 2026-12-07 F-194 醉锋“选一张手牌”询问被吞：无效牌先出队 + AI 从错误的手牌池挑牌（P1，已修复）

- **现象**：`check:selfplay:fast` 长期表现为 `rejected=4`，全部落在 seed=1000。日志是
  「首个负载被拒绝，改发放弃」→「放弃也被拒绝…当前没有待响应的事件」。复现 dump 的拒绝理由：
  第一次 `respond: 请展示其一张手牌`，第二次 `respond: 当前没有待响应的事件`。
- **根因（两处同源，都属于“选牌询问的候选不在自己手里”）**：
  1. `brawl28-skills.ts` 的 `zhouyu_mou_zuifeng_pick` 处理器**先 `shift()` 再校验**：AI 交了无效牌后
     询问已被吞掉，第二次回应只能撞上「当前没有待响应的事件」。
  2. `ai-respond-targets.ts` 的通用选牌池是 `self.hand ∩ candidateCardIds`；而醉锋的候选是**目标**手牌，
     交集恒为空 → payload 里没有 `cardIds` → 必然第一次就被拒。
  两者叠加，每个醉锋询问都会稳定产生 2 次拒绝。
- **改动**：
  - 处理器改成**先校验再出队**：`if (!picked) return { error: '请展示其一张手牌' }` 之后才 `shift()`；
    目标已阵亡 / 手牌为空时仍按原逻辑直接出队（无需选牌）。
  - AI 增加 `zhouyu_mou_zuifeng_pick` 专属分支：从 `zuifengTargetIndex` 的**目标手牌**里挑，
    优先挑与 `zuifengSuit`（醉锋弃掉那张的花色）相同的牌——能稳定触发 1 点火焰伤害；没有同花色则随便挑一张。
- **回归断言**（`_checks-brawl28.ts` 新增 2 条）：
  - 「醉锋：无效牌返回错误但不吞掉询问」——校验前会失败（旧代码此处 `findPending` 为 undefined）；
  - 「醉锋：AI 从目标手牌里挑出合法牌」——旧代码 `payload.cardIds` 为空。
- **验证命令**：`_checks-brawl28`（含新断言）全绿；`tsc -b` 全仓干净；
  `check:selfplay:fast` 20 局 `rejected 4 → 0`，`hashAgg=0f83854cb75a866b`（seed=1000 的对局轨迹因此改变，
  属预期：以前是“跳过询问”，现在是正常展示并结算）；`check:regression` 六场景 mistakes 全 0。

### 2026-12-07 F-192 P1c 第十段：`dying` 最后三块（仁心 / 补益 / 弘仪）搬入技能包（P1c，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §6.7。
- **修复前现象**：`dying.ts` 里还剩三处武将判定：仁心（遍历所有存活角色、unshift 询问）、
  补益（同样遍历，但位置在 `maybeBaozu` 之后）、弘仪（在 `resolveYanghuiyuQuanfengDeath` 开头
  先失去自身技能并跑标记清理）。至此 `dying.ts` 的 `hasSkill` 只剩「获得阵亡者技能时排除已有技能」那一处通用判断。
- **改动**：
  - `dying-hooks.ts` 增 `dyingRescueAsk` / `dyingRescueAskTail`（其他角色的救援询问两段，保族夹在中间）
    与 `quanfengLoss`（劝封①结算前失去自身技能）。
  - `dying.ts`：仁心 → `runDyingRescueAskHooks`、补益 → `runDyingRescueAskTailHooks`、
    弘仪 → `runQuanfengLossHooks`；同时清掉随之失效的 `isSkillSuppressedByWansha` / `CardCategory` /
    `runLostSkillCleanups` 导入。
  - 归位：仁心 → `caochong-skills.ts`（追加）、补益 → `wuguotai-skills.ts`（新）、弘仪 → `yanghuiyu-skills.ts`（新）；
    两个新包登记 `skill-packages.ts` 与 `index.ts`。
  - 判据照抄：仁心要求非濒死者本人、有装备牌（装备区或手牌里的装备牌）、且未被完杀②压制；
    补益要求濒死者手牌非空、未被完杀②压制。
- **新断言**（`_checks-core.ts`「濒死入口锚点」段追加 1 条）：仁心在其他角色濒死时入队，
  `renxinTargetIndex` 指向濒死者。补益与弘仪此前已有断言（`_checks-skills-4` / `4b`）。
- **等价性对照**（本批专门做了一次）：把补益临时按原样内联回 `dying.ts`、屏蔽新锚点，跑
  `repro --seed=1017`（该局阵容里有界吴国太）得到 `hash=8c0734ac7cf26638`；还原后同一命令再跑，
  仍是 `8c0734ac7cf26638` → 补益搬迁行为等价（对照代码已删净，`TEMP-BISECT` 无残留）。
- **验证命令**：`_checks-core`（含新断言）、`_checks-skills-4` / `4b` / `1b`、`_checks-engine-rules`、
  `_import-guard-check`、`_skill-packages-check` 全绿；`tsc -b` 全仓干净（并行改动的
  `td-battle.ts` 报错已被其作者修掉，`zhongyan_zu_guangu` 的转换技映射也已补上）；
  `check:regression` 六场景 mistakes 全 0。
- **`check:selfplay:fast` 仍红（并行遗留，非本批）**：`rejected=4` 仍是 seed=1000 的谋周瑜【醉锋】
  `SKILL_PICK_CARD`（“请展示其一张手牌”）；`hashAgg=3904da75e3309e54`，与 F-191 那批 `cb9dfc56776a7c40`
  逐局对比：20 局里 18 局 hash 完全相同，仅 seed=1013 / 1017 变动，而 1017 的补益对照实验已证明等价 →
  漂移来自并行改动（`conversion-skill.ts` 的转换技修正等）。
- **余下**：`dying.ts` 1 处（通用的“已有技能”排除判断）；`damage.ts` 65 处。

### 2026-12-07 F-191 P1c 第九段：`dying` 的濒死入口三块搬入技能包（P1c，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §6.7。
- **修复前现象**：`dying.ts` 的 `enterDyingState` 入口段里，赍志（回血 + 脱离濒死则中止）、还阴（摸至四张）、
  完杀（算出 `wanshaOwner` 供询问顺序过滤，极略版本还要移去 1 枚“忍”）三块内联；
  其中完杀是**计算型**内联——它的产物被后面的 `askOrder` 循环直接使用，无法简单改成 `void` 钩子。
- **改动**：
  - `dying-hooks.ts` 增三类挂载点：`dyingEntry`（ctx 带注入的 `drawForGeneral`，短路语义）、
    `dyingSoloRescue`（谓词：救援只问本人）、`dyingWansha`（解析器：返回封锁【桃】的角色，命中即停）。
  - `dying.ts`：赍志 + 还阴 → 一次 `runDyingEntryHooks`（回到 0 以上即 `return`）；
    完杀 → `resolveDyingWansha(state, target, activeGeneral)`，普通【完杀】order 10、极略 order 20，
    `||` 短路顺序由 order 复原（拥有普通【完杀】时不再消耗“忍”）；
    `askOrder` 里的赍志过滤 → `runDyingSoloRescueHooks`。
  - 归位：赍志 → `xunyu-sp-skills.ts`（新）、还阴 → `xuncai-zu-skills.ts`（新）、
    完杀 → `jiaxu-skills.ts`（新）、极略·完杀 → `simayi-shen-skills.ts`（追加）；三个新包登记 `skill-packages.ts` 与 `index.ts`。
  - `dying.ts` 中 `renjieMarksOf` / `spendRenjie` 已无使用点，随搬迁一并从 import 移除。
- **新断言**（`_checks-core.ts` 末尾「濒死入口锚点」段，5 条）：赍志回血后中止求桃、赍志只问本人、
  还阴摸至四张、完杀只留濒死者与拥有者、极略·完杀移去 1 枚“忍”。
  这五个点此前都没有行为断言（`_checks-brawl13` 只查技能定义）。
- **验证命令**：`_checks-core`（含新断言）、`_checks-skills-2b` / `1b` / `4b`、`_checks-brawl13`、
  `_import-guard-check`、`_skill-packages-check` 全绿；`tsc -b` 对本轮文件无报错；
  `check:regression` 六场景 mistakes 全 0。
- **未通过的门禁（原因在并行改动，不在本批）**：
  - `check:selfplay:fast` 红：`rejected=4`，全部落在 seed=1000 的「请展示其一张手牌」（谋周瑜【醉锋】的
    `SKILL_PICK_CARD` 分支）。该分支所属 `ai-respond-branches.ts` 在 17:03、`local-ai.ts` 在 17:04 被并行改动；
    引擎侧处理函数（`brawl28-skills.ts`，09:53）本批未触碰。同批 `hashAgg=cb9dfc56776a7c40`、
    胜负 10:10 也与上一批基线 `07048ab1430717f7`（11:9）不同，属并行改动后的新状态，不能作为本批的等价性判据。
  - `_checks-engine-rules` 红 1 项：`转换技都有形态映射` 报 `zhongyan_zu_guangu` 未映射——
    族终岩及其转换技是 17:14 新加的并行改动（`conversion-skill.ts` 同分钟），与本批无关。
- **余下**：`dying.ts` 仅剩 4 处 `hasSkill`（仁心 1 / 补益 1 / 弘仪 2）；`damage.ts` 65 处。

### 2026-12-07 F-190 P1c 第八段：`dying` 的阵亡结算五块搬入技能包（P1c，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §6.7。
- **修复前现象**：`dying.ts` 的 `handleDeath` 里，连破（记账后）、断肠/追忆（阵亡询问前）、
  绝烈（询问后）、仇决（回合计数后）五块各读一次 `hasSkill` 再就地结算，位置全靠书写顺序；
  其中断肠/追忆还要用 `dying.ts` 私有的 `askChooseTarget` / `askSkill`，等于技能逻辑被锁在核心文件里。
- **改动**：
  - `dying-hooks.ts` 增四个锚点：`deathRecorded`（记账后）、`deathSelfAsk`（阵亡者本人结算，
    ctx 带上 `askChooseTarget` / `askSkill` / `duanchangSkillOptions`）、`deathKillerAfterAsk`、`deathKillerReward`。
    拆成两个 killer 锚点是因为燃己与戚乱/死亡计数仍是 `dying.ts` 内联，合一个会跨过它们。
  - `dying.ts` 五块换成四次锚点调用；`killer` 变量沿用原有 `attacker !== target` 归一。
  - `duanchangSkillOptions` 留在 `dying.ts`（`damage.ts` 仍在 re-export），通过 ctx 传给技能包，
    避免技能包回读 `dying.ts` 成环。
  - 归位：连破 → `simayi-shen-skills.ts`、断肠 → `caiwenji-jie-skills.ts`、追忆 → `bulianshi-skills.ts`（新）、
    绝烈 → `shansunjian-skills.ts`（新）、仇决 → `wenyang-skills.ts`（新）；三个新包登记 `skill-packages.ts` 与 `index.ts`。
- **判据照抄**：断肠要求候选角色有可失去的非锁定/非限定技能；追忆要求 `zhuiyiTargetSeat` 指定的角色仍存活；
  绝烈先清 `juelieKillTurn` 再算需要摸几张（不需要摸牌时标记同样清空）；仇决的 `quediTurn` 换回合才重置计数。
- **新断言**（`_checks-skills-4b.ts` 末尾「仇决」段，3 条）：加体力上限、摸牌、`quediExtra` 与 `quediTurn`。
  断肠/追忆/绝烈/连破此前已有断言。
- **验证命令**：`_checks-skills-4b`、`_checks-skills-1b`、`_checks-skills-2b`、`_checks-core`、`_checks-engine-rules`、
  `_checks-legal`、`_import-guard-check`、`_skill-packages-check` 全绿；`tsc -b` 对本轮文件无报错
  （仓库级仅剩并行改动 `TowerDefense/td-battle.ts:270` 的 TS2367）；`check:selfplay:fast` 20 局
  `hashAgg=07048ab1430717f7`，与 F-189 基线一致；`check:regression` 六场景 mistakes 全 0。
- **踩坑（断言）**：统率模式下杀害边锋另有击杀奖励 2 张，用「手牌 +2」断言仇决会失败（实际 +4）；
  断言要写明「仇决 2 + 击杀奖励 2」，否则下次仍会误判成回归。
- **未做（P1c 余下）**：`damage.ts` 65 处 `hasSkill` 内联，`dying.ts` 11 处（赍志×2 / 还阴 / 完杀×3 / 仁心 / 补益 / 弘仪）。

### 2026-12-07 F-189 P1c 第七段：`damage` 的「造成或受到伤害后」段搬入技能包（P1c，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §6.7。
- **修复前现象**：`damage.ts` 在存活且未濒死段之后，用一个 `if (amount > 0 && target.alive)` 包着五块
  与伤害方向无关的结算（`权计` / `称象` / `恢拓` / `明鉴·恢拓`），前后另有单独内联的 `恩怨`、`邀名`，
  顺序全靠书写位置；其中 `称象` 嵌在 `权计` 的循环体同一层，`明鉴` 分支还有个“先清标记再判断受让者存活”的隐式约束。
- **改动**：
  - `damage-aftershock.ts` 增两个锚点：`afterDamageBoth`（恩怨 10 / 权计 20 / 称象 30 / 恢拓 40 / 明鉴·恢拓 50）
    与 `afterDamageBothTail`（邀名 10）。分两个而不是一个，是因为 `伤逝`（模块级 helper）夹在 `明鉴` 与 `邀名` 之间，
    合一个锚点会把邀名提到伤逝之前。
  - `damage.ts` 七块内联换成两次 `runDamageAftershocks`；`if (amount > 0 && target.alive)` 外层门槛拆进各 hook 的自身判断。
  - 归位：`fazheng-skills.ts`（恩怨，取 `fazheng_enyuan` 基 id，界法正 `fazheng_jie_enyuan` 由归一命中）、
    `zhonghui-skills.ts`（权计）、`caochong-skills.ts`（称象）、`caorui-skills.ts`（恢拓 + 明鉴·恢拓）、
    `quancong-skills.ts`（邀名）；五个新包登记 `skill-packages.ts` 与 `index.ts`。
- **判据照抄**：`恩怨` 要来源手牌非空；`称象`/`恢拓`/`明鉴` 要牌堆非空；`明鉴` 的 `mingjianHuituoOwner` 必须
  先清空再判断受让者（受让者已阵亡时该标记同样作废）；`邀名` 依赖 `yaomingTurn === state.turnSerial` 的每回合一次标记。
- **新断言**（`_checks-core.ts` 末尾「造成或受到伤害后锚点」段，5 条）：恩怨、权计、称象、恢拓、邀名 各自仍入队，
  外加邀名「同回合第二次受伤不再询问」。这五个技能此前除 `恢拓` 外都没有行为断言。
- **验证命令**：`_checks-core`（含新断言）、`_checks-skills-4b`、`_checks-engine-rules`、`_import-guard-check`、
  `_skill-packages-check` 全绿；`tsc -b` 对本轮文件无报错；`check:selfplay:fast` 20 局
  `hashAgg=07048ab1430717f7`，与 F-188 基线一致（行为等价）；`check:regression` 六场景 mistakes 全 0。
- **踩坑（夹具）**：`buildMatch` 造的夹具没有 `turnSerial`（undefined），`邀名` 的 `yaomingTurn === turnSerial`
  会把 undefined === undefined 当成“本回合已经问过”而整段跳过；断言里必须先给夹具一个 `turnSerial`。
  这是夹具问题，不是搬迁引入的——原内联块在同一夹具上同样会跳过。
- **未做（P1c 余下）**：`damage.ts` 仍有 65 处 `hasSkill` 内联、2175 行，`dying.ts` 16 处。

### 2026-12-07 F-188 P1c 第六段：`damage` 的「存活且未濒死段」询问三块搬入技能包（P1c，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §6.7。
- **修复前现象**：`damage.ts` 在评鉴之后连续内联三块「每受 1 点伤害询问一次」的武将逻辑（反馈 / 遗计 / 流矢），
  三块都用 `for (i < amount)` 入队同构询问，顺序靠代码位置维持。
- **改动**：
  - `damage-aftershock.ts` 增 `afterDamageAliveAsk` 锚点，插在评鉴之后、遗计之前的位置。
  - `damage.ts` 三块合并为一次 `runDamageAftershocks('afterDamageAliveAsk', …)`。
  - 归位：反馈 10 → `simayi-skills.ts`（含界司马懿【藏器】分支）、遗计 20 → `guojia-skills.ts`、
    流矢 30 → `caoxing-skills.ts`；三个新包登记 `skill-packages.ts` 与 `index.ts`。
  - 判据原样保留：反馈要求来源区域至少一张牌、遗计要求牌堆非空、界郭嘉/谋郭嘉共用 `guojia_jie_yiji` 结算；
    三块在 `amount` 为 0 时都只写日志不入队（不补 `amount > 0` 门槛，原因见 F-187 的踩坑记录）。
- **验证命令**：`_import-guard-check` 5/5；`_checks-skills-2`（反馈）、`_checks-brawl27`（谋郭嘉遗计）、
  `_checks-skills-1b`、`_checks-core`（流矢）、`_checks-skills-4`、`_checks-engine-rules` 全绿；
  `_skill-packages-check` 通过；`tsc -b` 对本轮涉及文件无报错；
  `check:selfplay:fast` 20 局 `hashAgg=07048ab1430717f7`，与本轮基线（F-187 对照组）一致。
- **未做（P1c 余下）**：`damage.ts` 仍有 71 处 `hasSkill` 内联，`dying.ts` 16 处。

### 2026-12-07 F-176 P1c 后半：`dying` 的四个濒死入队块搬入技能包（P1c，已落地）

- **依据**：`docs/log/2026-12-07-engine-structure-review.md` §6.7——`dying` 里「自己给自己塞一个技能询问」的四段要按武将归位。
- **修复前现象**：`dying.ts` 濒死流程中段连续四段内联判定（涅槃 / 顽抗 / 劝封 / 命定），每段都各自读 `hasSkill`、
  判限定技是否已用、判 `isSkillSuppressedByWansha`，再手工 `unshift` 同构的 `SKILL_ACTIVATE_CONFIRM`；顺序靠代码先后维持。
- **改动**：
  - `dying-hooks.ts` 增 `registerDyingQueueHook(order, fn)` / `runDyingQueueHooks(state, target)`：每个钩子自行 `unshift`，
    与原书写顺序严格对齐（先登记的排在队头）。
  - `dying.ts` 四段合并为一次 `runDyingQueueHooks`；登记顺序 涅槃 10 → 顽抗 20 → 劝封 30 → 命定 40。
  - 归位：涅槃 → `pangtong-skills.ts`、顽抗 → `chunyuqiong-mou-skills.ts`、劝封 → `brawl7-skills.ts`、命定 → `brawl18-skills.ts`。
  - 条件全部原样保留，含顽抗的 `wankangTurn === state.turnSerial`、命定的「队列里已有就不重复入队」、
    `niepanDyingIndex` 等上下文键。
- **验证命令**：`_import-guard-check` 5/5（三个核心文件均 0 条直连）；`_checks-skills-1b`（涅槃）、`_checks-skills-4`（顽抗）、
  `_checks-skills-4b`（劝封）、`_checks-brawl18`（命定）全绿；`tsc -b` 对本轮涉及文件无报错。
  `check:selfplay:fast` 20 局 `hashAgg=17233e5eb213e1f4`，与 F-175 一致（唯一失败仍是并行内容造成的 seed 1004 STUCK）；
  `check:regression` 退出码 0。
- **编号冲突说明**：本篇与 F-174 / F-175 原本占用了 170 / 171，与并行落地的【八卦阵】、【阮瑀】两条重号，
  已按「编号唯一」改为 174 / 175 / 176；`docs/` 不引用 F 编号，无连带修改。
- **未做（P1c 余下）**：`damage` 仍有 80 余处 `hasSkill` 内联判定（御策 / 矢北 / 刚烈 / 奸雄 / 遗计 / 天香 / 制蛮 / 绝情 /
  利熏 / 弘仪 / 倾袭 / 却敌 / 追命 / 誓仇 / 抚蛮 / 智迟 / 流兵…），`dying` 仍有 20 余处（补益 / 仁心 / 完杀 / 求桃段等）；
  每处对应一个武将，需逐批建包。

### 2026-12-07 F-170 八卦阵在「一张【杀】要两张【闪】」时只判一次（P1，已修复）

- **文本依据**：`client/src/engine/generals.ts` 的☆无双①「当你使用【杀】指定一名角色为目标后，其需连续使用两张【闪】
  才能抵消」；八卦阵「需要使用或打出一张【闪】时，可以进行判定，若结果为红色，视为打出一张【闪】」。
  两张【闪】是两次需求，每次需求都应能各自判定一次。
- **修复前现象**：貂蝉装备八卦阵、吕布用【杀】（带☆无双），八卦阵第一次判定为红后不再允许判定；引擎守卫
  `ctx.eightTrigramsUsed` 把「一次响应」当成「一次需求」，第二次需求被直接挡掉。AI 同一处也按旧条件报价，
  客户端按钮同样置灰。凡是需要多张【闪】的技能（☆无双 / 短兵 / 肉林等）都会复现。
- **改动位置**：
  - `client/src/engine/pending-context.ts`：新增 `eightTrigramsJudgedFor?: number`（记录「本次需求是否已判过」）。
  - `client/src/engine/game-actions/dodge-response.ts`：判定时写 `eightTrigramsJudgedFor = dodgesReceived ?? 0`，
    守卫改为 `used && judgedFor === (dodgesReceived ?? 0)`——判红后 `dodgesReceived` 递增，允许再判；判黑不递增，本次不能再判。
  - `client/src/engine/game-actions/respond.ts`：AOE 分支同样写入 0 并按同一表达式判定。
  - `client/src/engine/ai-respond-branches.ts`：候选条件改用 `baguaAlreadyJudged`（同式），不再看 `!eightTrigramsUsed`。
  - `client/src/pages/GamePage.tsx`：八卦阵按钮可用条件同步（`baguaCtx`）。
- **验证命令**：`tsc -b --force` 退出码 0；`_checks-engine-rules` 新增 5 条断言（无双双闪判红可再判 / 判黑不可再判）全绿；
  `npm run check` 全绿（见 `.batch/check-f165.log`）。

### 2026-12-07 F-171 乱斗池第十批：阮瑀（兴作 / 妙弦）（P2，已实现）

- **文本依据**：用户给出的阮瑀技能文本，逐字写入 `generals.ts`（`ruanyu_xingzuo` / `ruanyu_miaoxian`）。
- **改动位置**：
  - `client/src/engine/generals.ts`：新增 `ruanyu`（3 血 / 魏 / 男）；`BRAWL_POOL_IDS` 的「条件补牌」组加入 `ruanyu`。
  - `shared/src/types/general.ts`：新增 `xingzuoSerial` / `xingzuoActiveTurn` / `xingzuoEndTurn`。
  - `client/src/engine/game-actions/ruanyu-skills.ts`（新文件）：
    - 兴作①：出牌阶段开始时询问（`actionPhaseSerial` 去重）→ 观看牌堆底三张 → `SKILL_PICK_CARD` 选 0~3 张手牌替换。
    - 兴作②：本回合结束阶段询问 `SKILL_CHOOSE_TARGET`，目标全部手牌与牌堆底三张互换；替换前手牌数 > 3 则阮瑀失去 1 点体力。
    - 妙弦①：使用红色手牌后手里已无红牌则摸一张（挂在 `card-play.ts` 的 `dispatchCardUse` 成功分支，只认从手牌使用）。
    - 妙弦②：`skill-use.ts` 新增 case；`SKILL_QICE_PICK` 面板 + 需目标锦囊的 `SKILL_CHOOSE_TARGET` 结算。
  - 接线：`turn-action-phase.ts`（`maybeXingzuoStart`）、`turn-end-phase.ts`（`maybeXingzuoEnd`）、
    `skill-packages.ts`（`initRuanyuSkills(deps)`），deps 只需 `executeVirtualTrick` 与 `loseHp`。
  - 元数据：`general-meta.ts` `['support','control']`、`position-roles.ts` `control`、
    `general-archetypes.ts` `['ruanyu','辅助','条件补牌']`（386 条 / 辅助 67 / 指纹 `ac509dcb`）、
    `local-ai.ts` `SKILL_SCORE` 14 / 18、`COMMANDER_FIT` 4；AI 侧兴作确认分支、妙弦②固定选【无中生有】、出牌阶段报价。
    `GamePage.tsx` 的奇策面板按 `skillId` 分支：标题改「妙弦」并隐藏借刀。
  - 标签表：`docs/武将标签/generals-tags.xlsx` 追加第 385 行（`2-3条件补牌`，十维 `[0,3,1,3,2,0,5,2,4,3]`），
    `npm run tags:gen` 重新生成（332 名 brawl）。
  - 原画：`public/generals/ruanyu.webp`（用户提供的 png 转码，质量 92）与 `src/data/generalImages.ts` 的 `ruanyu` 条目。
    同批放进 `public/generals/` 的 `wutugu.png` 找不到对应武将定义，已把原图与转码版一起暂存 `.batch/art-src/`，
    等兀突骨立项时再放回（`_images-check` 的「孤立文件」项因此保持绿）。
- **实现约定（原文未定义，需作者确认）**：
  - 兴作①换回的手牌取观看三张里「靠牌堆顶方向的 k 张」（`viewed.slice(0, k)`）；选中的手牌按选择顺序压到牌堆底。
  - 妙弦②的「任意一种普通锦囊」暂不含借刀杀人（需要两个目标，奇策面板只支持单目标）；面板与 AI 均已排除。
- **验证命令**：`tsc -b --force` 退出码 0；新增检查片 `checks/engine/_checks-brawl30.ts`（兴作①②、妙弦①、妙弦②、池与元数据）
  并登记进 `checks-manifest.json`，单跑全绿；`npm run check` 85 片中 84 片通过（含阮瑀新片），唯一红片是
  `_images-check`——本轮进行中仓库里的原画目录正被并行改名（`huangquan_mou.png`、`huangquan.webp` / `zhangyi_sp.webp` /
  `zhugejin.webp` 孤立），与阮瑀无关，未代改；`check:regression` 退出码 0；`check:selfplay:fast` 退出码 0，
  20 局 1 次卡死（seed 1004，弃牌阶段，日志停在【李婉】【别君】交牌询问，该局阵容里没有阮瑀，属并行改动侧的问题）。
- **顺带修复（与阮瑀无关，被本轮全量检查暴露）**：`game-actions/index.ts` 里两行 `// TMP import './pangtong-skills'`、
  `// TMP import './chunyuqiong-mou-skills'` 是注释状态，伤害侧钩子（覆火 / 领戍）不会注册，`_checks-skills-1b` 的
  覆火②询问断言因此变红；已恢复为正常副作用导入，该片转绿。




### 2026-12-07 F-172 爬塔「雷狱」垂直切片：固定敌人包 + 额外技能 + 雷云（P1，已落地）

- **依据**：用户要求敌人不能只靠体力 / 手牌 / 摸牌 / 出杀次数堆难度，要用武将组合、额外技能、额外装备 / 手牌、敌方战法与环境的联动制造结构性压力；先落地一套可验证的垂直切片。
- **修复前现象**：`SpecialCampaignDef` 只有随机敌人池与固定战法 / 装备，没有固定阵容、按敌人分配的额外技能，也没有「判定前公开牌堆顶」；`checkTiandu` 直接读武将定义里的 `def.skills`，注入到 `acquiredSkills` 的额外技能不会被识别。
- **改动**：
  - `roguelike-run.ts`：新增 `leiyu` 特殊战役（小乔 / 张角 / 司马懿固定顺序；小乔额外 `guojia_tiandu`；固定战法【雷鸣】；小乔【八卦阵】、张角【白银狮子】；`judgeReveal: true`），`SpecialCampaignDef` / `BattleSpec` / `BattleOptions` 同步 `fixedEnemies` / `enemySkills` / `judgeReveal`。
  - `roguelike-battle.ts`：`createRoguelikeBattle` 按 `enemies` 顺序把 `enemySkills[i]` 写入对应 COOL 武将的 `acquiredSkills`；`RogueContext` 新增 `judgeReveal` / `judgeRevealSeen`，新增 `settleJudgeReveal` 并在 `settleStep` 的 `settleThunderJudge` 之前调用，每个回合只公开一次牌堆顶。
  - `turn-judge-phase.ts`：`checkTiandu` 改为按 `generalHasSkill` 识别天妒，并优先返回原生 / 已获得 / 临时技能里的**精确 id**，避免界郭嘉被归一成基础 id；额外技能现在与奇技模式携带技能走同一条查询链。
  - `RoguelikePage.tsx`：预战简报新增「敌方额外技能」，按敌人显示技能名与悬浮说明，战前即可读到这套联动。
- **断言**：
  - `_selfplay-roguelike.ts`：雷狱固定三将顺序、额外天妒、雷鸣与雷云开启、判定前公开牌堆顶、红颜免雷、天妒收判定牌；`battleSpecFor` 带出固定阵容 / 技能 / 两件开局装备；战役池 73 与名称唯一。
  - `_checks-roguelike.ts`：战役池、固定敌人数量、开局装备与简报行为全部通过。
  - `_checks-skills-3.ts`：原生郭嘉天妒仍按判定牌 id 询问获得，确认精确 id 改动不回归。
- **验证命令**：`node scripts/run-engine-checks.mjs checks/modes/Roguelike/_selfplay-roguelike.ts`、`checks/modes/Roguelike/_checks-roguelike.ts`、`checks/engine/_checks-engine-rules.ts`、`checks/engine/_checks-skills-3.ts`、`checks/engine/_regression.ts`、`checks/repo/_doc-links-check.ts` 全绿；`npx tsc --noEmit -p tsconfig.json` 退出码 0；`npx vite build` 通过。
- **未做**：藤甲壁 / 妙手回春 / 连营火舟 / 夜袭铁骑尚未落地；雷云目前只在战斗日志公开牌堆顶，独立 UI 展示待后续；`fixedEnemies` 暂只用于雷狱，其他战役仍走随机池。

### 2026-12-07 F-173 爬塔「藤甲壁」垂直切片：固定南蛮班底 + 全员藤甲 + 开局南蛮（P1，已落地）

- **依据**：沿用「雷狱」的结构性压力口径，第二套敌人包不以加体力 / 摸牌为主，靠装备、武将技能与敌方战法互相咬合。
- **修复前现象**：`SpecialCampaignDef` 已能固定阵容 / 额外技能 / 装备，但没有「按敌人下标发开局手牌」的入口；南蛮班底只能靠 AI 随机摸到【南蛮入侵】，无法在战前形成稳定套路。
- **改动**：
  - `roguelike-run.ts`：新增 `tengjia` 特殊战役（孟获 / 界祝融 / SP祝融固定顺序、三件【藤甲】、交叉额外技能【巨象】【祸首】、固定战法【以夷制夷】、孟获开局【南蛮入侵】、敌方先手）。
  - 新增通用 `enemyStartCards`：`SpecialCampaignDef` 声明 `{ index, key }`，`battleSpecFor` 从加牌池构造成牌，`BattleOptions` 透传到建局；`createRoguelikeBattle` 按敌人下标直接入手并写战斗日志。
  - `RoguelikePage.tsx`：预战简报新增「敌方开局手牌」，显示武将名与牌名。
- **断言**：
  - `_selfplay-roguelike.ts`：藤甲壁固定三将、三件藤甲、交叉技能、孟获开局南蛮、日志公开；`battleSpecFor` 带出固定阵容 / 三件藤甲 / 开局南蛮 / 敌方先手；战役池 74 与名称唯一。
  - `_checks-roguelike.ts`：战役池、敌人数量与战斗简报行为全部通过。
  - `_checks-engine-rules.ts`：藤甲普通【杀】无效、火杀仍询问【闪】、青釭剑无视藤甲等原有规则未回归。
- **验证命令**：`node scripts/run-engine-checks.mjs checks/modes/Roguelike/_selfplay-roguelike.ts`、`checks/modes/Roguelike/_checks-roguelike.ts`、`checks/engine/_checks-engine-rules.ts`、`checks/engine/_regression.ts`、`checks/repo/_doc-links-check.ts` 全绿；`npx tsc --noEmit -p tsconfig.json` 退出码 0；`npx vite build` 通过。
- **未做**：妙手回春 / 连营火舟 / 夜袭铁骑尚未落地；`enemyStartCards` 目前只用于固定敌人包，普通战役不发放。

### 2026-12-07 F-177 爬塔「妙手回春」垂直切片 + 敌方先手修正（P1，已落地）

- **依据**：原定的回血敌人包最终命名为「妙手回春」，作为第三套结构性敌人包；当时为让「敌方先手」不被暖主保护轮翻回我方，额外加了一个旁路标记（该旁路与暖主保护轮已由 F-160 全部删除，见下方 F-160 条目）。
- **修复前现象**：
  - `enemyFirst` 只改 `roundState.firstMover` 与 `activePlayerFaction`，但当时 `startNewRound` 的「暖主保护轮」会在暖色方只剩主帅时强制改回暖色先手，导致 1 号位总是己方角色。
  - 「妙手回春」此前没有配置，回血压力只存在于普通战法池，无法稳定形成敌方回血链。
- **改动**（暖主保护轮相关部分已被 F-160 推翻，以下为当时记录）：
  - `shared/src/types/state.ts`：当时曾新增 `skipWarmCommanderGuard`；该字段已由 F-160 删除。
  - `client/src/engine/turn-manager.ts`：当时曾按该标记跳过暖主保护轮；该判定块已由 F-160 删除。
  - `roguelike-battle.ts`：`enemyFirst` 当时曾设置 `roundState.skipWarmCommanderGuard = true`；F-160 后不再设置。
  - `roguelike-run.ts`：新增 `miaoshou` 特殊战役（界华佗 / 界孙尚香 / 界刘备固定顺序、额外交叉【结姻】【青囊】、固定战法【以血还血】【养精蓄锐】、敌方先手）。
- **断言**：
  - `_selfplay-roguelike.ts`：新增「妙手回春」固定阵容、额外回血技能、敌方先手、敌方回血触发我方受伤与摸牌；新增「敌方先手时第一个行动的是敌方角色」与「爬塔换轮后先手仍为敌方」（用 `bumpRogueRound` 验证，不调用统率三军的 `startNewRound`）。
  - 战役池 75、名称唯一、`battleSpecFor` 带出妙手回春固定阵容。
- **验证命令**：`node scripts/run-engine-checks.mjs checks/modes/Roguelike/_selfplay-roguelike.ts`、`checks/modes/Roguelike/_checks-roguelike.ts`、`checks/engine/_checks-engine-rules.ts`、`checks/engine/_checks-skills-3.ts`、`checks/engine/_regression.ts`、`checks/repo/_doc-links-check.ts` 全部通过；`npx tsc --noEmit -p tsconfig.json` 退出码 0；`npx vite build` 通过。
- **未做**：连营火舟 / 夜袭铁骑尚未落地；F-160 后暖主保护轮已从全仓库删除，爬塔与普通 3v3 都不再执行该机制。

### 2026-12-07 F-178 爬塔「连营火舟 / 夜袭铁骑 / 水淹七军 / 虎痴卫队」（P1，已落地）

- **依据**：继续按「固定武将组合 + 额外技能 + 额外装备/开局手牌 + 敌方战法 + 环境联动」的结构性压力口径扩展敌人包，不靠堆体力、手牌、摸牌或出杀次数。
- **修复前现象**：特殊战役只有 `leiyu` / `tengjia` / `miaoshou` 三套固定包；`enemyChained` 的日志固定写「赤壁」，无法给其他火攻战役使用；战役池为 75。
- **改动**：
  - `roguelike-run.ts`：新增四套特殊战役。
    - `huozhou`「连营火舟」：周瑜 / 界黄盖 / 界陆逊，全体 `enemyChained`；三把 `zhuque`；额外技能【诈降】【英姿】【连环】；战法【火烧连营】【连环计】；开局【火攻】【火杀】【铁索连环】；敌方先手。
    - `tieqi`「夜袭铁骑」：张辽 / 界夏侯渊 / 曹纯；额外【神速】【缮甲】【突袭】；战法【夜袭】【兵贵神速】【轻兵疾进】；三把武器（青釭剑、诸葛连弩、青釭剑）；开局【决斗】【刺杀】【过河拆桥】；敌方先手。
    - `shuiyan`「水淹七军」：关羽 / 谋于禁 / 庞德；额外【鞬出】【武圣】；战法【水淹七军】【背水一战】；我方主将开局【八卦阵】，开局两张【水淹七军】+【决斗】。
    - `huchi`「虎痴卫队」：界许褚 / 界典韦 / 界曹操；额外【强袭】【裸衣】【狞恶】；战法【勇冠三军】【以杀止杀】；方天画戟 / 诸葛连弩 / 青釭剑；开局两张【决斗】+【无中生有】；敌方先手。
  - 新增 `enemyChainedLabel` 贯穿 `SpecialCampaignDef` → `BattleSpec` → `BattleOptions`：`enemyChained` 日志不再硬编码「赤壁」，连营火舟显示「火舟」。
  - `CAMPAIGN_FOES` 与 `SPECIAL_CAMPAIGN_ORDER` 补齐四个视角，战役池 75 → 79。
- **断言**：
  - `_selfplay-roguelike.ts`：四套战役固定阵容、额外技能、战法、装备、开局手牌；`huozhou` 的 `enemyChainedLabel` 与实际开局横置日志；`tieqi` / `huchi` 先手；战役池 79 与名称唯一。
  - `_selfplay-roguelike.ts` 保持既有雷狱 / 藤甲壁 / 妙手回春断言全绿。
- **验证命令**：`node scripts/run-engine-checks.mjs checks/modes/Roguelike/_selfplay-roguelike.ts` 全绿；其余检查与构建结果见本轮回报。
- **未做**：四套包目前只做配置层落地，未给每套单独绘制环境图形；后续可继续按同一字段扩展。

### 2026-12-07 F-160 删除「暖主保护轮」（作者确认未提出过该机制）

- **文本依据**：统率三军规则只有「冷色方选择先手 / 让先，之后先手方固定」，没有「暖色方只剩主帅时自动先手」这一条；作者也确认从未提出。
- **修复前现象**：`startNewRound` 每次开新回合检查暖色方是否只剩主帅存活，若是就把 `firstMover` 临时翻成暖色方并打日志「暖主保护轮」，让先手方随存活人数漂移；爬塔靠 `skipWarmCommanderGuard` 额外屏蔽。
- **改动位置**：
  - `client/src/engine/turn-manager.ts`：删掉该判定块与注释里的例外说明。
  - `shared/src/types/state.ts`：删掉只为屏蔽它而生的 `skipWarmCommanderGuard`，并订正 `firstMover` 注释。
  - `client/src/modes/Roguelike/roguelike-battle.ts`：`enemyFirst` 不再设置该标记。
  - `docs/design/mode-roguelike-spire.md`：`enemyFirst` 条目改为「先手方一经确定不再随存活座次改变」。
- **验证命令**：`tsc --noEmit` 退出码 0；`node scripts/run-engine-checks.mjs checks/modes/Roguelike/_selfplay-roguelike.ts` 全部通过（断言改成「敌方先手跨轮保持不变」）；`npm run check` 除 `_images-check` 的 3 项原画缺失外全通过；`check:regression` 六个固定种子跑完整。

### 2026-12-07 F-179 岸然「受到伤害后」的结算重开别人的出牌阶段，seed 1004 循环卡死（P1，已修复）

- **文本依据**：`generals.ts` 的族王沈【岸然】是「出牌阶段开始时、**或**受到伤害后可以发动」两种场景；
  只有前者的结算需要把出牌阶段续上，后者发生在别人的回合 / 结束阶段，结算完不该再开一次出牌阶段。
- **修复前现象**：`check:selfplay:fast` 20 局里 seed 1004 跑满 60000 步仍不停（`.batch/repro-1004.json`，
  卡在弃牌阶段、pending 为空）。日志循环：界朱桓【平寇】造成伤害 → 族王沈濒死 → 界华佗【急救】救回 →
  【岸然】→ 界朱桓再次【平寇】→ …，每轮都回到同一处。
- **根因**：`registerSkillResponse(SKILL_ACTIVATE_CONFIRM, 'wangchen_zu_anran')` 对两种询问都调
  `deps.resumeActionPhase`（即 `beginActionPhase`）。受伤后的询问在别人的结束阶段把族王沈的出牌阶段重开，
  回合流程被反复重跑，平寇因此无限触发。
- **改动位置**：
  - `client/src/engine/game-actions/brawl20-skills.ts`：两处询问的 context 增加 `anranKind`（`start` / `damage`）；
    响应处理只在 `kind === 'start'` 时调 `resumeActionPhase`（含放弃分支与结算分支）。
  - `client/src/engine/pending-context.ts`：`PendingContext` 增加 `anranKind?: string`。
  - `client/checks/engine/_checks-brawl20.ts`：新增 3 条断言——受伤后询问带 `damage` 标记、结算后阶段与行动者不变、
    结算后不再排上新的岸然询问。
- **验证命令**：`tsc -b` 退出码 0；`_checks-brawl20` 全绿；
  `npm run repro -- --seed=1004 --pool=brawl --fast` → `ok steps=307 winner=cool rejected=[]`（原为 60000 步 STUCK）；
  `check:selfplay:fast` 20 局 `failures=0 rejected=0 hashAgg=75716e178b89be84`；`check:regression` 退出码 0。

### 2026-12-07 F-183 爬塔轮次与统率三军机制隔离（P1，已落地）

- **依据**：肉鸽是独立模式，只借用引擎的角色 / 卡牌结算，不应带入统率三军的行动单元、先手选择和暖主保护轮；暖主保护轮本身已由 F-160 从全仓库删除。
- **修复前现象**：
  - `bumpRogueRound` 在爬塔换轮时仍清空 `currentActionStep`、`firstMoverChoice`、`secondMoverChoice`、`firstMoverFlankOrder`、`secondMoverFlankOrder`、`waitingForYield`，这些是统率三军的行动单元字段。
  - `advanceRoguelikeTurn` 每次换人仍写 `roundState.currentActionStep = 0`。
  - `GamePage` 对所有暖色方阵容做 `暖B→暖主→暖A` 的环形反转；爬塔的 `allyIds` 是主将→队友，反转后显示顺序错位。
  - `BattleOptions` 的玩家方字段仍沿用 `warmIds` / `warm*` 命名；1 号位被写成 `SeatRole.COMMANDER`，等于把爬塔主将接进统率三军的主帅规则。
  - `_selfplay-roguelike.ts` 的「敌方先手跨轮」仍调用统率三军的 `startNewRound`，等于用 3v3 入口验证爬塔。
- **改动位置**：
  - `client/src/modes/Roguelike/rogue-turn.ts`：`bumpRogueRound` 只递增 `roundNumber`、清零 `turnsThisRound`，不再清理统率三军行动单元 / 让先字段。
  - `client/src/engine/turn-advance.ts`：`advanceRoguelikeTurn` 不再写 `roundState.currentActionStep`。
  - `client/src/engine/game-state.ts`：`checkGameOver` 对 `roomId === 'roguelike'` 直接返回未结束，避免主帅阵亡触发统率三军判负；爬塔胜负仍由 `BattleSession` 按关卡条件判定。
  - `client/src/engine/turn-manager.ts`：`chooseActionUnit` 对 `roomId === 'roguelike'` 直接返回错误，避免残留命令把爬塔拉进 3v3 行动单元流程。
  - `client/src/engine/ai-mcts.ts` / `local-ai.ts`：`aiChooseUnit` 对爬塔直接返回 `false`，AI 主循环不再尝试统率三军的先手 / 边锋选择。
  - `client/src/engine/local-dispatch.ts`：`dispatchLocalChooseActionUnit` 对爬塔短路并返回「爬塔没有行动单元选择」。
  - `client/src/pages/GamePage.tsx`：`rogueMode` 提前判定；爬塔跳过统率三军的暖色环形座次反转，保留 `allyIds` 的主将→队友顺序。
  - `client/src/modes/Roguelike/roguelike-battle.ts` / `roguelike-run.ts` / `roguelike-session.ts`：玩家方建局字段由 `warmIds` / `warm*` 统一改为 `allyIds` / `ally*`；1 号位使用新增的 `SeatRole.LEADER`，不再用 `SeatRole.COMMANDER`。
  - `shared/src/types/cards.ts`：新增 `SeatRole.LEADER = 'leader'`，供非统率三军模式的主将位使用；3v3 仍只用 `COMMANDER` / `FLANK_A` / `FLANK_B`。
  - `shared/src/types/state.ts`：`warmPlayerId` / `coolPlayerId` 合并为 `factionPlayerIds: Record<Faction, string>`，各模式建局与本地派发按阵营取玩家 id；通用状态不再出现暖色专属字段名。
  - `client/checks/modes/Roguelike/_selfplay-roguelike.ts`：跨轮断言改用 `bumpRogueRound`；新增「爬塔 AI 不走统率三军行动单元选择」「爬塔拒绝统率三军行动单元命令」「爬塔主帅阵亡不触发统率三军判负」「爬塔主将不是统率三军主帅」「爬塔换轮不重置统率三军行动步骤」。
  - `docs/design/mode-roguelike-spire.md`：新增「与统率三军隔离」条目；吕布插入行动的说明由「继续未完成的行动单元」改为「归还原座次」。`CHANGELOG` F-177 的旧旁路描述同步标注为已被 F-160 删除。
- **验证命令**：`node scripts/run-engine-checks.mjs checks/modes/Roguelike/_selfplay-roguelike.ts`、`checks/modes/Roguelike/_checks-roguelike.ts`、`checks/engine/_checks-ai.ts`、`checks/engine/_checks-engine-rules.ts`、`npm run check -- doc-links` 全绿；`npx tsc --noEmit -p tsconfig.json` 退出码 0。`npm run check` 本轮被并行的 `checks/engine/_checks-caoren.ts`（`registerCardGainHook` 未导入）挡住，与本轮爬塔字段/座位改动无关。
- **未做**：没有为爬塔新增独立 `GameMode`，`GameState.mode` 仍沿用 `CLASSIC` 以复用卡牌 / 技能结算。

### 2026-12-07 F-184 技能 id 的形态中缀与本体/界版分层（P1，已修复）

- **依据**：作者口径——界诸葛瑾技能 id 用 `zhugejin_jie_` 中缀、本体用 `zhugejin_`；张翼「执义」id 应为 `zhangyi_zhiyi`；SP张翼技能统一 `zhangyi_sp_`。`skillBaseId` 只把 `_(jie|jing)_` 中缀归一为 `_`，写成后缀或裸 id 不会被归一。
- **修复前现象**：
  - F-180 改名后，界诸葛瑾（`zhugejin_jing` → `zhugejin`）沿用的仍是**本体裸 id** `zhugejin_huanshi / hongyuan / mingzhe`，而本体三技能反而挂着 `zhugejin_jing_*`；`skillMatches` 只在查询 id 带形态时才要求同形态，裸 id 查询会同时命中界版与本体，`checkMingzhe` 因此在「缓释消耗诸葛瑾手牌」的用例里误判到界版实现。
  - 张翼「执义」写作 `zhangyi_yiyi`（与本字不符，且 `_variant-check` 里没有对应基 id）；SP张翼两技能仍是 `zhangyi_jing_dianjun / kangrui`。
- **改动位置**：
  - `client/src/engine/generals.ts`：界诸葛瑾三技能改为 `zhugejin_jie_huanshi / _hongyuan / _mingzhe`，本体改为 `zhugejin_huanshi / _hongyuan / _mingzhe`；`zhangyi_yiyi` → `zhangyi_zhiyi`（含 `zhangyi_zhiyi_target` 上下文键）；SP张翼改为 `zhangyi_sp_dianjun / zhangyi_sp_kangrui`。
  - `client/src/engine/game-actions/damage.ts`：`checkMingzhe` 改为带形态查询——`isJieMingzhe = hasSkill(general,'zhugejin_jie_mingzhe')`、`isPlainMingzhe = !isJieMingzhe && hasSkill(general,'zhugejin_mingzhe')`，两条分支各自生效。
  - `client/src/engine/game-actions/skill-hooks.ts`：`maybeHongyuan` 删掉「排除本体」的那一行，本体与界版都走同一入口，由 `hasSkill` 的形态查询分流。
  - `client/src/engine/game-actions/*`：`zhugejin_jie_hongyuan_give` 上下文键、`confirmCaseZhugejinMingzhe` / `confirmCaseZhugejinHongyuan`（本体）/ `confirmCaseZhugejinJieHongyuan`（界）函数名同步。
  - `client/checks/engine/_variant-check.ts`：删除 SP 张翼两条 `VARIANT_ONLY_SKILL_IDS` 登记并留注释；`client/checks/engine/_variant-text-data.ts` 由 `_variant-text-gen.ts` 重生成（70 条差异）。
- **验证命令**：`npx tsc -b --pretty false` 退出码 0；`_skill-id-check` / `_variant-check`（技能 743 / 武将 386 / 觉醒 45）/ `_pending-coverage-check` / `_checks-skill-text` / `_checks-skills-1`（含「缓释消耗诸葛瑾手牌替换判定」）全绿；`npm run check` 86 项全通过。

### 2026-12-07 F-185 乱斗池第十一批：兀突骨 / 谋黄权 / 族荀莳（P2，已实现）

- **依据**：作者给定的三名武将技能原文，逐字写入 `generals.ts`；兀突骨 15 体力。
- **实现**：
  - `client/src/engine/game-actions/brawl30-skills.ts`（新建）：燃殇（`afterDamageSettled` 记「燃」+ 结束阶段失体力/减上限摸两张）、悍勇（「指定目标后」三选一 + 牌面 `hanyongBonus` 逐目标扣减加伤）、巧对（用牌/被指定两条入口 + 交牌 + 额外结算或无效）、推诚（给牌后接收者二选一）、清绝（①手牌上限、②体力首次变化弃牌并按项执行）、萦香（给牌打标记、被使用后双方各摸一张、非使用失去再发清绝）、蹈节（复用 `*_zu_daojie` 通用实现）。
  - 新增三个只依赖 shared 类型的小注册表：`give-hooks.ts` / `card-used-hooks.ts` / `card-loss-hooks.ts`，核心接线在 `respond.ts`（SKILL_GIVE_CARDS 成功后）、`card-play.ts`（`dispatchCardUse` 末尾）、`base.ts`（`discardCardsOf`）。
  - `generals.ts` 追加三条定义与 `BRAWL_POOL_IDS` 三 id；`skill-packages.ts` / `index.ts` 登记并注入 `handleSlashUse` 依赖；`game-state.ts` 的 `getHandLimit` 接入清绝①；`turn-end-phase.ts` 接入燃殇结束阶段。
  - 配套：`generalImages.ts` 三条映射 + `public/generals/wutugu.webp`；`general-archetypes.ts` / `_archetypes-check.ts`（辅助 68 / 牌差 87 / 防御 39、条数 389、指纹 `016591cc`）；`position-roles.ts`；`general-meta.ts`；`local-ai.ts` 的 `SKILL_SCORE` 与 `COMMANDER_FIT`；`ai-skill-option.ts` 与 `_legal-check.ts` 登记 `xunshi_zu_daojie`；`docs/武将标签/generals-tags.xlsx` 追加三行后 `npm run tags:gen`（335 名）。
  - 新检查 `client/checks/engine/_checks-brawl31.ts`（31 条断言，已登记 `checks-manifest.json`）：覆盖三将登记/池归属、燃殇攒标记与结束阶段、悍勇三选一与加伤扣减、巧对每回合限一次、推诚二选一、清绝①②、萦香双方摸牌与标记清空。
- **验证命令**：`npx tsc -b --pretty false` 退出码 0；`_checks-brawl31` / `_archetypes-check` / `_position-check` / `_skill-packages-check` / `_images-check` / `_checks-ai-b` 全绿；`npm run check` 86 项全通过（400.9 秒）；`_pair-calib-game` 以 `wutugu,huangquan_mou,xunshi_zu,caocao_jie` 跑 seed 7100–7102 三局无卡死/崩溃。
- **未做**：萦香「获得你的牌」的覆盖范围已由 F-186 补齐到全部获得路径；爬塔敌将表未登记这三名武将；15 体力在 3v3 / 斗地主下的座位显示与平衡未评估。


### 2026-12-07 F-186 萦香「获得你的牌」补齐到全部获得路径（P2，已修复）

- **依据**：作者要求完善萦香的「获得你的牌」钩子。F-185 只在「交给」（`give-hooks`）与「弃置」（`card-loss-hooks`）两条出口登记，突袭 / 顺手牵羊 / 借刀 / 技能夺牌 / 装备区被拿走这些逐处 `move` 的获得路径都没有标记，等于「萦香」大部分情况不触发。
- **修复前现象**：`族荀莳` 的手牌被【顺手牵羊】或【突袭】拿走后，牌面没有 `yingxiangOwnerIndex`；该牌随后被使用不会触发「双方各摸一张」，不因使用失去也不会补发【清绝】。
- **改动位置**：
  - `client/src/engine/game-actions/card-gain-hooks.ts`（新建）：`registerCardGainHook` / `runCardGainHooks` 注册表，只依赖 shared 类型，不反向引用结算模块。
  - `client/src/engine/game-actions/brawl30-skills.ts`：萦香的获得登记改成注册一个 `registerCardGainHook` 回调——用「该牌此前在某人手牌或装备区、现在不在、而出现在接收者手牌」认原持有者，原持有者带【萦香】且该牌尚未标记时写 `yingxiangOwnerIndex` 并记日志；已标记的牌不重复登记。文件头口径说明同步改写。
  - `client/src/engine/game-actions/respond-batch.ts`：在 `noteGainedHandCards` 的 `added` 循环里调 `runCardGainHooks`（与恩怨 / 突袭 / 伪诚吃同一份手牌增量基线）。该函数由 `syncCardState` 在每次动作 / 响应结算后统一执行，因此获得路径不再需要逐处改 `move`。
  - `client/checks/engine/_checks-brawl31.ts`：新增 5 条断言——基线内的牌不算获得、顺手牵羊后打标记（走真实的 `syncCardState`）、装备区被拿走也打标记、已标记的牌不重复登记、判定区的牌不算“你的牌”。
- **踩过的坑**：最初让 `respond-batch` 直接 import `brawl30-skills` 的导出函数，模块初始化顺序被打乱——`_checks-lidian.ts` 的【忘隙】六条断言全部失败（伤害后钩子没注册上）。改成中性注册表 `card-gain-hooks.ts` 后恢复。
- **验证命令**：`npx tsc -b --pretty false` 退出码 0；`_checks-brawl31`（36 条断言）/ `_checks-lidian` / `_import-guard-check` / `npm run check` 86 项全绿。
- **口径说明**：判定以「手牌增量 + 装备区归属」为准，同一张牌在一个结算窗口内被连转两手时，后手的原持有者会按上一窗口的归属认，与既有恩怨 / 伪诚同口径；判定区的牌不属于该角色，因此从判定区拿走牌不触发「萦香」（`_checks-brawl31` 有专门断言）。

### 2026-12-07 F-193 乱斗池第十二批：孟获 / 族钟琰 / 张芝（P2，已实现）

- **依据**：作者给定的三名武将技能原文，逐字写入 `generals.ts` 的 `description`；孟获 4 血群男、族钟琰 3 血魏女、张芝 3 血群男。技能 id：`menghuo_manwang` / `menghuo_panqin`、`zhongyan_zu_guangu` / `zhongyan_zu_xiaoyong` / `zhongyan_zu_baozu`、`zhangzhi_bixin` / `zhangzhi_ximuo` / `zhangzhi_feibai`。
- **实现**：
  - `client/src/engine/game-actions/brawl31-skills.ts`（新建）：三个武将共 8 个技能。蛮王的项队列放 `manwangItems`（初始 `[1,2,3,4]`，叛侵可从尾部移除）；叛侵把全部“蛮”置入弃牌堆后走 `handleTrickCard` 造一张虚拟【南蛮入侵】，伤害累计到 `panqinDamage` 上、达到“蛮”数时立刻执行最后一项（伤害只增不减，所以“中途成立”与“结算后成立”等价，`panqinDone` 保证一次只结算一次）。观骨复用 `SKILL_PICK_CARD` 的选牌面板，看完牌后把选中的那张取出、走 `dispatchCardUse` 真正使用。啸咏挂在 `card-used-hooks` 上判牌名字数。保族沿用 `BAOZU_SKILL_IDS` + `resolveBaozu` 通用实现。笔心由 `maybeBixinPrep` / `maybeBixinEnd` 分别接在 `turn-start-phase.ts` 与 `turn-end-phase.ts`，声明类别后排上“当基本牌”的面板，洗墨按 `bixinStage` 逐项改写时机。飞白阳面走 `registerDamageHook` 改数值，阴面走 `registerHealHook` 事后补 1 点（带重入保护）。
  - `client/src/engine/game-actions/skill-packages.ts` / `index.ts`：登记技能包并注入 `handleTrickCard` / `handleSlashUse` / `continueFromPrepPhase`。
  - `client/src/engine/conversion-skill.ts`：观骨（`guanguYang`）、飞白（`feibaiYang`）登记进转换技形态映射，界面才能显示阴阳。
  - `client/src/engine/local-ai.ts`：`SKILL_SCORE` 补 8 条、`COMMANDER_FIT` 补 3 条；`local-ai-play.ts` 补蛮王 / 叛侵 / 观骨的主动技候选；`ai-respond-branches.ts` 补笔心的“声明基本牌 / 受伤补桃否则杀”两条。
  - 原画：`client/public/generals/{menghuo,zhongyan_zu,zhangzhi}.webp` + `generalImages.ts`；孟获沿用群孟获经典形象（与 SP孟获同一张图，文件名各自专属）。
  - 流派 / 定位 / 羁绊：`general-archetypes.ts`（牌差/多摸牌、控制/影响手牌、牌差/多摸牌）、`general-meta.ts`、`position-roles.ts`；`_archetypes-check.ts` 的 389 → 392 条、牌差 89 / 控制 63、指纹 `e2c26ad0`。
  - 标签：`docs/武将标签/generals-tags.xlsx` 追加 r389–391（5-4直伤-群体锦囊 / 3-6偷牌 / 3-1额外摸牌），`npm run tags:gen` 重生成 `general-tags.ts`（338 名）。
  - `client/checks/engine/_checks-brawl32.ts`（新建，50 条断言）+ `checks-manifest.json` 登记。
- **文本差异（逐条落地口径，均已在 `brawl31-skills.ts` 文件头写明）**：
  - 蛮王：不做次数限制（与文本一致）。项队列始终是 `[1..k]` 的前缀，第 2 项（摸一张）至少要置 2 张、净手牌 −1，不存在“置 1 摸 1”的原地循环；AI 的报价也只在该动作有净收益时给出。
  - 观骨：“使用其中一张”按真正的使用落地：把牌从牌堆顶／对方手牌取出、临时收进手牌，再走 `dispatchCardUse` 的正常用牌流程（杀 / 锦囊 / 借刀 / 延时按需询问目标，用不出去按原下标放回原处），候选先用与【嚣翻】同一个判定 `xiaofanCardUsable` 过滤，一张都用不出去时只记录观看张数。
  - 笔心：“当任意一张基本牌使用”只开放【杀】/【桃】/【酒】（【闪】在自己的阶段不能主动使用）；“每种类别限声明1次”按整局限（`bixinDeclared`）。
  - 洗墨第 3 项“删去结束阶段并交换两个数字”落地为：摸牌 3 → 1、每种类别 1 次 → 3 次，且删光时机后只剩自己的出牌阶段。
  - 飞白阴面：标准牌堆里“非红色牌令角色回复体力”极少，回复 +1 只能靠回复钩子事后补，属边界。
- **验证命令**：`npx tsc -b --pretty false` 退出码 0；`node scripts/run-engine-checks.mjs checks/engine/_checks-brawl32.ts` 50 条断言全通过；`npm run check -- brawl32` 通过。`npm run selfplay:bug -- --from=2200 --count=100` 完成 100 / 卡死 0 / 崩溃 0 / 超时 0，拒绝 8 次（全部落在 seed 2200 的既有【醉锋】应答口径，与本批三名武将无关）；含张芝的 2215、含族钟琰的 2210/2268 单局复跑均为 `rejected=0`。`npm run check` 全量本轮被并行批次挡住两次：先是 `_checks-core` 的奸雄锚点迁移（对方改完已恢复），随后是 `public/generals/` 里三张未登记武将（`liulanzhi.png` / `xuncan.jpg` / `xunguan_zu.png`）的非 webp 残留，均不属于本批改动。
- **顺手处理**：`client/src/engine/game-actions/dying.ts` 有一处 `activeGeneral` 可空未收口（`resolveDyingWansha` 要求 `GeneralInstance | null`），补 `?? null` 后才编译通过；`public/generals/` 里两张非 webp 残留（`xunguan_zu.png` / `xunshu_zu.jpg`）移到 `client/.batch/`，未删除原文件。
- **未做**：爬塔敌将表未登记这三名武将；三名武将的 3v3 / 斗地主座位与平衡未评估。

### 2026-12-07 F-199 乱斗池第十三批：袁绍 / 公孙瓒 / 袁术（P2，已实现）

- **依据**：作者给定的三名武将技能原文，逐字写入 `generals.ts` 的 `description`；袁绍 4 血群男、公孙瓒 4 血群男、袁术 3 血群男。技能 id：`yuanshao_huimeng` / `yuanshao_xiongwang`、`gongsunzan_yicong`、`yuanshu_qingding`。三人在仓库里原先都没有实现。
- **实现**：
  - `client/src/engine/game-actions/card-use-intercept.ts`（新建）：用牌拦截钩子 `registerCardUseInterceptHook` / `runCardUseInterceptHooks`，在 `card-play.ts` 的 `dispatchCardUse` 最前面（早于集智询问与手牌移除）调用，返回 true 表示已接管本次用牌。
  - `client/src/engine/game-actions/draw-event-hooks.ts`（新建）：`registerDrawAmountHook`（改张数，0 = 取消）/ `registerDrawDoneHook`（记实际张数）；`drawForGeneral` 入口先跑张数钩子、摸完跑完成钩子。
  - `client/src/engine/game-actions/base.ts`：新增 `HealPreHook` + `registerHealPreHook` + `runHealPreHooks`，`recoverHp` 在判空后立刻调用（0 = 取消）；`slashQuota` 增加雄望分支（在用牌次数相等时放开【杀】上限）。
  - `client/src/engine/game-actions/brawl34-skills.ts`（新建）：四技能。
    - 会盟：拦截钩子（唯一目标为袁绍、非【无懈可击】、非虚拟牌、袁绍有手牌）→ 询问袁绍明置一张牌 → 使用者明置（人类玩家走 `${HUIMENG}_user` 询问，引擎代控的同阵营角色按“花色与袁绍明置牌都不同”挑一张）→ 花色相同则 `${HUIMENG}_choice`（重铸所有明置牌 / 转移目标 / 都不做）→ 转移走 `${HUIMENG}_target` 选人后带 `{__huimengResume: true}` 重进 `dispatchCardUse`，真改 targets。
    - 雄望：`card-used` 钩子记基本牌次数、摸牌完成钩子记“摸两张”次数，相等时放开【杀】次数；普通锦囊在使用前被拦下，原牌进弃牌堆并造虚拟【无中生有】。
    - 义从：`card-used` 钩子（不含视为牌）按 1→2→3 找首个可执行项，执行后把该项数值 +1（A 重铸 0、B 明置 1、C 摸至 2 起，累计推进、不按轮重置）。
    - 倾鼎：`qingdingResolve()` 按本轮三项记录 + “每回合限一次”返回 0/1/2；摸牌走张数钩子、回复走 `HealPreHook`、伤害走 `registerDamageHook`；「所有项，删除本行」只把惩罚行删掉，保留「多执行一次」。
  - 明置：复用 `GeneralInstance.revealedCardIds`，新增 `revealedInHand` / `revealCards` / `forgetRevealed` / `recastCard`；牌离手（用出、重铸）即从明置里摘除。客户端视图沿用 `protocol.ts` 已有的 `revealedCards`（`game-state.ts` 里由 `revealedCardIds` 投影）。
  - 前端：`pages/game/display-parts.tsx` 的 `PlayingCard` 增加 `revealed` 与右下角「明置」徽标；`pages/GamePage.tsx` 手牌两处按 `displayGeneral.revealedCards` 比对 id；`card-face.css` / `GamePage.css` 补金色描光。
  - 接入：`index.ts` 侧效应 import、`skill-packages.ts` 名单 / 交叉类型 / `registerSkillPackages` 四处登记；`generals.ts` 追加三名武将并把三 id 加进 `BRAWL_POOL_IDS`（第十三批段）。
  - 配套：`public/generals/{yuanshao,gongsunzan,yuanshu}.webp`（原 png/jpg 转 webp 后删除）+ `generalImages.ts`；`general-archetypes.ts`（牌差/多摸牌、菜刀/多刀、控制/特殊控制）；`general-meta.ts` / `position-roles.ts` 复用并行批次已写好的三条；`general-tags.ts` 三条已随 `npm run tags:gen` 生成。
  - 检查：`client/checks/engine/_checks-brawl34.ts`（新建，42 条断言）+ `checks-manifest.json` 登记。
- **文本差异（逐条口径，均写在 `brawl34-skills.ts` 文件头）**：
  - 会盟「与使用者同时明置任意张牌」落地为双方各明置 1 张（询问面板一次一张）。
  - 雄望的次数相等判定包含 0（0 基本牌 / 0 摸两张时即生效）。
  - 雄望不转化【无懈可击】、延时锦囊与视为牌；义从不含视为牌。
  - 义从的数值按“该项每执行一次 +1”累计，因此第三项（摸至 C 张）在一局后段会涨到十几张，这是原文「以上数值+1」的直接结果，未加封顶。
- **验证命令**：`npx tsc -b --pretty false` 退出码 0；`_checks-brawl34.ts` 42 条全通过；`npm run selfplay:bug -- --from=2600 --count=40 --generals=yuanshao,gongsunzan,yuanshu` 完成 40 / 卡死 0 / 异常 0 / 超时 0 / 崩溃 0 / 协议 0 / 拒绝 0；`npm run check` 全量本轮跑到 [95/100] 为止 **1–94 片全绿**（含 `_checks-brawl34` / `_position` / `_archetypes`），唯一红在 `checks/repo/_images-check.ts` 的「原画目录只保留 webp」——`public/generals/xiangchong.jpg` 既没进 `generals.ts` 也没进 `generalImages.ts`，是并行批次刚丢下、尚未登记的原图；95 之后的 `_doc-links` 等片单独复跑通过。
- **顺手处理**：`checks/engine/_checks-core.ts` 矜谨那两条断言里 `pendingCtx(jjAsk).jinjinX` 连读两次，strict 下第二次的 `typeof === 'number'` 收窄丢失（并行批次改完后的类型报错），取值提前到 check 之前收口；`tsc` 才回到 0。
- **未做**：爬塔敌将表未登记这三名武将；三名武将的 3v3 / 斗地主座位与平衡未评估。


### 2026-12-07 F-202 乱斗池第十四批：族荀淑 / 族荀灌 / 荀粲 / 刘兰芝 + 张翼、步骘改版（P2，已实现）

- **依据**：作者给定的技能原文，逐字写入 `generals.ts` 的 `description`。族荀淑 3 血群男（神君 / 八龙 / 蹈节）、族荀灌 3 血群女（遁迹 / 云影 / 蹈节）、荀粲 3 血魏男（灼然）、刘兰芝 3 血群女（相赴 / 一心）；张翼把「执义 / 疑义」整组替换为「暮锐 / 鏖刃」；步骘按新文本重写「弘德 / 定叛」。技能 id：`xunshu_zu_shenjun` / `xunshu_zu_balong` / `xunshu_zu_daojie`、`xunguan_zu_dunji` / `xunguan_zu_yunying` / `xunguan_zu_daojie`、`xuncan_zhuoran`、`liulanzhi_xiangfu` / `liulanzhi_yixin`、`zhangyi_murui` / `zhangyi_aoren`、`buzhi_hongde` / `buzhi_dingpan`（沿用旧 id）。
- **实现**：
  - `client/src/engine/game-actions/brawl32-skills.ts`（新建）：族荀淑 神君 / 八龙、族荀灌 遁迹 / 云影。神君用 `registerCardUsedHook` 抓任意角色使用【杀】或普通锦囊，展示荀淑手里同名牌并记入 `shenjunCards` / `shenjunNames`；转化在荀淑自己的出牌阶段发动（`SKILL_PICK_CARD` 选目标牌 → 面板选牌名 → 杀走虚拟杀、锦囊走 `executeVirtualTrick`）。八龙走 `registerHpChangeHook`，按 `balongTurn` 每回合一次，锦囊数严格多于基本与装备时把手牌摸至存活角色数。遁迹每回合首个黑色实体牌后由荀灌选目标，目标用 `SKILL_PICK_CARD` 拿一张手牌换走此牌，双向记 `dunjiTargetIdx` / `dunjiOwnerIdx`。云影在结束阶段读上次遁迹目标的 `yunyingHpTurn` / `yunyingHandLossTurn`：扣减过体力→黑色手牌当无距离【杀】；失去过手牌→摸至本回合进弃牌堆的黑色牌数（≤5）。
  - `client/src/engine/game-actions/brawl33-skills.ts`（新建）：荀粲 灼然（阶段内无使用 / 获得→场上一张牌当【洞烛先机】；体力满→半数手牌当【桃园结义】；手牌等于上限→半数手牌当【出其不意】）、刘兰芝 相赴 / 一心。相赴按「手牌多的一方向少的一方给一张、相等互换」结算，按 d→d' 判 杀 / 酒 / 闪 / 桃，每轮每项一次（`xiangfuRound` / `xiangfuUsed`）；一心把 `liulanzhi_xiangfu` 写进目标 `acquiredSkills`，换人时从旧目标移除。
  - `client/src/engine/game-actions/zhangyi-skills.ts`（新建）：暮锐三个时机分别接在 `turn-manager`（每轮开始）、`turn-end-phase`（`turnDeathCount > 0`）、`turn-start-phase`（准备阶段开头）；确认后用 `SKILL_PICK_CARD` 选牌、需要的再 `SKILL_CHOOSE_TARGET`，最后走 `dispatchCardUse`，伤害钩子按 `muruiCardId` 比对，摸 2 张并删（`muruiDeleted`）。鏖刃在基本牌进弃牌堆后询问收回，X = `muruiDeleted.length`，每轮次数记 `aorenRound` / `aorenCount`；X 为 0 时不询问。
  - `client/src/engine/game-actions/brawl15-skills.ts`：步骘 弘德改为「先问摸一张 / 弃一张、再选目标角色」（`hongde_draw` / `hongde_discard`）；定叛上限改成 `usedCardCategories` 去重后的长度（0 次时拒绝发动），选项 1「弃置其两张牌」改为手牌优先、手牌不足吃装备区（原实现第二次 `removeCardFromHandOrEquip` 会失败，实际只弃一张），选项 2 收回装备区所有牌后造成 1 点伤害。
  - `shared/src/types/general.ts`：`GeneralBrawlMarks` 末尾新增 19 个状态位（`shenjunCards` / `shenjunNames` / `balongTurn` / `dunjiTurn` / `dunjiTargetIdx` / `dunjiOwnerIdx` / `yunyingHpTurn` / `yunyingHandLossTurn` / `zhuoranPhase` / `xiangfuRound` / `xiangfuUsed` / `yixinTargetIdx` / `muruiDeleted` / `muruiAsked` / `muruiCardId` / `muruiSlot` / `muruiDamaged` / `aorenRound` / `aorenCount`）。
  - 接线：`skill-packages.ts`（三个新包登记 + 依赖注入）、`index.ts`（三条侧效应 import）、`turn-end-phase.ts`（`maybeYunyingEnd` / `maybeMuruiDeathTurnEnd`）、`turn-start-phase.ts`、`turn-manager.ts`。
  - AI：`local-ai.ts` 的 `SKILL_SCORE` 加 9 条、`COMMANDER_FIT` 加 `xunshu_zu` / `xuncan` / `liulanzhi`；`ai-skill-option.ts` 的蹈节 id 串扩到六个族荀 id，删掉两处执义分支；`options.ts` 第二张技能选项表补 `xunshu_zu_daojie` / `xunguan_zu_daojie`（第一张表保持原四条，避免重复键）。
  - AI 主动报价（补做）：`local-ai-play.ts` 增神君 / 灼然 / 相赴三条报价；`ai-skill-option.ts` 增神君折牌、灼然选项、暮锐确认三条分支；`ai-respond-targets.ts` 增神君 / 灼然 / 暮锐 / 相赴（含相赴的杀）目标与暮锐选牌。报价门槛与选项评分共用 `ai-quote-rules.ts`，避免「报价→放弃」空转，见 F-203。
  - 族荀灌按作者口径改为 3 血：`generals.ts`、`docs/武将标签/generals-tags.xlsx` 的 r393（C/D 两列 4→3）、`npm run tags:gen`、`_checks-brawl33.ts` 的登记断言同步。
  - 流派 / 定位：`general-archetypes.ts`（族荀淑 牌差/多摸牌、族荀灌 菜刀/多刀、荀粲 辅助/特殊辅助、刘兰芝 辅助/特殊辅助）、`general-meta.ts`、`position-roles.ts`；`_archetypes-check.ts` 基线 399 条、牌差 91 / 菜刀 76 / 辅助 70 / 控制 64、指纹 `18809c24`。
  - 标签：`docs/武将标签/generals-tags.xlsx` 追加 r392–395（3-1额外摸牌 3血 / 4-2多刀 3血 / 2-4特殊辅助 3血 / 2-4特殊辅助 3血），`npm run tags:gen` 后 `general-tags.ts` 345 名。
  - 原画：`client/public/generals/{xunguan_zu,xuncan,liulanzhi}.webp` + `generalImages.ts` 三条映射（第 414–416 行）。
  - `client/checks/engine/_checks-brawl33.ts`（新建，约 35 条断言，覆盖四将登记与池归属、神君记录 / 转化、八龙摸至存活数、遁迹双向换牌、云影按黑牌数摸、灼然桃园结义、相赴闪 + 一心迁移、张翼暮锐询问 / 伤害删项 / 鏖刃收回与 X=0 不询问、弘德二选一、定叛上限 0 拒绝与类别数 1 可发动），`checks-manifest.json` 登记为第十四批；`_checks-skills-2b.ts` 删除两个执义断言块，`_checks-brawl15.ts` 按新口径改写。
- **文本差异（逐条落地口径，均已在各文件头写明）**：
  - 神君：原文「本阶段结束时」可用，实现改在荀淑自己的出牌阶段（引擎没有跨阶段挂起选牌面板）；记录跟随牌 id，牌离开手牌后记录保留但不再参与转化。
  - 八龙：「锦囊牌为唯一最多的类别」按严格多于基本与装备判定，平手不触发。
  - 蹈节：复用既有族荀家族的「失去 1 点体力 / 失去一个锁定技 → 令同族角色获得此牌」实现，未新增分支。
  - 灼然：只落地当前牌池能结算的三项；【无懈可击】需要正在结算的锦囊窗口、【借刀杀人】无合法目标、【远交近攻】不在本作牌表，「结算后交换之」原文未定义交换双方，四项未落地。
  - 相赴：「向对方调整一张」按多给少 / 相等互换代选价值最低的牌；差值 d 为「你手牌 − 对方手牌」，|d|=2 判【酒】、|d|=1 判【闪】、d=0 判【桃】、其余判【杀】；【闪】没有响应窗口，只写日志。
  - 暮锐：「使用一张牌」直接进入正常用牌流程（基本 / 锦囊 / 装备都可用），删项只在该牌造成伤害时发生。
  - 定叛：选项 1 的「两张」按手牌优先、不足吃装备区；X 取本回合使用过的类别数，与原文「出牌阶段限 X 次」一致。
  - 弘德：先选摸牌 / 弃牌再选目标，目标可以是自己。
- **事故与恢复**：用 PowerShell `-replace` 改 `ai-skill-option.ts` 时模式以 `||` 开头形成空分支正则，把文件写成 6.8MB 垃圾；`git show HEAD:` 取回旧版（72633 字节）后重做，删两处执义分支、扩蹈节 id 串，并按 `_checks-ai-b` 的断言重写秉正 / 周旋 / 荐言 / 莽伏四段分支（`dongyun_bingzheng` 目标手牌多于体力选 `discard`；`chendeng_zhouxuan_record` 有【杀】记 `dodge`、有【桃】记 `attack`、否则 `trick`；`xushu_jianyan_kind` 用 `staticKeepValue` 在牌堆里找第一张符合取最大；`chengong_sp_mangfu` 发动者为敌方时给牌，体力 ≥3 取 `take2` 否则 `take1`）。教训：改大文件用 Edit 工具，不用 `-replace` 拼正则。
- **验证命令**：`npm run check` 全量 100 项通过（471.0 秒，日志 `client/.batch/check-batch13.log`）；`npm run check:selfplay:fast` games=20 warmWins=10 coolWins=10 failures=0 maxSteps=548 rejected=0；`npm run check:regression` 退出码 0；`node scripts/run-engine-checks.mjs checks/engine/_checks-brawl33.ts` 全绿；`checks/engine/_checks-brawl15`、`_checks-skills-2b`、`_checks-ai-b`、`_archetypes-check`、`checks/repo/_images-check` 单跑全绿。
- **顺手处理**：`public/generals/` 里的非 webp 残留（`xunguan_zu.png`、`xuncan.jpg`、`liulanzhi.png`，以及并行批次的 `lusu_sp.png` / `wukuang.jpg`）移到 `client/.batch/`，未删除原文件；`brawl15-skills.ts`、`brawl32/33-skills.ts`、`zhangyi-skills.ts` 的文件头批次号与口径说明改成与本批一致。
- **未做**：族荀淑没有原画（`public/generals/xunshu_zu.webp` 与 `generalImages.ts` 映射都缺，`_images-check` 不强制全池有图）；本批新主动技（神君转化 / 灼然 / 相赴 / 暮锐确认）没写 `local-ai-play.ts` 报价，AI 走 `decideUnregisteredSkill` 兜底，自对弈里基本不主动使用；`position-roles.ts` 里「张翼（执义…）」的注释与 `yiyiTurn` 等执义遗留字段未清理（不影响编译）。

### 2026-12-07 F-203 乱斗池第十四批第一组：吴匡 / 势诸葛亮 / 向宠（P2，已实现）

- **依据**：作者给定的九名武将里的前三名，技能原文逐字写入 `generals.ts` 的 `description`。吴匡 4 血群男（联诛）、势诸葛亮 3 血蜀男（空城 / 远虑）、向宠 4 血蜀男（维律 / 同裳）。技能 id：`wukuang_lianzhu`、`zhugeliang_shi_kongcheng` / `zhugeliang_shi_yuanlv`、`xiangchong_weilv` / `xiangchong_tongshang`。命名按作者拍板：仓库已有 `zhugeliang_sp`（并驱 / 燔心），新版 SP 诸葛亮定名 **势诸葛亮**（id `zhugeliang_shi`），与原文案里的「SP诸葛亮」指同一名武将。
- **实现**：
  - `client/src/engine/game-actions/brawl35-skills.ts`（新建）：联诛弹 1/3/5 三选一，按目标张数弃或摸，记 `wukuangTurn` 与「最中间的牌」`wukuangMiddleId`；本回合再发动直接拒绝。`card-play.ts` 两处补丁：目标循环跳过这张牌的距离校验、`attackUsedThisTurn` 不因它递增。
  - 空城走 `registerCardUseInterceptHook` 接管伤害类牌（杀类基本牌 + 决斗 / 南蛮 / 万箭 / 火攻）；先问势诸葛亮是否加伤，再问使用者「此牌无效 / 不无效」，②带 `__kongchengPlus` 重新 `dispatchCardUse`，伤害钩子 +1；【杀】被【闪】抵消时用 `registerSlashDodgedHook` 结算「使用者失去 1 点体力」。
  - 远虑由 `turn-finish.ts` 调 `maybeYuanlvTurnEnd(state)`：本回合未受伤（`yuanlvDamagedTurn`）时，从 `state.turnDiscardBaseline` 的增量弃牌里取一张，牌名本轮未取过（`yuanlvNames` / `yuanlvRound`）就自动获得。
  - 维律弹装备栏四选一（排除 `abolishedSlots`）再选人；从牌堆取第一张同槽位装备交给目标并回复 1 点体力，找不到只废栏。同裳由 `turn-start-phase.ts` 调 `maybeTongshangRoundStart(state)`，每轮首个回合自动指定一名其他角色为伙伴；`game-state.ts` 的 `getAttackRange` 里双方武器范围取大者、坐骑距离修正取并集。
  - `shared/src/types/general.ts` 新增 `wukuangTurn` / `wukuangUsed` / `wukuangMiddleId` / `kongchengCardId` / `kongchengUserId` / `kongchengHit` / `yuanlvNames` / `yuanlvRound` / `yuanlvDamagedTurn` / `tongshangPartner` / `tongshangRound`；`shared/src/types/state.ts` 新增 `turnDiscardBaseline`（每回合开始由 `turn-start-phase.ts` 写快照）。
  - 接入：`index.ts` 侧效应 import、`skill-packages.ts` 四处登记（import / 名单 / 交叉类型 / `initBrawl35Skills(deps)`）；`generals.ts` 追加三名并进 `BRAWL_POOL_IDS`。
  - 配套：`general-archetypes.ts`（控制/影响手牌、控制/特殊控制、辅助/特殊辅助）、`general-meta.ts`、`position-roles.ts`；`local-ai.ts` 的 `SKILL_SCORE` 五条 + `COMMANDER_FIT` 的 `xiangchong`；`docs/武将标签/generals-tags.xlsx` 追加三行（含 13 列位置分缓存），`npm run tags:gen` 生成 348 名；`public/generals/{wukuang,zhugeliang_shi,xiangchong}.webp` + `generalImages.ts` 三条映射。
  - 检查：`client/checks/engine/_checks-brawl35.ts`（新建，26 条断言）+ `checks-manifest.json` 登记。
- **文本差异**：
  - 空城「若你未因此受到伤害」只覆盖【杀】被【闪】抵消这一条路径；防具、改判等其它免伤不追扣。
  - 远虑「你可以获得」落地为自动取本回合弃牌堆里最靠前、牌名未取过的一张，不在回合收尾插询问。
  - 同裳只共享武器攻击范围与坐骑距离，防具效果（八卦阵 / 藤甲等）与「发动对方装备的效果时可以摸一张牌」未落地。
  - 联诛「本回合无法调整手牌」按「本回合只能成功调整一次」实现；三选一里选过的数值本阶段不再列出。
- **事故与修复（循环导入）**：`brawl35-skills.ts` 起初 `import { askPickCard } from './responses/shared'`，使 `game-actions/index.ts` → 新技能包 → `responses/shared` → `responses/index` 形成初始化环，batch 入口报 `registerResponseTables: Cannot convert undefined or null to object`（40 局全部 protocol 失败，seed 2001 也能复现，与具体武将无关）。改为从 `SKILL_PACKAGE_DEPS` 注入 `askPickCard`，技能包不再直接 import 响应模块，环解开；`npm run repro -- --seed=2001` 恢复正常。
- **验证命令**：`npx tsc -b --pretty false` 只剩并行批次的 `checks/engine/_checks-core.ts(1531)` `shanzhuanTargetIndex` 报错；`_checks-brawl35.ts` 26 条全通过；`npm run selfplay:bug -- --from=2700 --count=40 --generals=wukuang,zhugeliang_shi,xiangchong` 完成 40 / 卡死 0 / 异常 0 / 超时 0 / 崩溃 0 / 协议 0，7 次拒绝全部来自并行批次的【定叛】（seed 2730，步骘改版），与本批三名无关；`npm run check -- archetypes` / `npm run check -- ai-b` 通过，`check-brawl35-2.log` 里流派基线已同步为 402 条、辅助 71 / 控制 66、指纹 `42fd0695`。
- **未做 / 并行批次接管**：九名里的后六名（SP鲁肃 / SP钟繇 / SP司马懿 / 王必 / 费诗 / 徐母）本轮未实现；`public/generals/` 已出现并行批次的 `feishi.jpg`、`lusu_sp.png`、`simayi_sp.png`、`wangbi.png`、`xumu.png`、`zhongyao_sp.png` 六张非 webp 原图，`_images-check` 因此仍红，交给对应批次转 webp 并登记。

### 2026-12-07 F-203 卡死：AI「报价 → 面板放弃」把出牌阶段卡在空转（P1，已修复）

- **现象**：欢乐成双单局 `_pair-calib-game --seed=7001 --lineup=xunshu_zu,xunguan_zu,xuncan,liulanzhi` 跑满 `--max-steps=60000`（rounds=1、decisions≈90000），`final.pending=skill_activate_confirm@2`（荀粲）、`context.skillId=xuncan_zhuoran_use`，选项只有 `zhuoran_peach` / `zhuoran_chuyi` / `decline`；换 seed=7003 则是相赴在同一张【♦5 贯石斧】上来回换、日志反复打印「手牌差由0变为0，对应【桃】本轮已发动过」。
- **根因**：`handleUseSkill` 只要技能 handler 没报错就算一次成功动作。旧报价条件与 `ai-skill-option` 的选项评分不是同一套：灼然在「体力满但无人带伤」时也报价，选项分支算成负收益 → 放弃；相赴的目标固定挑手牌最多的人，手牌相等时落【桃】，【桃】已用过 → 只交换、不消耗项。两种都是「局面不变但 aiAct 返回 true」，出牌阶段永远结束不了。
- **修复**：
  - 新建 `client/src/engine/ai-quote-rules.ts`：`zhuoranScores` / `zhuoranQuoteScore`（报价与选项共用同一公式）、`xiangfuItemOf` / `xiangfuItemWanted`（差值→项、哪项值得）。
  - `local-ai-play.ts`：神君只在手里 1~2 张“神君”牌且记录里有强牌时报价；灼然用 `zhuoranQuoteScore(...) > 0` 作报价门槛；相赴只在「预测项未用过且是【杀】/【酒】/带伤时的【桃】」时报。
  - `ai-skill-option.ts`：灼然分支改用 `zhuoranScores` + `getHandLimit`，与报价同口径；暮锐按「带伤有【桃】/有【杀】/白嫖锦囊/空装备位」决定是否发动。
  - `ai-respond-targets.ts`：相赴先挑「这次能换到未用过的有用基本牌」的男性，挑不到才退「他给我牌」，不再固定选手牌最多的人；同一批补上神君 / 灼然 / 暮锐的目标（最低血敌人）与暮锐的选牌优先级。
- **断言**（`checks/engine/_checks-brawl33.ts` 新增 8 条，修复前 4 条会红）：灼然无人带伤时报价 ≤ 0 且选项分支必须 `decline`；有带伤队友时两者都为正；相赴挑「差值 3 → 未用过的【杀】」的男性而不是手牌相等的；【闪】与已用【桃】不计收益；神君记录【无中生有】会折牌；暮锐带伤有【桃】会发动。
- **验证命令**：`npx tsc -b --force`（本次改动文件无错误；剩余 `checks/engine/_checks-core.ts` 的 `shanzhuanTargetIndex` 报错属并行批次，非本批）；`node scripts/run-engine-checks.mjs checks/engine/_checks-brawl33.ts` 全绿；`_checks-ai-b` / `_checks-brawl15` / `_checks-skill-asks` / `_archetypes-check` 单跑全绿；`--seed=7001` 修复后 184 步 `ok`、`--seed=7003` 136 步 `ok`；`npm run check:selfplay:fast` 20 局 failures=0、rejected=0、maxSteps=509。

### 2026-12-07 F-204 乱斗池第十四批第二组：SP钟繇（P2，已实现）

- **依据**：作者给定九名武将里的 SP钟繇，技能原文逐字写入 `generals.ts` 的 `description`。3 血魏男（活墨 / 佐定 / 挥毫），技能 id：`zhongyao_sp_huomo` / `zhongyao_sp_zuoding` / `zhongyao_sp_huihao`；仓库已有基础包 `zhongyao_huomo` / `zhongyao_zuoding`，SP 版按新文本独立实现。
- **实现**：
  - `client/src/engine/game-actions/brawl36-skills.ts`（新建）。活墨：挑一张黑色手牌 → 扣到牌堆顶 → 弹面板选【杀】/【桃】/【酒】→ 走 `handleBasicCard` 结算 → 实体牌从弃牌堆取回、放回牌堆顶 → 从牌堆底摸一张；每回合一次记 `huomoSpTurn`。【杀】的目标由 `slashTargetIndices` 提供。
  - 佐定：用牌拦截钩子拦「黑桃实体牌指定目标」，问 SP钟繇；发动后第一个目标摸一张并亮出——黑色 ⇒ 摘掉该目标后用同一张牌带 `__zuodingResume` 重新 `dispatchCardUse`（只剩它一个就整张作废进弃牌堆）；红色 ⇒ 弹 `askPickCard` 让 SP钟繇 弃一张。
  - 挥毫：用牌钩子把牌名记进 `zhongyaoSpUsed`；佐定结算后若 `HUIHAO_REQUIRED`（4 张基本牌 + 黑桃/梅花实体的普通锦囊）齐备，令 `huomoSpTurn` 归零（重置活墨）。
  - 接入：`generals.ts` 三名之后追加条目并把 `zhongyao_sp` 写进 `BRAWL_POOL_IDS`；`skill-packages.ts` 四处登记；`game-actions/index.ts` 侧效应 import；`shared/src/types/general.ts` 新增 `huomoSpTurn` / `zhongyaoSpUsed`。
  - 配套：`general-archetypes.ts`（辅助/特殊辅助）、`general-meta.ts`、`position-roles.ts`、`local-ai.ts`（`SKILL_SCORE` 三条 + `COMMANDER_FIT`）、`docs/武将标签/generals-tags.xlsx` 追加一行（含 13 列位置分缓存，`npm run tags:gen` 后 349 名）、`public/generals/zhongyao_sp.webp`（并行批次的 png 转 webp 后删除原图）+ `generalImages.ts`。
  - 检查：`client/checks/engine/_checks-brawl36.ts`（新建，19 条断言）+ `checks-manifest.json` 登记；`_archetypes-check` 基线同步 403 条、辅助 72、指纹 `eff48a2f`。
- **文本差异**：
  - 活墨只开放「同花色基本牌」（杀/桃/酒）；「仅存在黑色实体的普通锦囊牌」这一半未开放（决斗/过河/顺手/借刀要逐个接目标筛选，南蛮/万箭是全桌结算，询问深度不同），牌名清单已写在 `HUMO_SP_TRICKS` 留档。
  - 「然后从牌堆底摸一张牌」在发起用牌后立刻结算，不等【杀】/【桃】的响应窗口收完。
  - 佐定多目标牌只处理第一个目标（逐目标询问会把一次用牌拉成 N 段长面板）。
- **踩坑**：
  - 检查片席位：`buildMatch(first, second)` 里 **first 落在 3–5 号位**，与旧笔记相反的写法导致三名断言对着错的人取状态。
  - `askPickCard` 内部是 `context: { skillId, ..., ...opts.extra }`——把整段 ctx 当 extra 传会把 skillId 覆盖回上一段（弃牌询问被当成佐定本身），必须只传显式字段。
  - 活墨的实体牌在 virtual【桃】结算后不进弃牌堆，取回逻辑必须无条件把扣置牌放回牌堆顶，不能只从弃牌堆里捞。
- **验证命令**：`npx tsc -b --pretty false` 只剩并行批次的 `_checks-core.ts(1531)`；`_checks-brawl36.ts` 19 条全通过；`npm run check -- archetypes` / `-- brawl36` 通过；`npm run selfplay:bug -- --from=2750 --count=20 --generals=zhongyao_sp,wukuang,xiangchong` 20 局里 19 局正常，唯一超时 seed=2762 挂在【相赴】（刘兰芝，并行批次）两名 AI 之间来回换牌的死循环，与本批无关。
- **未做**：后五名（SP鲁肃 / SP司马懿 / 王必 / 费诗 / 徐母）未实现；SP钟繇的 AI 主动使用依赖 `SKILL_SCORE` 报价，尚未写 `local-ai-play.ts` 的选牌倾向，自对弈里活墨可能选到用不出去的牌名后空过。
- **补充验证**：全量 `npm run check` 101/102 通过，唯一失败是 `_variant-check` 的 `zhouyu_jie_fanjian` 文本对账快照漂移（并行批次的【反间】文本改动，非本批）；`--seed=7006/7007` 单局均 `ok`（107 / 145 步）。



### 2026-12-07 F-207 乱斗池第十四批第三组：SP鲁肃（P3，已实现）

- **依据**：作者给定九名武将里的 SP鲁肃，技能原文逐字写入 `generals.ts` 的 `description`。3 血吴男（赈济 / 盟谟），技能 id：`lusu_sp_zhenji` / `lusu_sp_mengmo`。
- **实现**：
  - `client/src/engine/game-actions/brawl37-skills.ts`（新建）。赈济：摸牌阶段开始时询问，发动则跳过摸牌，`executeVirtualTrick` 视为使用【五谷丰登】给全场，再排一条「获得本回合置入弃牌堆的牌」确认（以 `state.turnDiscardBaseline` 为快照，只收本回合新增的弃牌）；结束后接 `finishDrawPhaseTail`。不发动则 `drawForGeneral` 补摸两张再走同一尾巴。
  - 盟谟：出牌阶段主动技。选一名手牌数不多于自己的其他角色，先 `askPickCard` 弃到等量（`extra.mengmoTargetIndex` 记住目标），再交换双方手牌数组与装备区对象；手牌已等量则直接交换。
  - 接入：`generals.ts` 追加条目并把 `lusu_sp` 写进 `BRAWL_POOL_IDS`；`turn-phase-flow.ts` 摸牌阶段入口插 `maybeZhenji` 分支；`skill-packages.ts` 四处登记（`SkillPackageDeps` 交叉类型含 `drawForGeneral`）；`game-actions/index.ts` 侧效应 import 并向 `SKILL_PACKAGE_DEPS` 补 `drawForGeneral`。
  - 配套：`general-archetypes.ts`（辅助/特殊辅助）、`general-meta.ts`、`position-roles.ts`、`local-ai.ts`（`SKILL_SCORE` 两条 + `COMMANDER_FIT`）、`generalImages.ts`、`public/generals/lusu_sp.webp`（并行批次的 png 转 webp 后删原图）、`docs/武将标签/generals-tags.xlsx` 追加一行（13 列位置分缓存 + 平均分，`npm run tags:gen` 后 350 名）。
  - 检查：`client/checks/engine/_checks-brawl37.ts`（新建，18 条断言）登记进 `checks-manifest.json`；`_archetypes-check` 基线同步 404 条、辅助 73、指纹 `7c8d2fbd`。
- **文本差异**：
  - 盟谟的「视为使用一张【无懈可击】」未落地：出牌阶段没有稳定的无懈窗口可挂，本批只做「弃至等量 + 交换区域内牌」；交换范围为手牌与装备区，判定区不动。
  - 赈济不发动时走 `drawForGeneral` 直接补两张，未经 `drawForTurn` 的摸牌阶段修正（星卜/战神/雅俊等加牌与 `applyDrawPhaseHooks` 不叠加）；SP鲁肃自身没有摸牌阶段末技能，因此跳过的只是通用询问链。
  - 交换的牌不做「获得」事件（不触发腹鳞/清俭等获得牌钩子），只交换持有位置。
- **踩坑**：
  - `drawForGeneral` 只返回摸到的牌，**不** push 进手牌（旧笔记写反了），直接调用会「牌从牌堆消失但手牌为空」，必须自己 `general.hand.push(...drawn)`。
  - `askPickCard` 的 `candidateCardIds` 只在显式传入时才有，`mode: 'discard'` 不会自动带候选，弃牌合法性靠后续响应校验；检查片断言不能按「候选数=手牌数」写。
  - `executeVirtualTrick` 的五谷选牌询问是逐目标排队，赈济的「获得弃牌堆牌」确认必须在它之后 push，否则会插到选牌中间。
- **验证命令**：`npx tsc -b --pretty false` 通过（并行批次此前的 `_checks-core.ts` 报错已被对线修掉）；`node scripts/run-engine-checks.mjs checks/engine/_checks-brawl37.ts` 18 条全通过；`npm run check -- archetypes` / `-- brawl37` 通过；`npm run selfplay:bug -- --from=4000 --count=20 --generals=lusu_sp,wukuang,zhongyao_sp` 20 局完成、0 卡死 / 0 异常 / 0 超时 / 0 崩溃 / 0 协议、拒绝 0 次。
- **未做**：后四名（SP司马懿 / 王必 / 费诗 / 徐母）未实现；SP鲁肃未写 `local-ai-play.ts` 的选牌倾向，AI 主动发动盟谟时按报价选目标，弃哪些牌走默认低价值牌。

### 2026-12-07 F-208 乱斗池第十五批 A：SP孙权 / SP吕蒙（P2，已实现）

- **依据**：作者本轮九名武将里的 SP孙权（制衡）与 SP吕蒙（克己 / 博图 / 揭江）。文本逐字写入 `generals.ts`：
  - SP孙权 4 血吴男，`sunquan_sp_zhiheng`；SP吕蒙 4 血吴男，`lvmeng_sp_keji` / `lvmeng_sp_botu` / `lvmeng_sp_jiejiang`（限定技）。
- **实现**：
  - `client/src/engine/game-actions/brawl38-skills.ts`（新建）。
  - 制衡：出牌阶段两项各限一次。「弃」由引擎代选价值最低的若干张并写入本回合弃牌堆，「摸」走 `drawForGeneral` 后手动 `general.hand.push`；目标值 N 取 `state.discard.filter(c => c.discardTurn === state.turnSerial).length`，两项是否已用记 `spZhihengDown` / `spZhihengUp`，阶段键记 `spZhihengPhase`。
  - 克己：弃牌阶段入口（`turn-discard-phase.ts` 的 `maybeLvmengSpKeji`）询问；确认后弃 X 张（默认 1，揭江后 2）、摸 2 张并 `finishTurn`，等于把弃牌阶段换成摸牌阶段。出过【杀】时不触发。
  - 博图：回合结束（`turn-finish.ts` 的 `maybeLvmengSpBotu`）检查本回合四种花色；确认入口直接复用界吕蒙的 `lvmeng_jie_botu` 响应（`state.fangquanFor` 给额外回合），每轮上限默认 1、揭江后 2。
  - 揭江：限定技，减 1 点体力上限并压当前体力，`jiejiangBoost = 1` 供克己/博图读取。
  - 接入：`generals.ts` 追加两条并把 `sunquan_sp` / `lvmeng_sp` 写进 `BRAWL_POOL_IDS`；`skill-packages.ts` 模块清单 + `game-actions/index.ts` 侧效应 import；`general-archetypes.ts`、`general-meta.ts`、`position-roles.ts`、`local-ai.ts`（4 条 `SKILL_SCORE` + 2 条 `COMMANDER_FIT`）。
  - 检查：`client/checks/engine/_checks-brawl38.ts`（新建，16 条断言）登记进 `checks-manifest.json`；`_archetypes-check.ts` 基线同步 406 条、牌差 93、指纹 `8f350de1`；`_variant-text-data.ts` 由 `_variant-text-gen.ts` 重生成。
- **口径差异（写进文件头）**：
  - 制衡的「弃」初版由引擎挑价值最低的牌；按作者 2026-12-08 的口径改为**玩家点选**（`askPickCard` + `SKILL_PICK_CARD` 按 `data.cardIds` 校验张数后写入弃牌堆），检查片同步加了「选牌不足被拒」「点选的牌进弃牌堆」两条断言。
  - 克己「将此阶段改为摸牌阶段」落地为「摸 2 张后直接结束回合」，不再补出牌阶段。
  - 博图的「四种花色」按本回合新进弃牌堆的牌判断（`discardBaseline` 快照），与界吕蒙同口径。
- **踩坑**：
  - `drawForGeneral` 只返回牌、不写手牌（F-207 已记过一次，本次又踩），必须 `general.hand.push(...drawn)`。
  - 模块里 `import { finishTurn } from '../turn-finish'` 与 `turn-finish → brawl38` 形成环，会让所有检查片在加载期报 `registerResponseTables(undefined)`；改成从 `turn-discard-phase` 传参注入 `finishTurn` 后恢复。
  - `kejiSpUsedTurn === state.turnSerial` 在两者都为 `undefined` 时成立，会把首次发动误判为「本回合已发动」；须先 `typeof === 'number'` 再比较。
- **顺带**：`generals.ts` 中并行批次的 `simayi_sp_xuying` 用了不存在的 `SkillTrigger.ON_HEAL`（tsc 直接红），临时改为 `ON_HP_CHANGED` 以便整仓编译；若并行批次另有口径应以其为准。
- **验证命令**：`npx tsc -b --force` 通过；`node scripts/run-engine-checks.mjs checks/engine/_checks-brawl38.ts` 17 条全通过；`_archetypes-check` / `_checks-ai-b` / `_variant-check` / `_position-check` / `_skill-packages-check` 通过；全量 `npm run check` 见 `.batch/check-brawl38.log`。
- **未做**：本轮剩余七名（张嶷 / 马伦 / 王濬 / 界周瑜改版 / 界甘宁改版 / 谋马超改版 / 界华佗【普济】）尚未实现；SP孙权 / SP吕蒙未加 `generals-tags.xlsx` 行与原画映射。


### 2026-12-07 F-209 乱斗池第十四批第四组：SP司马懿（P4，已实现）

- **依据**：作者给定九名武将里的 SP司马懿（4 体力上限 / 2 体力），技能原文逐字写入 `generals.ts` 的 `description`。技能 id：`simayi_sp_xumou` / `simayi_sp_fuxiao` / `simayi_sp_xuying`；武将定义用 `startingHp: 2`。
- **实现**：
  - `client/src/engine/game-actions/brawl39-skills.ts`（新建；**brawl38 已被并行批次「第十五批 A（SP孙权 / SP吕蒙）」占用，本包顺延为 brawl39**）。
  - 蓄谋（规则）：蓄谋牌存 `general.xumouCards`；判定阶段入口经 `TurnJudgePhaseDeps.maybeXumouJudge`（由 turn-manager 注入）询问一次，可选「使用最后置入的那张（仅【杀】/【桃】/【酒】）」或「全部置入弃牌堆」；用完接 `startJudgePhase` 重入，靠 `xumouDoneTurn` 防止重复询问，`xumouUsedNames` 记同名限制。
  - 伏枭：`registerCardUseInterceptHook` 拦「其他角色用牌指定司马懿且正面朝上」，确认后 `flipGeneral` + 把司马懿从**原目标集合**里摘掉后带 `__fuxiaoResume` 重新 `dispatchCardUse`；只剩他就整张进弃牌堆。**拒绝分支也必须重新 dispatch**（拦截钩子已把原用牌停掉），这是初版自对弈 3/3 超时的根因。
  - 蓄逆②：`flipGeneral` 翻至正面的分支末尾调 `maybeXuyingFlipUp`——收下全部蓄谋牌 → 选一名判定区有牌的角色 → `runJudgePhase` 跑一次额外判定，期间给司马懿挂 `tempSkills: simayi_guicai`，到该回合结束在 `maybeFuxiaoTurnEnd` 里收回。
  - 回合结束：turn-finish 在 `maybeYuanlvTurnEnd` 之后调 `maybeFuxiaoTurnEnd`（背面朝上的司马懿回 1 点体力）。
  - 接入：`generals.ts` 条目 + `BRAWL_POOL_IDS`（`第十四批（4）` 段追加）；`turn-judge-phase.ts` 新增可选依赖与调用点；`turn-manager.ts` 注入；`turn-finish.ts` 调用；`respond-tail.ts` 翻面分支调用；`skill-packages.ts` 四处登记；`game-actions/index.ts` 侧效应 import；`shared/src/types/general.ts` 新增 `xumouCards` / `xumouDoneTurn` / `xumouUsedNames` / `xumouGrantGuicaiTurn`。
  - 配套：`general-archetypes.ts`（控制/影响手牌）、`general-meta.ts`、`position-roles.ts`、`local-ai.ts`（三条 `SKILL_SCORE` + `COMMANDER_FIT`）、`generalImages.ts`、`public/generals/simayi_sp.webp`（并行批次 png 转 webp 后删原图）、`docs/武将标签/generals-tags.xlsx` 追加一行（13 列位置分 + 平均分），`npm run tags:gen` 后 353 名。
  - 检查：`client/checks/engine/_checks-brawl39.ts`（新建，20 条断言）登记进 `checks-manifest.json`；`_archetypes-check` 基线同步 407 条、控制 67、指纹 `910df8b7`。
- **文本差异**：
  - 蓄谋不能逐张处理、也不能「使用」非基本牌的蓄谋牌（锦囊的目标筛选与无懈窗口没有通用入口），只能一次性选择用最后一张基本牌或全部弃掉；蓄谋牌不占 `judgeZone`，只能通过本模块接口移动（被弃置/获得/移动的文本口径只部分成立）。
  - 蓄逆①「回复体力时改为蓄谋牌堆顶两张」未落地：回复是同步结算（`runHealPreHooks` 只改数值、不能弹询问）。
  - 蓄逆②的「任意张」收成「全部」；鬼才只挂到本回合结束（文本是「此阶段内」）。
- **踩坑**：
  - 拦截钩子把原用牌**停掉**，拒绝分支不重新 dispatch 就会把这张牌彻底吞掉，自对弈表现为 3/3 超时、0 步。
  - `buildMatch` 夹具牌堆为空时，判定阶段收尾的摸牌会触发 `ensureDeck` 把弃牌堆洗回牌堆，检查片里断言「弃牌堆里有某张牌」前要先给 `s.deck` 垫牌。
  - `brawl38` 编号被并行批次抢先，新建技能包前先 `ls brawl*-skills.ts` 确认空号。
- **验证命令**：`npx tsc -b --pretty false` 通过；`_checks-brawl39.ts` 20 条全通过；`npm run check -- archetypes` 通过；`npm run selfplay:bug -- --from=4100 --count=3` 与 `--from=4103 --count=25`（`--generals=simayi_sp,lusu_sp,wukuang`）均 0 卡死 / 0 异常 / 0 超时 / 0 崩溃 / 0 协议、拒绝 0 次。
- **未做**：王必 / 费诗 / 徐母 未实现；蓄谋的「逐张处理、锦囊蓄谋牌」与蓄逆①待后续补；SP司马懿未写 `local-ai-play.ts` 的选牌倾向。
### 2026-12-07 F-210 乱斗池第十四批第六、七组：费诗（攒和/按祚）与徐母（嚣獚/舌耕/☆挑衅/☆严教）

- **依据**：作者给定九名武将里的费诗与徐母，技能原文逐字写入 `generals.ts` 的 `description`。技能 id：`feishi_zanhe` / `feishi_anzuo` / `xumu_xiaohuang` / `xumu_shegeng` / `tiaoxin`（已有）/ `xumu_yanjiao`。徐母的两条派生技按原文带「☆」前缀命名，挑衅复用引擎已有的 `tiaoxin`。
- **实现**：
  - `client/src/engine/game-actions/brawl41-skills.ts`（新建，费诗）。
  - 攒和：主动技，依次与「手牌数与当前相差 1 / 2 / 3」且**尚未交换过**的其他角色交换手牌（`feishiZanheBaseline` 记交换前手牌数）；凑满三次后视为使用一张基本牌——受伤优先【桃】、否则【杀】（沿用活墨那套「先塞进手牌、再 `handleBasicCard`」的写法）；三次交换后手牌数没有减少则记 `feishiZanheRound`，本技能本轮失效。
  - 按祚：限定技，选一名角色 `maxHp += 1` 并打上 `feishiAnzuo` 标记；①「失去所有手牌后回复 1 点体力」挂在 `registerCardLostHook`（`feishiAnzuoDrained` 保证一次）；②「回满体力后减 1 点体力上限」挂在 `registerHpChangeHook`（`feishiAnzuoFull` 保证一次）。限定技已用判定走 `general.usedLimitedSkills.includes(ANZUO)`——`isLimitedSkillSpent` 只服务述志，不适用。
  - `client/src/engine/game-actions/brawl42-skills.ts`（新建，徐母）。
  - 嚣獚：候选限定「其他、存活、手牌数 > 体力值」，选人后把引擎已有的 `SKILL_TIAOXIN_RESPONSE` 塞进响应队列（`tiaoxinUserIndex` = 徐母），并给下一次严教记 `xumuRevealExtra + 1`；`xiaohuangTurn` 记本回合已发动。
  - 舌耕：`registerDamageHook` 在徐母受伤时写 `shegengPendingTurn` / `shegengSourceIndex`；主动发动时排除伤害来源，选人后跑严教并比较获得张数，更多则 `xumuTiaoxinDiscard + 1`。
  - 严教：亮牌堆顶 `4 + xumuRevealExtra` 张，用 2^n 子集枚举找点数和相等的分组（有解则两组分别给徐母与目标，无解则全部进弃牌堆并 `handLimitPenalty + 1`）。
  - 接入：`generals.ts` 两条 + `BRAWL_POOL_IDS`（`第十四批` 段追加 `feishi` `xumu`）；`skill-packages.ts` 四处登记；`game-actions/index.ts` 侧效应 import；`shared/src/types/general.ts` 新增 `feishiZanheRound` / `feishiZanheBaseline` / `feishiAnzuo` / `feishiAnzuoDrained` / `feishiAnzuoFull` / `xiaohuangTurn` / `xumuRevealExtra` / `xumuTiaoxinDiscard` / `shegengPendingTurn` / `shegengSourceIndex` / `yanjiaoTurn`。
  - 配套：`general-archetypes.ts`（费诗 辅助/特殊辅助、徐母 控制/影响手牌）、`general-meta.ts`、`position-roles.ts`、`local-ai.ts`（`feishi_zanhe: 9` / `feishi_anzuo: 12` / `xumu_xiaohuang: 8` / `xumu_shegeng: 8` / `xumu_yanjiao: 10`，`COMMANDER_FIT` 两名 8）、`generalImages.ts`、`public/generals/{feishi,xumu}.webp`、`docs/武将标签/generals-tags.xlsx` 追加两行（13 列位置分 + 平均分）。
  - 检查：`client/checks/engine/_checks-brawl41.ts`（15 条）、`_checks-brawl42.ts`（15 条），都登记进 `checks-manifest.json`；`_archetypes-check` 基线同步 413 条、辅助 74、控制 69、指纹 `a94d2f9c`。
- **文本差异**：
  - 攒和：文本是「当你需要使用基本牌时」，引擎没有「需求基本牌」的通用询问入口，落成出牌阶段主动点技能；「依次」实现为按差值 1→2→3 各挑一个尚未交换过的角色，某一档没有合法角色就跳过（不补位）。
  - 嚣獚：「若其因此使用【杀】，下一次严教额外亮一张」——挑衅响应端没有回传给发起者的通道，落成「发动嚣獚即多亮一张」；「造成伤害后」的第二次发动窗口未做，只保留出牌阶段限一次。
  - 舌耕「获得的牌更多」按徐母本组张数与目标本组张数比较（两者本就等和等张，实际只在无解分支成立）。
  - 严教：文本「令该角色将这些牌分成点数之和相等的两组」需要对手分牌交互，引擎没有该入口，落成引擎自动等分（无解即全弃 + 手牌上限 -1）。
- **踩坑**：
  - `general.ts` 字段是逐条显式加的，`PowerShell -replace` 带换行的多行模式会把整段 XML/JSON 写坏，改工具文件要用 Edit 工具。
  - `askChooseTarget` 的 `skillId` 参数就是响应端的注册键，选人框和响应 handler 必须同用 ``${SKILL}_target``，否则永远等不到回包。
  - `isLimitedSkillSpent` 只判断「述志改写的限定技」，普通限定技要自己查 `usedLimitedSkills`。
- **验证命令**：`npx tsc -b --pretty false` 通过；`node scripts/run-engine-checks.mjs checks/engine/_checks-brawl41.ts --format=text` 15 条全通过；`checks/engine/_checks-brawl42.ts` 15 条全通过；`npm run check -- archetypes` 通过。
- **未做 / 阻塞**：`npm run tags:gen` 当前因并行批次的 `zhangyi_ni` / `malun` / `wangjun` 三名武将没有标签行而中止（非本批产物），`general-tags.ts` 仍是 354 名的旧版本；全量 `npm run check` 的 TowerDefense / brawl38 / brawl43 红灯属并行批次。自对弈在本批完成时代码树上出现「第 200 大回合仍未结束」的长局（用 `wangbi`、`zhongyao_sp` 等已完成武将复跑同种子同样复现），判定为并行批次引入的既有回归，与本批两将无关。


### 2026-12-08 F-219 乱斗池第十六批：SP徐晃（长驱）/ 李傕郭汜（凶算）/ 曹彰（将驰改版）

- **依据**：作者给定三名武将，技能原文逐字写入 `generals.ts` 的 `description`。技能 id：`xuhuang_sp_changqu` / `lijue_guosi_xiongsuan` / `caozhang_jiangchi`。曹彰按新版【将驰】重建定义（`caozhang`，界面版早已删除，这里是基础版）。
- **实现**（`client/src/engine/game-actions/brawl44-skills.ts`，新建；**brawl43 / brawl45 / brawl46 均已被并行批次占用，检查片也顺延为 `_checks-brawl47.ts`**）：
  - 长驱：`registerCardUsedHook` 在徐晃使用非虚拟牌结算后，挑「其他、存活、手牌数为偶数、手里有可外借的牌」的角色弹选人框（不限次数；`changquBusy` 防重入，队列里已有长驱询问时不叠框）；选完观看其手牌 → 选其中一张（`askPickCard`，候选含【杀】与普通锦囊，排除【闪】【桃】【酒】）→ 再选该角色的**上家或下家** → 把牌从原持有者手里取走、临时放进徐晃手牌，按这张牌**原本的类别**走 `handleTrickCard` / `handleBasicCard`（不折成【杀】），不合法则回滚并写日志。
  - 凶算：`maybeLijueXiongsuan` 准备阶段入口（`turn-start-phase` 里排在指逆之后），先过 `xiongsuanWorth` 价值判断（有角色用过限定技，或有敌人 hp≤1，否则不提出）；结算 = 摸三张 → 手里有【杀】且 `slashTargetsInRange` 非空时问「可以使用一张【杀】」（`XIONGSUAN_SLASH`）→ 再问「1 点伤害 + 重置」的目标（`XIONGSUAN_DAMAGE`）→ `dealDamage` 1 点 + 从目标 `usedLimitedSkills` 移出第一条 → `continueFromPrepPhase`。
  - 将驰：`maybeCaozhangJiangchi` 准备阶段入口，**两次选人**（第一名可含自己，第二名排除第一名）→ 两人都打上 `caozhangJiangchiTurn` = 本回合号；若含自己，推 `SKILL_ACTIVATE_CONFIRM` 带 `options: [摸三张牌 / 使用一张【杀】]`（手里没【杀】或范围内无目标时只给摸三张）→ `registerSkillOption(JIANGCHI_MODE)` 结算：选「杀」再走 `${JIANGCHI}_slash` 选目标，然后 `handleBasicCard` 后接回准备阶段；选「摸三张」直接摸三张。翻面钩子改成**该角色每使用一张基本牌就 `flipGeneral` 一次**（翻两次正好翻回来），不再清标记。
  - 接入：`generals.ts` 三条 + `BRAWL_POOL_IDS`（`第十六批（3）` 段）；`turn-start-phase.ts` 两个入口调用；`skill-packages.ts` 四处登记（**补上 `SkillPackageDeps` 里漏掉的 `& Parameters<typeof initBrawl44Skills>[0]`**）；`game-actions/index.ts` 侧效应 import；`shared/src/types/general.ts` 新增 `changquTurn` / `changquBusy` / `caozhangJiangchiTurn`。
  - 引擎侧小改：`SKILL_PACKAGE_DEPS` 增 `slashTargetsInRange`（`card-play` 再导出 `card-play-tail` 的同名函数），供「使用一张【杀】」按真实攻击范围出候选；`card-play-tail` 的 `noteSlashTargetResolved` 在所有目标结算完毕后补一次 `runCardUsedHooks`——`handleSlashUse` 不走 `dispatchCardUse` 的收尾，此前「使用【杀】」不会触发任何 `card-used` 钩子（长驱、将驰都依赖它）。
  - AI：`ai-skill-option.ts` 增 `caozhang_jiangchi_mode` 分支——手里还有第二张基本牌时选【杀】（准备阶段翻一次、出牌阶段再用一张翻回来），只剩这一张就摸三张，避免把自己翻在背面过夜。
  - 配套：`general-archetypes.ts`（SP徐晃 控制/影响手牌、李傕郭汜 直伤/技能直伤、曹彰 控制/特殊控制）、`general-meta.ts`、`position-roles.ts`（李傕郭汜取 `burst`，`damage` 不是 `PositionRole`）、`local-ai.ts`（三条 `SKILL_SCORE` + `COMMANDER_FIT`）、`docs/武将标签/generals-tags.xlsx` 追加三行（13 列位置分 + 平均分），`npm run tags:gen` 后 362 名。
  - 检查：`client/checks/engine/_checks-brawl47.ts`（27 条断言，seed 4701–4707，含「使用【杀】后长驱仍触发」一条）登记进 `checks-manifest.json`；`_archetypes-check` 基线同步 416 条、直伤 43、控制 71、指纹 `a2ca6c1a`。
- **文本差异**（已按作者 2026-12-08 第二次口径改正，剩余差异仅一条）：
  - 长驱：上家 / 下家已做成二选一；「使用其中一张牌」按牌原本类别结算（杀走 `handleBasicCard`、锦囊走 `handleTrickCard`）；次数已放开为不限。仍未做的是「重铸」这类没有目标、无法对邻居使用的情形——候选里已把【闪】【桃】【酒】排除，装备牌不进候选。
  - 凶算：文本「可以使用一张【杀】」已落地为独立询问步骤（不选即跳过）；「重置其一个限定技」按目标 `usedLimitedSkills` 的第一条处理。
  - 将驰：摸三张 / 使用【杀】已做成二选一，不含自己时不给选项；翻面改为每次基本牌都翻，翻两次回到正面。
- **踩坑**：
  - `PositionRole` 只有 `support/card/blade/burst/control/tank/heal`，没有 `damage`（`damage` 是 `GeneralRole` 的值），写错会直接 tsc 失败。
  - `continueFromPrepPhase` 会把回合推进到摸牌阶段，所以「凶算/将驰摸三张」在检查里不能断言 `hand.length === 3`，实际是 3 + 摸牌阶段的 2；断言要用 `>= 3`。
  - `useVirtualSlash` 默认校验攻击距离，长驱这类「观看后用牌」需要显式传 `{ noRange: true }`（本批改成按原牌结算后不再需要）。
  - `SKILL_PACKAGE_DEPS` 里的 `slashTargetIndices` 是 `virtualSlashTargetIndices`——**只滤「活着且不是自己」，不管距离**；拿它出「使用一张【杀】」的候选会把范围外的人列进去，`handleBasicCard` 再被距离拒掉。要按真实可达出候选得用 `slashTargetsInRange`。
  - `registerCardUsedHook` 只在 `dispatchCardUse` 收尾触发，而【杀】走 `handleSlashUse` 的独立收尾——「使用牌结算后」的技能对【杀】根本不触发。本批在 `noteSlashTargetResolved` 的完成点补了一次通知。
  - `ResponseType.DODGE` 的 pending 归目标所有：检查里用技能持有者的 `playerId` 去回它会被判「不是你需要响应」，必须按 pending 的 `targetGeneralIndex` 找 owner。
  - 片号与包号都要先 `Get-ChildItem` 确认空号：本轮 `_checks-brawl44.ts` 已被并行批次占用。
- **验证命令**：`npx tsc -b --pretty false` 通过；`node scripts/run-engine-checks.mjs checks/engine/_checks-brawl47.ts --format=text` 27 条全通过；`npm run check -- skills-2 … brawl ai variant position archetypes images pending import regression`（58 片）全部通过（日志 `.batch/check-filtered-brawl47c.log`）；`npm run selfplay:bug -- --from=4620 --count=20 --generals=xuhuang_sp,lijue_guosi,caozhang` → 完成 20 / 卡死 0 / 异常 0 / 超时 0 / 崩溃 0 / 协议 0、拒绝 0 次。全量 `npm run check` 当前还有两处红灯都不是本批：`_checks-engine-rules.ts` 谋马超谋弈 10 条、`_checks-skills-1.ts` 的「界华佗不再拥有除疠 / ganning_qixi 变体定义一致」——并行批次当天在改同一棵树。
- **原画**：作者随后补了 `caozhang.png` / `lijueguosi.png` / `xuhuang_sp.png`（外加上一批的 `xumu.png`），用 Pillow 转成 webp（quality 88）按 `<id>.webp` 落盘、删掉 PNG 源文件，并在 `generalImages.ts` 追加 `xuhuang_sp` / `lijue_guosi` / `caozhang` 三条映射；`npm run check -- images` 通过（映射 406 条 / 目录 406 个）。
- **未做**：长驱对邻居「重铸」这类没有目标的用法未支持（候选已排除无法对外使用的牌）。


### F-239 响应阶段的牌没有任何演出：出【闪】、决斗里的【杀】、救人的【桃】在界面上什么都不播（P2，已修复）

#### 依据

- 表现层只有四类结构化事件（`use` / `skill` / `damage` / `death`），出牌走 `handleUseCard`、技能走 `handleSkillUse`，
  响应牌两者都不走。
- 日志兜底（[log-meta.ts:97](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/log-meta.ts#L97)）只把
  `【A】使用/装备/饮…` 认成 `visual: 'use'`，而响应牌写成「【A】出了【闪】」「在决斗中出了【杀】」，一条都不匹配。
- 结果：`CARD_CLIPS.dodge`（23 帧）挂在「闪」上，但【闪】永远只在响应阶段打出，这组素材整局播不到。

#### 修复前现象

- 出【闪】后只有手牌数少一张，武将面板上没有任何动画；决斗 / 南蛮 / 借刀里的【杀】、救人打出的【桃】同样只剩语音。

#### 改动位置

- [protocol.ts:266](file:///C:/Users/ASUS/MyProjects/SGSOffline/shared/src/types/protocol.ts#L266)：`FxEventKind` 加 `respond`。
- [respond-tail.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/respond-tail.ts)：
  `handleRespond` 成功分支后调 `noteRespondCardFx`；`DODGE / AOE_DODGE / ARROWS_RESPONSE → dodge`，
  `ATTACK_DUEL / AOE_ATTACK / BARBARIANS_RESPONSE / BORROW_SWORD_RESPONSE / SKILL_TIAOXIN_RESPONSE /
  SKILL_LUANWU_RESPONSE → attack`，`PEACH_SAVE_ASK → peach`（当【酒】自救时改播 `wine`）。
  门禁只认「这张牌真的进了弃牌堆」，放弃、交武器、改弃牌都不会误播；求桃事件落在被救者身上。
- [use-play-fx.ts:213](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/game/use-play-fx.ts#L213)：新增 `respond` 分支，
  在打出者（救人的桃落在被救者）面板上放这组牌自己的帧，不占正中引导线。
- [local-dispatch.ts:855](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-dispatch.ts#L855)：`FX_HOLD.respond = 900`。
- [use-voice.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/game/use-voice.ts)：`respond` 事件按牌名播响应语音
  （与日志的「出了【闪】」规则重复触发，由 voice.ts 900ms 去重）。

#### 只读探针输出

- 把 `noteRespondCardFx` 首行临时改成 `return` 后重跑：`s.fx` 直接是 `undefined`（说明此前这条链一条事件都没有），
  检查在 `s.fx.length` 处抛 TypeError；恢复后 4 条断言全 ok。

#### 验证

- `npm run check -- engine-rules`：新增 4 条（闪 / 闪不成立 / 求桃 / 酒当桃）全过；同片其余 10 条谋马超谋弈红灯是并行批次的遗留，
  与本批无关（见文件末尾上一批备注）。
- `npm run check -- media` 全过；`npx tsc -b` 通过。

### F-240 阵亡与胜利台词素材在库但没接线：整局一次都不播（P3，已修复）

#### 依据

- [audio/README.md](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/public/audio/README.md) 把 `death/`（1624 个）与
  `win/`（38 个）都标成「是」，并按 QS 的 `<武将 id>.ogg` 命名，`death/` 里另有 `bgm_*` 需排除。
- 代码里只有技能、牌名、装备、重铸四类语音路径，`death/` 与 `win/` 一次都没被引用。

#### 修复前现象

- 武将阵亡只播阵亡动画与击杀音，没有「死亦何惧」这类台词；胜利结算只播 `system/win.ogg`，没有武将胜利台词。

#### 改动位置

- [voice.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/audio/voice.ts)：新增 `deathVoicePaths / winVoicePaths`
  （只接受 `^[a-z0-9_]+$` 的武将 id，非法 id 返回空候选静默降级）与 `playDeathVoice / playWinVoice`，音量与技能台词同档。
- [use-voice.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/game/use-voice.ts)：`death` 事件按 `targets`
  取阵亡者播台词（actor 是击杀者，不能拿 actor 播）。
- [GameOverPage.tsx](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GameOverPage.tsx)：胜利时播胜方一句，
  主将优先、其次第一名存活者；与结算音同一 effect，`StrictMode` 双跑由既有 ref 挡住。

#### 验证

- `npm run check -- media` 新增 5 条（路径形状 / 非法 id / 两处素材存在 / 事件驱动接线）全过。
- `npx tsc -b` 通过。

### F-162 空城续跑标记不符合「续跑契约」，与佐定互相重问导致 60000 步卡死（P1，已修复）

#### 文本依据

- 势诸葛亮【空城】：你成为伤害类牌目标时，你可令此牌伤害+1，然后使用者选择一项 1.此牌无效 2.若你未因此受到伤害，其失去一点体力。

#### 修复前现象

- seed 2024（brawl，fast）`ok=false kind=stuck steps=60000`，日志里「【势诸葛亮】【空城】令此牌伤害+1，交由使用者选择」逐条刷屏；
  `skillsByPhase` 里 `zhugeliang_shi_kongcheng×19968` 与 `zhongyao_sp_zuoding×19973` 几乎等量交替。

#### 只读探针

```text
seed=2024 ok=false kind=stuck winner=draw steps=60000 rounds=2 decisions=119881
pending=skill_activate_confirm@4 {"skillId":"zhugeliang_shi_kongcheng", ...}
log tail: 12 条相同的「令此牌伤害+1，交由使用者选择」
```

#### 根因

`runCardUseInterceptHooks` 只把 `__xxxResume` 形状的标记当作「这次用牌的续跑」，据此保留
`state.cardUseInterceptAsked`（已问过哪些钩子）。空城续跑用的是 `__kongchengPlus`，不符合契约，
于是被当成全新用牌、清空已问记录：空城答完 → 佐定被问；佐定带 `__zuodingResume` 续跑回来时，
空城已不在记录里 → 再问一次，两个钩子无限交替（与 `card-use-intercept.ts` 注释里记录的 seed 6573 同一类）。

#### 改动位置

- [brawl35-skills.ts:245](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/brawl35-skills.ts#L245)：
  续跑改为 `{ __kongchengResume: true }`（钩子同时仍认旧的 `__kongchengPlus`，只影响续跑语义）。
- 同类使用点已全查：其余接管钩子（会盟 / 佐定 / 伏枭 / 弘雅 / 狂傲 / 遗计 / 连欢）都用 `__xxxResume`；
  `__jueweiRepeat` / `__xiaceRepeat` 走的是「再次使用」或 `handleTrickCard`，不经过拦截钩子。

#### 验证

- 新增断言（`checks/engine/_checks-brawl35.ts`，seed 3507 场景，场上同时有势诸葛亮与 SP 钟繇）：
  「空城续跑：先问佐定，而不是空城再问一次」「佐定续跑后没有第二个空城询问」「正常落到【闪】询问」。
  回退修正后前两条分别 FAIL，「先问佐定」仍 ok——正是旧行为「续跑时空城跳过、但佐定续跑后空城重问」。
- seed 2024 复跑：修复前 `steps=60000 stuck` → 修复后 `ok=true steps=472 rounds=10`。
- 种子 2000–2199 共 200 局重跑：完成 200 / 卡死 0 / 超时 0 / 拒绝 0。

### F-163 灼然报价条件比引擎选项更宽，0 张手牌时报出非法用法（P2，已修复）

#### 文本依据

- 荀粲【灼然】②：若你体力值等于上限，你可以将至少半数手牌当【桃园结义】使用。

#### 修复前现象

- seed 2004（brawl，fast）同一局 3 次拒绝动作：`use_skill：当前没有满足条件的【灼然】用法`。

#### 只读探针

```text
[REJECT] seed=2004 3 次：use_skill：当前没有满足条件的【灼然】用法
```

#### 根因

[ai-quote-rules.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/ai-quote-rules.ts) 的
`zhuoranScores` 只按「体力满 + 有带伤队友」给【桃园结义】正分，而引擎
[brawl33-skills.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/brawl33-skills.ts)
的选项要求 `half > 0`。手牌为空、装备区与判定区也没有牌时，AI 报价、引擎无任何用法 → 拒绝动作。

#### 改动位置

- [ai-quote-rules.ts:22](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/ai-quote-rules.ts#L22)：
  `peach` 分支补 `half > 0`，与引擎 options 的同名条件对齐；注释写明两个条件的对应关系。

#### 验证

- 新增断言（`checks/engine/_checks-brawl33.ts`，seed 3407）：0 张手牌、体力满、有带伤队友时
  「报价分 ≤ 0」且「引擎确实没有可用选项」。回退修正后第一条 FAIL，修复后两条都 ok。
- 同批 2000–2199 重跑拒绝 0 次。

### F-164 遁迹的候选快照在排队期间过期，目标手牌被用光后同一条询问反复被拒（P2，已修复）

#### 文本依据

- 族荀灌【遁迹】：每回合首次使用黑色实体牌后，你可以令一名有手牌的角色用一张手牌与此牌交换。

#### 修复前现象

- seed 2690（brawl，fast）一局 6 次拒绝动作，两条签名交替：
  `请选择一名有手牌的角色`（handler 校验 `candidateIndices`）与 `该角色没有手牌`（目标手牌已空）；
  同一条询问不 shift，AI 每一步都重试，纪录从 147 步 / 3 轮拉长。

#### 只读探针

```text
seed=2690 ok=true steps=147 rounds=3 rejected=6
rejected 交替：该角色没有手牌 ×3 / 请选择一名有手牌的角色 ×3
trace step=49/99/135：pendingType=skill_choose_target，chosen=skill_choose_target:target
```

#### 根因

[brawl32-skills.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/brawl32-skills.ts)
的遁迹询问由 `askChooseTarget` 排到**队尾**，候选是「这次用牌之后」的快照。轮到这个询问之前，
排在它前面的濒死救援 / 响应结算会把手牌用掉（典型是唯一一张【桃】被吃掉），于是候选目标已经空手；
旧实现直接返回错误且**不 shift**，pending 留在队首被反复重试。

#### 改动位置

- [brawl32-skills.ts:281](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/brawl32-skills.ts#L281)：
  选目标响应改为先 shift，再按**当前手牌**重筛候选——先认 AI 的选择，其次按座次取第一个仍有手牌的角色；
  一个都没有时写日志并跳过本次遁迹，不再返回错误。显式 `decline` 同样只跳过、不报错。

#### 验证

- 新增断言（`checks/engine/_checks-brawl33.ts`，seed 3307 / 3308）：
  「候选目标手牌被用光时自动换人，不返回错误」「换到仍有手牌的角色」
  「没有可交换角色时跳过且不返回错误」「跳过后询问被消费」「日志说明本次取消」。
- seed 2690 复跑：修复前 `rejected=6` → 修复后 `rejected=0`，`steps=105 rounds=2`。
- 种子 2600–2799 重跑 200 局：完成 200 / 卡死 0 / 超时 0 / 拒绝 0（该段修复前有 1 次离线导致的假超时）。

### F-241 装备牌落桌没有演出：只有正中一块冲击波，装备区毫无动静（P3，已修复）

#### 依据

- `emotion/equipborder` 是 12 帧 161×37 的「装备卡槽」素材，形状就是一条装备槽；
  [effect-clips.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/fx/effect-clips.ts) 早先判断它放到牌桌正中会像一块白板，
  于是所有装备都回落到「落点冲击波 + 牌名横额」。
- 结论是对的，但落地方式错了：这张素材本来就该贴在**用牌者自己的装备条**上。

#### 修复前现象

- 装备【诸葛连弩】后，牌桌正中只有一块花青冲击波，武将面板下的装备区没有任何反馈；
  玩家要自己去看装备条才知道牌装上了。

#### 改动位置

- [effect-clips.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/fx/effect-clips.ts)：
  新增 `EQUIP_LAND`（`equipborder` 12 帧，230px）；`isEquipmentId()` 按装备牌枚举判定；
  `cardIdOfDisplayName()` 抽出中文名归一（`clipOfDisplayName` 复用同一份）；开局预热帧里加上 `EQUIP_LAND`。
- [use-play-fx.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/game/use-play-fx.ts)：
  结构化 `use` 与日志兜底两条路径都加了「装备 → 卡槽高亮贴到 `[data-general-index] .general-equip-zone`」，
  正中仍只留牌名横额，不叠白板。

#### 验证

- `npm run check -- media`：新增 3 条（装备 id 判定 / 帧数与目录 / 接线到装备区）全过；
  13 帧的旧写法被帧文件检查抓到（实际 12 帧），已改正。
- `npx tsc -b` 通过。

### F-242 爬塔 7 张扩展锦囊的中文名反查缺失（P3，已修复）

#### 依据

- 日志路径只拿得到中文牌名，靠 `DISPLAY_NAMES` 反查牌 id；这 7 张扩展锦囊（洞烛先机 / 逐近弃远 / 兵临城下 /
  出其不意 / 树上开花 / 趁火打劫 / 推心置腹）一直不在表里。
- 素材库目前没有这 7 张的逐帧，所以现在仍是「牌名横额 + 落点冲击波」；缺的是补帧那天能自动接上。

#### 修复前现象

- 这 7 张在日志兜底路径里反查不到 id，补帧后仍然不会播（要再改一次反查逻辑）。

#### 改动位置

- [effect-clips.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/fx/effect-clips.ts) 的 `DISPLAY_NAMES` 补 7 条。

#### 验证

- `npm run check -- media` 的「爬塔 7 张扩展锦囊可从中文名反查到牌 id」通过。

### 2026-12-08 F-233 爬塔：虎牢关单吕布、难度弹窗与种子复现（P1，已落地）

- **依据**：虎牢关是「一吕布打三名我方角色」的首领战；首领战不应再用战役池补出华雄 / 李肃等副将，也不应让吕布在每名我方角色行动后插入行动。
- **修复前现象**：`battleSpecFor` 的 boss 分支始终用战役池把敌方补到 2–3 人，虎牢关实际会变成多打一；吕布通过 `specialActor` 插入行动，回合序与单首领设计不符。开局日志只有难度 / 主将，地图顶栏也不显示种子，复现只能靠存档。
- **改动位置**：
  - `client/src/modes/Roguelike/roguelike-run.ts`：新增 `Campaign.bossAlone`，虎牢关置为 true；首领战人数按 `enemyCount` 取 1，不再从 `pool` 补副将。移除虎牢关的 `specialActor`，吕布按正常爬塔座次每轮行动一次；阶段转换改为体力降到 3 后回复至上限 4、伤害 +1。
  - `client/src/modes/Roguelike/roguelike-battle.ts`：阶段转换日志改为「体力首次降到 N 或以下触发 / 回复至 X（上限）/ 此后伤害 +N / 牵制进度清零」，不再使用含义不明的「行动序重置」。
  - `client/src/modes/Roguelike/RoguelikePage.tsx`：读取大厅 query 的难度与种子；顶栏显示可复制的「种子」并附带当前幕 / 节点，胜利与失败结算也显示种子；难度说明改为从 run 导出。
  - `client/src/pages/LobbyPage.tsx`：点击「进入爬塔模式（3 幕）」先弹出难度 / 种子对话框，难度 0–6 累积说明，确认后才带 query 进入；非法种子在弹窗内提示。
  - `docs/design/mode-roguelike-spire.md`：§6.2 改为单吕布正常座次，删除插入行动与「行动序重置」描述，补充暴怒触发阈值与回血上限。
  - `client/checks/modes/Roguelike/_selfplay-roguelike.ts` / `_checks-roguelike.ts`：新增「虎牢关只有吕布一名敌人」「不再走特殊插入行动」「场上只有一名敌人」「开局日志记录种子」断言；原「首领战也不是单挑」改为按虎牢关单吕布、其余首领不单挑分别判断。
- **验证命令**：`node scripts/run-engine-checks.mjs checks/modes/Roguelike/_selfplay-roguelike.ts`、`checks/modes/Roguelike/_checks-roguelike.ts` 全绿；`npm run build` 通过；`npx tsc --noEmit -p tsconfig.json` 退出码 0。`_checks-engine-rules.ts` 本轮有 10 项谋马超 / 谋弈相关失败，为并行工作区的既有改动，与本批爬塔改动无关。

### 2026-12-08 F-234 `draw-event-hooks.ts` 重复声明同一个导出：esbuild 整体打包失败（P1，已修复）

- **依据**：`registerDrawExtraHook` 在同一文件里被完整写了两遍（合并时重复粘贴），ECMAScript 模块不允许重复的顶层函数声明。
- **修复前现象**：任何新入口（`_audit.ts --swing` / `--arena`）首次打包即失败：`Multiple exports with the same name "registerDrawExtraHook"`；旧的打包产物走 `.cache` 还能跑，一旦源码哈希变化就全面中断。
- **改动位置**：`client/src/engine/game-actions/draw-event-hooks.ts`：删除第二份完全相同的 `registerDrawExtraHook`（两个函数体逐字一致，保留第一份）。
- **只读探针输出**：失败日志 `Build failed with 2 errors: ... Multiple exports with the same name "registerDrawExtraHook" ... The symbol has already been declared`。
- **验证命令**：`node scripts/run-engine-checks.mjs checks/engine/_audit.ts --swing --games 4 --patch=.batch/p2-value-net.json` 正常打包并跑完；`npm run check -- _checks-ai` 全过。

### 2026-12-08 F-235 界甘宁【奇袭】「有分无候选」：AI 从不报价（P1，已修复）

- **依据**：逐将技能覆盖探针（`_general-probe.ts`）在 `ganning_jie` 上 2 局零触发；同批全量扫描发现 28 条同类形态——引擎 handler、响应链、`SKILL_SCORE` 分数都齐，唯独 `local-ai-play-candidates.ts` 里没有 `offer(...)`，候选列表里根本没有这个技能。
- **修复前现象**：`界甘宁(ganning_jie) 局数 2 失败 0 平均步数 291  奇袭×0 奋威×18`——整局一次不发动，面板上却给了 14 分（`SKILL_SCORE`），等于分数永远用不上。
- **改动位置**：
  - `client/src/engine/local-ai-play-candidates.ts`：新增两个报价分支——① 队友（含自己）判定区有乐/兵粮 → 76 分起，优先解控；② 否则拆区域内牌最多的敌人，52 分 + 装备位加成 + 有黑手牌可复原再 +12（本阶段能连拆两次）。
  - `client/checks/engine/_checks-ai.ts`：新增断言「界甘宁的【奇袭】会进入出牌候选」（修复前清单里没有该 key，必失败）。
  - `client/checks/engine/_general-probe.ts`：零触发改两档输出（主动技 = 高置信「没接上」；被动/锁定技 = 低置信，很多是静默生效不写日志）。
  - `docs/design/test-selfplay.md`：探针口径补两档判定与「有分无候选」失败形态；`docs/design/ai-strength-roadmap.md`：P1 首轮实测表（362 将 / 89 零触发 / 38 主动技 / 28 有分无候选）。
- **只读探针输出**：修复前 `奇袭×0`，修复后 `界甘宁(ganning_jie) 局数 2 失败 0 平均步数 658  奇袭×116 奋威×27`。
- **验证命令**：`node scripts/run-engine-checks.mjs checks/engine/_checks-ai.ts` → 检查全部通过（含新断言）；`npm run check -- doc-links` 通过。
- **遗留**：同批另有 27 条「有分无候选」（羊祜崇信、刘协密诏、裴秀爵制、谋戏志才金烬、周鲂断发、界孙休宴诛、蔡瑁佐练、桓阶谏立、界朱治安国、胡班晖云、势孙綝逆固、界李儒灭计、闪孙坚平讨、界关羽义绝、鲍信募讨、吴匡联诛、向宠维律、SP钟繇活墨、SP鲁肃盟谟、费诗攒和、徐母嚣獚/☆挑衅/☆严教、SP孙权制衡、张嶷捐往、马伦辩眉/营盈、王濬踏浪），逐将按同模板接线，未在本批处理。

### 2026-12-08 F-236 SP孙权【制衡】接线（外报价 + 内应答）与「只报价会卡死」的反面样例

- **依据**：逐将探针 2 局里 SP孙权【制衡】×0；`SKILL_SCORE` 给了 16 分，但 `local-ai-play-candidates.ts` 没有报价分支，`ai-skill-option.ts` 也没有 `${SUNQUAN_SP_ZHIHENG}_use` 的内层选项策略。
- **修复前现象**：`SP孙权(sunquan_sp) 局数 2 … 制衡×0`；即使外层报价接上，内层询问也会被 `safeSkillFallback` 一律判成 `decline`——日志里有「发动」、结算为零。
- **改动位置**：
  - `client/src/engine/local-ai-play-candidates.ts`：本回合弃牌堆张数 > 手牌时报价（58 + 差额×4，上限 24），只覆盖「摸至弃牌堆张数」这一种纯赚模式。
  - `client/src/engine/ai-skill-option.ts`：`sunquan_sp_zhiheng_use` 只在提供 `zhiheng_up` 时选它，否则放弃。
  - `client/checks/engine/_checks-brawl38.ts`：两条断言（候选出现 + 内层只选摸）。
  - `docs/design/ai-strength-roadmap.md`：P1 段落补「接线是两条」与反面样例。
- **只读探针输出**：修复前 `制衡×0`；修复后 `SP孙权(sunquan_sp) 局数 2 失败 0 平均步数 201  制衡×6`。
- **验证命令**：`node scripts/run-engine-checks.mjs checks/engine/_checks-brawl38.ts` 全绿；`npm run check -- doc-links` 通过。
- **反面样例（已回滚）**：徐母【嚣獚】只加外报价（对「手牌 > 体力」的敌人挑衅）时，挑衅询问链没有对应应答策略，两局都跑到 8000 步上限（`失败 2 / 平均步数 8000`）。回滚后恢复 0 失败。结论：多段询问型技能必须先把询问侧接完再报价。
- **附带的测量环境坑**：`_audit.ts` 的成对 A/B 首次重跑直接抛 `ReferenceError: liubaBlocks is not defined`（`legal-actions.ts` 已改用 `runLegalTargetGuards`，但当时打到的是上一份 bundle），异常落到 `runSwing` 的 try/catch，输出只剩 usage。重启后同一命令正常；说明「搜到一半没有输出」时先看 `.err` 里有没有被 usage 吞掉的异常。

### 2026-12-08 F-237 吴匡【联诛】接线 + 分诊口径修正（漏扫 `local-ai-play-tail.ts` 造成 4 条误判）

- **依据**：逐将探针里吴匡【联诛】×0；`SKILL_SCORE` 给 10 分，但候选层没有报价、`ai-skill-option` 也没有 `wukuang_lianzhu` 的选项策略。
- **修复前现象**：`吴匡(wukuang) 局数 2 … 联诛×0 穆荫×26`（整局不调整手牌，等于白丢一个技能）。
- **改动位置**：
  - `client/src/engine/local-ai-play-candidates.ts`：只有「存在比当前手牌大的档（1/3/5）」时报价（50 + 差额×4，上限 12）；手牌已 5 张时不报价，避免纯丢牌。
  - `client/src/engine/ai-skill-option.ts`：`wukuang_lianzhu` 取「比手牌大的最小档」，没有就放弃——别一上来丢到 1 张。
  - `client/checks/engine/_checks-brawl35.ts`：三条断言（候选出现 / 内层选 3 / 手牌 5 张时不报价）。
  - `docs/design/ai-strength-roadmap.md`：P1 口径修正为 24 条，已修 3 条列表化。
- **只读探针输出**：修复前 `联诛×0`；修复后 `吴匡(wukuang) 局数 2 失败 0 平均步数 260  联诛×16`。
- **验证命令**：`node scripts/run-engine-checks.mjs checks/engine/_checks-brawl35.ts` 全绿；`npm run check -- doc-links` 通过。
- **口径修正（同一批发现）**：初版分诊只扫 `local-ai-play-candidates.ts` + `local-ai-play.ts`，把写在 `local-ai-play-tail.ts` 里的
  羊祜【崇信】、周鲂【断发】、闪孙坚【平讨】误判成「无候选」；补扫后 28 → 24，其中崇信/断发/平讨归入「有候选但不触发」。
- **写断言时的坑**：直接用 `buildMatch` 造局后调 `listPlayOptions` 会得到一个空数组——夹具没设 `turnSerial`，
  而报价条件与引擎同口径地比较了 `wukuangTurn` / `turnSerial`。造局夹具必须把回合字段补齐，否则得到的是「夹具没跑起来」而不是「AI 没报价」。

### 2026-12-08 F-238 胡班【晖云】接线：引擎与应答都齐，只缺报价

- **依据**：探针 2 局【晖云】×0。引擎侧 `useCaseHubanHuiyun`（一张手牌当【火攻】）、亮牌后的「摸 / 交牌 / 重铸」选项策略（`ai-respond-branches.ts` 的 `huban_huiyun`）都在，唯独候选层没有报价。
- **修复前现象**：`胡班(huban) 局数 2 … 晖云×0`——残血敌人站在【火攻】射程里，AI 一张牌都不肯赌。
- **改动位置**：
  - `client/src/engine/local-ai-play-candidates.ts`：目标残血（体力 ≤2）且手上有牌、自己手牌 ≥2 时报价（44 分，目标 1 血 +8）；转火攻的牌取 `keepValue` 最低的那张；比较回合字段用 `(active.huiyunTurn ?? -1) !== (state.turnSerial ?? 0)`，避免夹具里两边都是 undefined 时误判成「本回合已用过」。
  - `client/checks/engine/_checks-skills-2.ts`：断言「晖云（AI）目标残血时进入出牌候选」。
  - `docs/design/ai-strength-roadmap.md`：P1 已修 4 条，队列剩 20。
- **只读探针输出**：修复前 `晖云×0`；修复后 `胡班(huban) 局数 2 失败 0 平均步数 223  晖云×16`。
- **验证命令**：`checks/engine/_checks-skills-2.ts`、`checks/engine/_checks-ai-legality.ts`、`npm run check -- doc-links` 全绿。

### F-243 防具把牌整个挡掉时界面什么都不播：仁王盾 / 藤甲挡【杀】只有一行日志（P3，已修复）

- **依据**：四个「防具令牌无效」的判定点都只写日志、不发任何动效——
  [card-play.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/card-play.ts) 的藤甲挡普通【杀】与仁王盾挡黑色【杀】、
  [respond-batch.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/respond-batch.ts) 的仁王盾自动挡（借刀/乱武等入口）与藤甲挡【万箭齐发】。
  素材 `emotion/skill_nullify`（15 帧书法「无效」）在库里零引用。
- **修复前现象**：黑【杀】撞仁王盾、普通【杀】撞藤甲：手牌飞出去 → 牌名横额 → 然后什么都没有。
  因为这张牌根本不结算，连伤害动画也没有，整张牌在画面上等于没发生过，只能翻日志。
- **改动位置**：
  - `shared/src/types/protocol.ts`：`FxEventKind` 增加 `nullify`（`cardName` 存挡牌的防具 id），注释写明这类牌不走结算。
  - `client/src/engine/game-state.ts`：新增 `noteArmorNullify(state, targetIdx, armorId)`，座位越界直接不发。
  - 上述 4 个判定点各接一行（藤甲 / 仁王 / 仁王自动挡 / 藤甲挡万箭），都落在**被打的那名武将**身上。
  - `client/src/fx/effect-clips.ts`：`NULLIFY_CLIP`（`skill_nullify` 15 帧、220px、520ms），并进开局预热。
  - `client/src/pages/game/use-play-fx.ts`：消费 `nullify`，目标面板 `clipAt` + 防具名纸签（【仁王盾】/【藤甲】）+ skill 音；不占正中引导线。
  - `client/src/engine/local-dispatch.ts`：`FX_HOLD.nullify = 800`。
- **只读探针输出**：把 `noteArmorNullify` 首行临时改成 `return` 重跑同一组用例，`s.fx` 里 `nullify` 条数为 0；恢复后为 1 —— 证明改前这条链一条事件都没有。
- **验证**：
  - `checks/engine/_checks-engine-rules.ts` 新增 3 条：仁王盾发事件且不掉血/不进【闪】询问、藤甲挡普通【杀】发事件、对照火【杀】不发事件且照常进响应。
  - `checks/repo/_media-check.ts` 新增 3 条：`skill_nullify` 帧数与目录、`use-play-fx` 消费 `nullify`、`card-play` 里至少两处 `noteArmorNullify`（帧文件齐全检查已覆盖 15 帧）。
  - `npx tsc -b`、`npm run check -- media`、`npm run check -- engine-rules` 全绿。
- **未覆盖（按范围留白）**：【智迟】（陈宫）同样「使【杀】对其无效」，但那是技能拦截而非防具，本轮没动；要接同一条 `nullify` 只需在对应判定点补一行。

### 2026-12-09 实验结论：`value_net` 无可测增益，搜索层在本机不可证伪

- **做了什么**：完整搜索成对 A/B 两批（种子 1000–1002 共 6 局；种子 1010–1019 共 20 局），比较 `experiments: {value_net: true}` 与默认叶评估。
- **结果**：6 局 5 胜 1 负（83.3%，Elo +280）；20 局 11 胜 9 负（55.0%，Elo +35，95%CI −114～+183）；合计 26 局 61.5%（p≈0.25）。首轮的 +280 是小样本噪声。
- **判定**：`value_net` 保持实验开关，不进默认；**P3（整回合宏线搜索）暂不开工**——收益只会更细。
- **原因不是结论不明，而是分辨率不够**：单局 342–411 秒，要区分 55% 与 50% 需约 1000 局 ≈ 95 小时。
- **可负担的层**：`--arena --fast` 实测 2.17 秒/局，200 局 434 秒（±7pp）。首个实证（【杀】基础分 +5）51.5%、Elo +10、CI −38～+58，命中 6133 次——规则层微调同样是噪声，说明要改就改「决策类别」而不是加几分。
- **产物**：`.batch/arena-p2net4.log`（6 局）、`.batch/arena-p2net5.log`（20 局）、`.batch/arena-rules100.log`（200 局）、`.batch/arena-history.jsonl` 三行检查点；口径写进 `docs/design/ai-strength-roadmap.md`「测量预算」小节。

### 2026-12-09 F-240 阈值补丁的「命中」记账是结构性盲区：抬高门槛永远记不到

- 文本依据：AGENTS.md「一个根因一条断言」；`docs/design/ai-strength-roadmap.md`「测量预算」。
- 修复前现象：`PASS_SCORE 20→30` 跑满 200 局，输出只有默认开关的 `命中 rules`、`命中 thresholds` 为空，
  判定落进「处理组在整批对局里一次都没命中」；阳性对照 `PASS_SCORE 20→200` 同样记 0 命中，但胜率 0%（说明补丁确实生效）。
- 只读探针输出：临时打印显示 `thresholdFor` 对暖方返回 `200`、patch 命中 `threshold:PASS_SCORE`，
  而 `local-ai-play-tail.ts` 的门槛段一行都没执行——抬高门槛后 `viableActions(candidates, 200)` 为空，
  在 `no-viable` 处早退，记账代码在早退之后，于是**抬高方向结构性地不可能命中**（压低方向才记得到）。
- 改动位置：`src/engine/ai-variant.ts` 新增 `thresholdVerdictChanged(base, patched, top)`；
  `src/engine/local-ai-play-tail.ts` 把 `noteThresholdDecision('PASS_SCORE')` 提前到 `viableActions` 之前、
  改用 `thresholdVerdictChanged` 判定，删去原门槛段的重复逻辑。
- 验证命令：`node scripts/run-engine-checks.mjs checks/engine/_checks-ai.ts`（新增断言「阈值补丁抬高门槛也记一次命中」）；
  `node scripts/run-engine-checks.mjs checks/engine/_audit.ts --arena --games=1 --patch=.batch/patch-pass-extreme.json`
  现在输出 `命中 thresholds：{"PASS_SCORE":18}`。
- 影响：`pass-up` 那批 200 局 48.5%（Elo −10）是补丁**真实生效**后的中性结果，不是「什么都没改」。

### 2026-12-09 F-244 大厅模式选择重复、副入口信息冗余、斗地主 / 欢乐成双的将池无法选（P2，已修复）

- **依据**：大厅截图（2026-12-09 09:12）。「斗地主」标签条与「1 对 2 · 三人　斗地主」模式卡重复表达同一件事；
  「三人 / 四席 / 六席」「3 幕 · 逐层推进」「10 环 · 四层战场」都是可由卡片标题直接看出的冗余说明；
  高级设置里「武将池」只有 `mode === CLASSIC` 时才渲染，另两个模式只能吃写死的乱斗池。
- **修复前现象**：
  - 顶部标签条与模式卡两处都能切模式，先点标签再看卡片，分不清哪一处才是选择态；
  - 斗地主 / 欢乐成双的高级设置只有奇技、限次、武器、音效四个开关，没有武将池；
  - `landlord-draft.ts` / `pair-draft.ts` 的 `getGeneralPool('brawl')` 与 `createLandlordMatch` / `createPairMatch`
    里的 `poolVersion: 'brawl'` 都是字面量，改大厅偏好也不会影响发池与点将范围。
- **改动位置**：
  - `client/src/pages/LobbyPage.tsx`：删掉 `lobby-tabs` 标签条，模式卡本身就是模式按钮（带 `aria-pressed`）；
    卡片 meta 收成「1 对 2 / 2 对 2 / 3v3」，爬塔 / 塔防去掉 meta 行；武将池区块对三种模式都渲染；
    `handleStart` 把 `poolVersion` 传给斗地主 / 欢乐成双的四个开局入口。
  - `client/src/pages/LobbyPage.css`：删除 `.lobby-tabs` / `.lobby-tab` / `.lobby-aside-meta`，爬塔塔防标题补 `flex:1` 让箭头仍靠右。
  - `client/src/modes/FightTheLandlord/landlord-draft.ts`、`client/src/modes/HappyPair/pair-draft.ts`：
    `getLandlordGeneralPool` / `getLandlordPointPickPool` / `buildLandlordPools`（欢乐成双同构）加 `version` 形参，
    不传时仍是 `brawl`（自对弈与校测口径不变）；`aiLandlordDraft` / `aiPairDraft` 改读 `state.poolVersion`。
  - `client/src/modes/FightTheLandlord/landlord-match.ts`、`client/src/modes/HappyPair/pair-match.ts`：
    `create*Match` 末尾加 `poolVersion` 形参并写进 `state.poolVersion`，发池、点将校验、开局兜底三处都按本局池取。
  - `client/src/engine/local-dispatch.ts`：四个开局入口透传 `poolVersion`，`rematchLocalMatch` 沿用本局池。
  - `shared/src/types/protocol.ts` + `client/src/engine/game-state.ts`：客户端视图补 `poolVersion`，
    选将页据此取点将池。
  - `client/src/modes/FightTheLandlord/LandlordPickPage.tsx`、`client/src/modes/HappyPair/PairPickPage.tsx`：
    `pointPool` 跟随 `gameState.poolVersion`。
- **只读探针输出**：修改前 `createLandlordMatch(...,'classic2013')` 的第 8 个实参被忽略，`state.poolVersion` 恒为 `brawl`，
  `landlordPick.pools.flat()` 里出现只在乱斗池里的武将；改后同一构造下三池 6/5/5 全部落在 `CLASSIC_POOL_IDS`。
- **验证命令**：
  - `npx tsc -b --force` 通过；`npx vite build` 通过。
  - `node scripts/run-engine-checks.mjs checks/modes/_checks-pointpick.ts`：新增 8 条断言（含「换池后点将拒绝文聘-竞」）全绿。
  - `checks/modes/FightTheLandlord/_checks-ddz.ts`、`checks/modes/HappyPair/_checks-pair.ts`、`checks/repo/_client-view-check.ts` 全绿。
  - `checks/repo/_design-token-check.ts` 顺带修好一直传空的 `finishChecks()`；该片剩余 1 项裸 hex 失败来自工作区里未提交的
    `GamePage.css`（与本条无关）。

### 2026-12-09 F-241 实验开关不记账会被判成「空补丁基线」

- 文本依据：AGENTS.md「一个根因一条断言」；`checks/engine/_audit.ts` 的判定分支。
- 修复前现象：`keep_aggro`（只带 `experiments`、`rules: []`）跑 200 局，`_audit` 输出
  「基线对称性正常（空补丁下无显著偏离，可作为对照组）」——真实生效的开关被当成空补丁，实验白跑。
- 根因：`isBaselineCheck = patch.rules.length === 0 && candidateHits === 0`，而开关只有在被
  `noteExperiment` 计数后才算命中；`keep_aggro` 改了弃牌排序却没自报。
- 改动位置：`src/engine/local-ai.ts` 弃牌阶段——开关生效且**真的改变了弃牌选择**（与不开关时的
  `slice(0, excess)` 结果不同）时调用 `noteExperiment('keep_aggro')`；`src/engine/ai-variant.ts`
  的 `ExperimentName` 增加 `'keep_aggro'`。
- 验证：`--arena --games=1 --patch=.batch/patch-keep-aggro.json` 现在报 `exp:keep_aggro:1`、
  判定变成「无显著差异」而不是「基线」。
- 未补断言的原因：命中只能在真实弃牌决策里触发，`checks/` 里没有可直接驱动「弃牌阶段 + 补丁」的夹具；
  已在台账记录条件，后续补「弃牌阶段补丁夹具」时一并加断言。
- 补充断言（同日）：把弃牌打分提炼为 `discardKeepScore(card, active, dctx, keepAggro)` 并导出，
  `checks/engine/_checks-ai.ts` 断言「不开时【闪】比【杀】更该留、开了必须反过来」——
  `keep_aggro` 若哪天退化成空开关，这条会先失败。

### 2026-12-09 F-242 刘协【密诏】接线：拼点链齐全，只缺「斩杀窗口才发动」的报价

- 文本依据：`generals.ts` 的 `liuxie_mizhao`（整手牌交给一名其他角色，令其与另一名其他角色拼点，
  赢者视为对输家使用一张普通【杀】）。
- 修复前现象：`npm run probe:general --generals=liuxie --games=2 --fast` → `密诏×0`；
  分诊在「有分无候选」队列里。
- 修复：`local-ai-play-candidates.ts` 增加报价——**只在对面有人 ≤2 血时**才把整手牌交出去
  （否则等于把自家防御送人），接收者取第一个队友，拼点对象取最低血敌人；分数 60、计划 `kill`。
- 验证：`--generals=liuxie --games=3` → `密诏×57`；断言「刘协的【密诏】会进入出牌候选」进 `_checks-ai`。

- 修正（同日，按作者口径）：原来的「只在对面 ≤2 血才发动」是错的条件。密诏多数时候是正收益：
  拼点本身消耗对面一张牌、赢了还白打一张【杀】；且刘协手牌清空后【天命】变成「弃 0 摸 2」，
  被【杀】时是纯赚。已改为**常规回合就报**，接收者取手牌最多的队友（拼点概率更高），
  探针 3 局仍是 `密诏×54`。

### 2026-12-09 F-243 蔡瑁【佐练】接线：只挑敌人，绝不给队友

- 文本依据：`generals.ts` 的 `caimao_zuolian`（令至多体力值数名有手牌的角色各展示一张手牌，
  然后用牌堆/弃牌堆中的火【杀】随机交换；没有火【杀】则用雷【杀】）。
- 修复前现象：`probe:general --generals=caimao` → `佐练×0`（「有分无候选」队列）。
- 修复：`local-ai-play-candidates.ts` 报价——按手牌多到少取敌人、上限为当前体力值。
  理由：被换走的是随机牌（可能是桃/闪/装备），换回来的只是【杀】，对敌人只赚不亏；用在队友身上是净亏。
- 验证：`--generals=caimao --games=3` → `佐练×105`；断言「蔡瑁的【佐练】会进入出牌候选」。

### 2026-12-09 F-244 桓阶【谏立】接线：报价 + 受牌者的应答策略一起接

- 文本依据：`generals.ts` 的 `huanjie_jianli`（交给一名其他角色至多两张牌，令其可以使用一张手牌；
  除非其使用牌且造成伤害，否则对你造成 1 点伤害）。
- 修复前现象：`probe:general --generals=huanjie` → `谏立×0`；且 `ai-skill-option` 里没有
  `huanjie_jianli_use` 分支，受牌者会走 `safeSkillFallback` 一律放弃 → 桓阶自己吃 1 点伤害。
- 修复：两处一起接——
  1) `local-ai-play-candidates.ts`：只有手里有【杀】、且存在「射程内有敌人」的队友时才报价
     （把【杀】交给该队友，让他替我们补一刀）；
  2) `ai-skill-option.ts` 新增 `huanjie_jianli_use`：射程内有敌人就用这张【杀】，
     否则放弃（结算里 victim 取「距离内最低血」，射程里只剩自己人时这一刀会砍向队友）。
- 验证：`--generals=huanjie --games=3` → `谏立×22`、0 失败；断言「桓阶的【谏立】会进入出牌候选」。

### 2026-12-09 F-245 势孙綝【逆固】接线：报价 + 「只弃一张」的选牌分支

- 文本依据：`generals.ts` 的 `sunchen_shi_nigu`（弃置任意张花色不同的牌，令攻击范围内所有角色选择
  是否交给你一张牌，你本回合下 X 次伤害 +1，X = 不交牌的人数）。
- 修复前现象：`probe:general --generals=sunchen_shi` → `逆固×0`。
- 修复两处：
  1) `local-ai-play-candidates.ts` 报价：弃牌数不影响 X，**弃 1 张就够**；攻击范围内有敌人即发；
  2) `ai-respond-targets.ts` 新增 `sunchen_shi_nigu` 选牌分支：`ctx.count` 是整手牌，
     通用分支会把牌一次弃光，这里取保留价值最低的一张。
- 验证：`--generals=sunchen_shi --games=3` → `逆固×82`、0 失败；断言「势孙綝的【逆固】会进入出牌候选」。

### 2026-12-09 F-246 鲍信【募讨】接线：只在「伤害落点是自己人」时发动

- 文本依据：`generals.ts` 的 `baoxin_taotao`（令目标把手里所有【杀】置于武将牌上，由其下家起
  逐张随机发给每一名角色，然后对最后一名角色造成 X 点伤害，X 至多 2）。
- 修复前现象：`probe:general --generals=baoxin` → `募讨×0`。
- 修复：`local-ai-play-candidates.ts` 报价——按存活顺序算出落点 `(目标位次 + 杀数) % 存活数`，
  **只有落点是自己人时才发**（否则等于替对面分发武器、还把伤害送给敌人）。
- 验证：`--generals=baoxin --games=3` → `募讨×28`、0 失败；断言「鲍信的【募讨】会进入出牌候选」。

### 2026-12-09 F-247 向宠【维律】接线：报价 + 选栏 + 选目标三处一起接

- 文本依据：`generals.ts` 的 `xiangchong_weilv`（废除一个装备栏，令一名其他角色获得牌堆中
  对应类型的装备牌并回复 1 点体力）。
- 修复前现象：`probe:general --generals=xiangchong` → `维律×0`。
- 修复三处：
  1) `local-ai-play-candidates.ts` 报价：必须有「自己没穿、牌堆里真有该类装备、尚未废除」的栏，
     且存在受伤队友（否则白废栏位）；
  2) `ai-skill-option.ts` 新增 `xiangchong_weilv` 选栏策略（同上条件，避开已穿与已废除）；
  3) `ai-respond-targets.ts` 新增 `xiangchong_weilv_target`：先挑受伤队友，绝不送敌人。
- 验证：`--generals=xiangchong --games=3` → `维律×15`、0 失败；断言「向宠的【维律】会进入出牌候选」。

### 2026-12-09 F-248 马伦【辩眉】接线：接线成立，但条件罕触发（不是漏接）

- 文本依据：`generals.ts` 的 `malun_bianmei`（与「手牌比你多一张」的角色拼点，赢家摸牌，
  赢后可以再发动一次）。
- 修复：`local-ai-play-candidates.ts` 报价（自己手里有点数 ≥11 的牌才发，否则等于送牌让对方摸）；
  `ai-respond-targets.ts` 新增 `malun_bianmei_target`：优先挑敌人拼点，无敌人候选再挑队友。
- 验证与口径：探针 3 局仍是 `辩眉×0`——真实对局里「手牌恰好差 1 张」很难撞上，属于**条件罕触发**
  而非漏接；断言直接构造「我 1 张 / 对面 2 张」的局面，钉住接线本身（新增「马伦的【辩眉】会进入出牌候选」）。
- 后续若要提高触发率，应改的是「差 1 张」这个文本条件能否被 AI 主动制造（例如先弃牌凑数），
  而不是再动报价。

### 2026-12-09 F-249 裴秀【爵制】接线：报价 + 「只交两张」的选牌分支

- 文本依据：`generals.ts` 的 `peixiu_juezhi`（弃置至少两张牌，随机获得牌堆中一张点数为 X 的牌，
  X 为弃牌点数之和 mod 13，余数 0 记 13）。
- 修复前现象：`probe:general --generals=peixiu` → `爵制×0`。
- 修复两处：
  1) `local-ai-play-candidates.ts` 报价：这是「两牌换一牌」的净亏结构，只在
     「手牌 > 上限 + 1」且手里两张最低价值牌都 < 60 时才发（这些牌迟早要弃，换成一张还有点用）；
  2) `ai-respond-targets.ts` 新增 `peixiu_juezhi` 选牌分支：只交**最低价值的两张**
     （`ctx.count` 是整手牌，通用分支会把牌一次弃光，弃三张以上纯属多亏）。
- 验证：`--generals=peixiu --games=4` → `爵制×6`、0 失败；断言「裴秀的【爵制】会进入出牌候选」。

### 2026-12-09 观察（未修）「废牌」阈值 60 与真实留牌分布不匹配

- 实测 `keepValue`：桃 100 / 无懈 92 / 闪 90 / 杀 80 / 拆桥 76 / 铁索 64 / 借刀 58 / 闪电 56。
- 也就是说 `keepValue < 60` / `<= 60` 这一类「废牌」判定**只可能命中闪电与借刀两种牌**。
- 影响面：`junkCardIds` 与十几处 `keepValue(...) <= 60` 的报价门槛（凿壁、功起、募讨等）几乎永远不开口，
  这是「技能触发率偏低」的系统性原因之一，而不是逐将漏接。
- 下一步：用 `experiments` 开关把废牌线抬到 70（铁索 64、决斗 72 一线），拿 200 局竞技场测一次再决定是否改默认。

### 2026-12-09 F-250 支付用牌改按「本回合目标」定价（爵制首发）

- 文本依据 / 用户口径：同一张牌的取舍取决于这回合想达成什么——为了打出伤害，多余的桃、无懈
  是合理的支付料；反过来被压着打时，杀/武器才该先让路。
- 修复前现象：`respondSkillPickCard` 的指针一律按静态 `keepValue` 取最低两张；
  桃 100、杀 80 是固定顺序，AI 永远不会拿多余的桃去换一张能打出去的牌。
- 改动：
  1) `ai-keep-context.ts` 新增 `payCostList(hand, ctx, count, subject?, excludeIds?)`：
     按 `KeepContext` 定价，`killWindow && hpPressure === 0` 时对**第 2 张起**的桃 −24、无懈（无队友待解延时）−18；
     只贬「多余的份」，所以不会为付账把桃交光；
  2) 爵制选牌分支改用该表（先交多余防守牌，留杀）。
- 验证：`checks/engine/_checks-ai.ts` 新增「进攻窗口下支付会先交多余的桃而不是杀」
  （3 桃 2 杀：有窗口交 2 桃、无窗口交 2 杀）；`probe:general --generals=peixiu,sunquan_sp`
  → 爵制×6、制衡×11，0 失败。
- 未做：`sunquan_sp_zhiheng` 的「弃向」（`zhiheng_down`）AI 仍一律不选——那是纯亏牌，
  只有为了空城/连营这类清空手牌型技能才值得，等出现具体武将再接。
- 待测：这是行为改动（不是补丁实验），对称竞技场测不出增益，需要拿旧代码 worktree 做 A/B 才有结论。

### 2026-12-09 F-251 孙权 / 界孙权【制衡】改按「本回合目标」支付

- 文本依据：`generals.ts` 的 `sunquan_zhiheng` / `sunquan_jing_zhiheng`（弃置任意张牌，然后摸等量牌）。
- 修复前现象：`local-ai-play.ts` 的支付表只取 `junkCardIds`（`keepValue < 60`）与 `surplusCardIds`。
  实测底价最低是闪电 56 / 借刀 58，60 以下只有这两种牌，于是制衡几乎只在手里有闪电时才发动；
  而「多余的桃 / 无懈换一张能打出去的牌」这条常规用法完全不存在。
- 改动：新增 `ai-keep-context.zhihengPayCards(hand, ctx, subject)`：
  废牌优先 → 目标修正后的支付料（`payCostList`，价值 < 80）→ 去重取 3 张。
  硬约束：**能当场造成伤害的牌（杀 / 决斗 / 火攻 / 南蛮 / 万箭）永不做支付料**——换掉就是自断这一刀；
  进攻窗口下第 2 张起的桃（−24）、多余无懈（−18）才进入候选。
- 验证：`probe:general --generals=sunquan,sunquan_jing` → 制衡×35 / ×33（此前几乎为 0）；
  断言「制衡在进攻窗口下交多余的桃、但绝不交杀与决斗」。

### 2026-12-09 F-252 修复制衡两处「报价过了但引擎拒绝」

- 现象（自对弈 60 局，拒绝 8 次）：
  1) `use_skill：本回合弃牌堆为N张，手牌数已与之一致` —— SP孙权「摸向」每阶段限一次（`spZhihengUp`），
     发过之后弃牌堆张数不变，旧报价继续报 → 引擎拒绝。修法：报价加 `spZhihengUp !== true`；
  2) 孙权 / 界孙权制衡没校验 `手牌数 === 本回合弃牌堆张数`（此时无任何选项可用）。
     修法：报价加 `hand.length !== zhPile`。
- 验证：同批种子 2600–2659 复跑 → 拒绝 0 次（原 8 次）；断言「SP孙权制衡摸向发过之后不再报价」。

### 2026-12-09 F-253 修复【辩眉】同阶段重复报价

- 现象：`use_skill：本阶段已发动过【辩眉】`（seed 2618）。
- 根因：报价只看 `onceUsed`（本回合维度），而引擎限制是**本阶段**（`bianmeiPhase`）。
- 修法：报价加 `(active.bianmeiPhase ?? '') !== currentPhaseKey(state)`。
- 验证：同批种子复跑 0 拒绝；本条未单独加断言（由自对弈拒绝计数覆盖），复现条件：
  `npm run repro -- --seed=2618 --pool=brawl --fast`。

### 2026-12-09 F-254 目标定价铺到通用支付层（开关 `experiments.pay_intent`，默认关）——试点结论：没有测量面

- 改动：`local-ai` 的 `lowestValueCards` / `lowestValueCardsWithEquip` 在 `KeepContext.payIntent`
  为真时改用 `payCostList`；`pay_intent` 真的改写了取牌才自报命中（沿用 F-241 的教训，开关必须自报）。
- 实测：`--arena --games=20 --patch=patch-pay-intent.json` → 合计 20 胜 20 负，
  `exp:pay_intent` 命中 **1 / 40 局**。也就是说通用支付层（贯石斧 / 流离 / 救主这类「交一张牌」）
  在整局里几乎不出现「进攻窗口 + 多余桃无懈」的组合。
- 结论：这条铺开没有可测量效应，默认保持关闭；爵制 / 制衡两处显式调用照旧生效（那两处是技能自身的支付结构）。

### 2026-12-09 F-255 废牌线抬到 70（开关 `experiments.junk_line_70`）——同样没有测量面

- 改动：`junkCardIds` 门槛从写死 60 改为参数化（`KeepContext.junkLine` / 武将阵营开关），
  并在命中时自报 `junk_line_70`。
- 实测：`--arena --games=12 --patch=patch-junk-70.json` 两轮（合计 48 局）→ 命中 **0**。
- 原因链：出牌阶段 `keepCtx` 尚未建立，只能靠 `g.faction` 走开关；而 60–70 这一档实际只有铁索 64，
  叠加同花色亲和后基本落在阈值之上，等于抬线也判不出新废牌。
- 结论：废牌阈值这条路（60 / 70）都没有空间，别再在常数上找；真正的缺口是「牌价是静态标量」，
  要改就得拆成「静态底价 + 目标修正」两层，并在出牌入口建立 keep 上下文（那是行为级改动，需 worktree A/B）。

### 2026-12-09 F-256 竞技场结论口径：区分「基线」与「没测到」

- 现象：只带 `experiments` 的开关补丁（`pay_intent` / `junk_line_70`）整批零命中时，
  竞技场判成「基线对称性正常」，并以 `kind: calibrate` 写进 `.batch/arena-history.jsonl`。
  于是一次**根本没生效**的实验被当成 Elo 阶梯的零点。
- 根因：`isBaselineCheck = opts.calibrate ?? (patch.rules.length === 0 && candidateHits === 0)`
  —— 把「补丁为空」和「补丁没命中」写成同一个条件。
- 修法：新增 `checks/engine/arena-verdict.ts` 的纯函数 `arenaVerdict({decided, failures, hasPatchContent,
  calibrate, candidateHits, winRate, pValue})`，输出三档 `baseline | no-hits | candidate`：
  基线只在「补丁完全无内容」或显式 `--calibrate` 时成立；有内容但零命中 → `no-hits`
  （文案：处理组一次都没命中（无测量面）——补丁没生效，不是「无差异」）。
  `_audit.ts` 改用它，流水 `kind` 跟着写 `calibrate` / `no-hits` / `candidate`。
- 顺手清理：历史流水里 4 条被误记成 `calibrate` 的记录（`pay-smoke` / `junk-hitcheck` / `2` / `3`）改回 `no-hits`。
- 验证：`_checks-engine-rules.ts` 新增四条断言（零命中→no-hits、空补丁→baseline、命中且显著→更强、
  命中但样本不足→不下结论），修复前第一条必失败；`--arena --games=4 --patch=patch-pay-intent.json`
  实测输出「无法判定：处理组在整批对局里一次都没命中（无测量面）」。
- 口径写在 `docs/design/test-selfplay.md` 的「结论口径只有三种」。

### 2026-12-09 F-257 牌价值拆两层 + 出牌入口建立 keep 上下文（开关 `keep_ctx_play`，默认关）

- 文本依据 / 口径：牌的价值 = 静态底价（牌本身）+ 目标修正（这回合要干什么）。以前第二层只在
  对牌/应答路径生效，出牌阶段的 `keepValue` 一律是静态底价，废牌线与目标定价在那里等于失效。
- 改动：
  1) `ai-keep-context.ts` 拆出 `keepBaseValue(card)` 与 `keepObjectiveDelta(card, self, ctx)`，
     `contextualKeepValue` 改为「底价 + 目标修正 + 技能/潜袭/同名衰减」；
  2) `local-ai.ts` 新增 `enterPlayKeepContext(state, playerId, selfIndex)` 与 `clearKeepContext()`；
     `aiPlayOne` 入口调用前者，受 `experiments.keep_ctx_play` 控制，一个回合只建一次
     （`hpPressure`/`teamPeaches`/`killWindow` 回合内允许略滞后，`ctx.self` 是对象引用、手牌实时）。
- 验证：
  - 断言「牌价值 = 静态底价 + 目标修正（与旧混合计算等价）」：三种局面 × 五种牌逐项相等；
  - 断言「出牌入口的 keep 上下文由 keep_ctx_play 开关控制」：默认不建，开关打开才建。
- A/B（`--arena --games=100`，100 种子 200 局，开关只给暖方）：100 胜 100 负、50.0%、CI ±7pp、
  `exp:keep_ctx_play` 命中 5677 → **命中率充足但没有可测效应**；单局 2.72 秒（基线 2.17–2.58 秒）。
- 阻塞：`selfplay:bug`（`--patch` 同时套两方）在种子 2800–2819 全部 timeout >30s，而同批种子**不加补丁**时
  20 局 0 超时。按步进日志看，补丁改变了随机轨迹后进入 `predictEnemyTurn` → `guessHand`（手牌猜测）的热路径，
  单步代价涨到秒级。结论：开关保持默认关，先不启用；要用就必须先给手牌猜测加缓存。

### 2026-12-09 F-258 更正 F-257 的「阻塞」判断：慢的是测量路径，不是 keep 上下文

- F-257 曾记录「补丁打开后种子 2800–2819 全部超时，疑似建上下文扰 RNG / 变慢」。本轮逐步排除：
  1) `buildKeepContext` 单次 0–1ms（临时计时）；
  2) 只建不赋值（`KCP_NOSET`）仍然慢（60 步 141s）；
  3) 完全不建（`KCP_OFF` 早退）仍然慢（60 步 150s）；
  4) **换成空补丁**（`{"rules":[],"experiments":{}}`）仍然慢（40 步 140s），而不带 `--patch` 时同种子 7s。
- 结论：只要走 `--patch` 这条测量路径，`_batch-game` 的候选采集就把 `handTendencyOf` / `guessHand` 放大成热点；
  与 `keep_ctx_play` 无关，也与随机轨迹是否被扰动无关。`arena --patch` 实测 2.72 秒/局，说明竞技场路径不受影响。
- 因此「把 `buildKeepContext` 改成免采样」没有必要：新增断言证明它本来就**不消耗随机数**
  （`getRandomCursor()` 调用前后相同，`_checks-ai`）。
- 未结论：`selfplay:bug --patch` 这次的 20 个超时是测量路径的伪影，需要另立一条「带补丁的自对弈采集要复用什么」
  才能判断是否真有退化；在此之前，开关类实验一律以 `--arena` 的 A/B 为准。

### 2026-12-09 F-259 「出牌入口也看目标」A/B 结论：无可测效应（累计 600 局）

- 数据：`--arena --patch=patch-keep-ctx-play.json`
  - 100 种子 / 200 局：100 胜 100 负，50.0%（CI ±7pp），命中 5677；
  - 200 种子 / 400 局（seed 3000 起）：201 胜 199 负，50.2%（CI 45.4–55.1%），Elo +2（−32～+36），命中 3505。
- 合计 301 胜 299 负 = 50.2%，p≈0.92：**判据确实在跑，但对胜负没有可测影响**。
- 口径：`keep_ctx_play` 默认保持关闭；两层结构（`keepBaseValue` + `keepObjectiveDelta`）与
  `enterPlayKeepContext` 留在代码里，供后续「按目标定价」类实验复用（断言已覆盖：两层等价、开关受控、不消耗随机数）。
- 结论：牌价「拆两层」是结构改善，不是强度来源。强度仍只能从技能覆盖与决策类别来。

### 2026-12-09 F-260 P1 第 17 条：SP钟繇【活墨】接线（探针 0 → 48）

- 文本依据（`generals.ts`）：活墨 = 出牌阶段每回合一次，把一张黑色牌扣置于牌堆顶，视为使用一张同花色基本牌
  （杀 / 桃 / 酒），然后从牌堆底摸一张 —— 牌数上是「一换一」，只有缺牌时才有收益。
- 修复前现象：全量 sweep 里 `zhongyao_sp` 的【活墨】零触发（主动技零触发 38 条之一），AI 从不发动。
- 接线三处（外报价 + 两个应答分支，缺一即「发动后一律放弃」）：
  1) `local-ai-play-candidates.ts`：仅当「有黑色手牌」且（手里没有【杀】但射程内有可砍的敌人且自己 ≤2 血或目标 ≤2 血，
     或者自己 ≤2 血且手里没有桃）时报价 54，`burst` 计划；
  2) `ai-respond-targets.ts`：`zhongyao_sp_huomo` 选牌分支交**价值最低**的黑色手牌；
  3) `ai-skill-option.ts`：`zhongyao_sp_huomo_use` 依次取 残血无桃→桃 / 否则杀 / 否则酒；
     `zhongyao_sp_huomo_target` 由 `ai-respond-targets.ts` 挑**体力最低的敌人**。
- 只读探针输出：`npm run probe:general -- --generals=zhongyao_sp --games=3 --fast`
  → 修复前 `活墨×0`；修复后 `活墨×48`，失败 0、拒绝 0。
- 一个形状坑（需记住）：`SKILL_CHOOSE_TARGET` 的应答键是 `data.targetIndices`（数组），
  写成 `payload.targetIndex` 会被引擎以「请选择【杀】的目标」拒绝，随后放弃又被拒（`当前没有待响应的事件`）。
- 改动位置：上述三文件各一处；断言 `_checks-ai.ts`「SP钟繇的【活墨】会进入出牌候选」（构造 1 血无桃局面）。
- 验证命令：`node scripts/run-engine-checks.mjs checks/engine/_checks-ai.ts` 全通过；
  `npm run selfplay:bug -- --from=2900 --count=30` → 完成 30 / 拒绝 0 / 卡死 0 / 超时 0。
- 遗留：SP钟繇的【佐定】【挥毫】在同批探针里仍为 0，属应答/被动层，未在本条处理。

### 2026-12-09 F-261 P1 第 18 条：SP鲁肃【盟谟】接线（探针 0 → 8）+ 一回合一次的自限闸门

- 文本依据（`generals.ts`）：盟谟 = 将手牌弃至与一名其他角色等量，视为使用一张【无懈可击】并与其交换区域内的牌。
- 修复前现象：全量 sweep 里 `lusu_sp` 的【盟谟】零触发。
- 接线：`local-ai-play-candidates.ts` 报价（条件：对方装备区净赚 ≥25、手牌张数差 ≤1、取装备最肥的敌人），
  `ai-respond-targets.ts` 两个应答分支（选目标按装备价值、`lusu_sp_mengmo_discard` 交最低价值的几张）。
- 一次反转：第一版没有使用次数闸门，3 局探针里有一局与同一个敌人来回换 **3944 次**、跑成死局
  （文本没有「每回合限一次」，引擎合法放行）。加 AI 侧「势力|回合序号」闸门后：`盟谟×8`，0 失败，平均步数 223。
- 改动位置：`local-ai-play-candidates.ts`（报价 + `mengmoTurnKey`）、`ai-respond-targets.ts`（两分支）；
  断言 `_checks-ai.ts`「SP鲁肃的【盟谟】会进入出牌候选」（构造对面一把麒麟弓）。
- 验证：`_checks-ai.ts` 全通过；`selfplay:bug 2930–2959` → 完成 30 / 拒绝 0。
- **口径变更（用户 2026-12-09 确认「完善盟谟」）**：文本里的「视为使用一张【无懈可击】」原来没有实现，只在出牌阶段换区域。
  现改为**只在无懈窗口应答**：`respond-batch.ts` 新增 `skillId === 'lusu_sp_mengmo'` 分支（带 `targetIndex`），
  一次做完「视为无懈（翻转抵消状态、记 `lastNegateBySkill`）→ 弃至与目标等量 → 与其换区」；
  出牌阶段的 `registerSkillHandler(MENGMO)` 与 `_target`/`_discard` 两段应答全部删除。
  新文件 `mengmo-swap.ts`（`swapAreas`/`applyMengmoSwap`/`mengmoTargetIndices`，刻意不 import 技能包以防循环依赖）。
  AI 侧报价块与 `mengmoTurnKey` 删除，改为 `local-ai.ts` negate 段里的 `mengmoIndex` 分支（门槛 `gain>=20 && negateValue>=negateThreshold`）。
  人类玩家侧：`GamePage.tsx` 无懈面板新增 `mengmoPartners` + 按目标展开的「盟谟（与X换手牌与装备）」按钮。
  探针 `--generals=lusu_sp`：`盟谟×3`（无懈路径），0 失败。
- 遗留（待拍板）：盟谟的「弃至等量」现由引擎按点数从低到高自动挑牌（人类玩家没有选牌机会），
  做成交互式选牌会把无懈窗口拆成两段响应，先按自动处理。

### 2026-12-09 F-262 【募讨】把【火杀】【雷杀】误当【杀】：AI 与引擎合法性不一致

- 现象：`selfplay:bug 2930–2959` 出现 2 次拒绝，`use_skill：该角色手牌中没有【杀】`（seed 2936）。
- 定因（只读探针）：在引擎拒绝分支里临时打印被检查的角色，得到 `神刘备/3/dodge|fire_slash|thunder_slash`；
  引擎 `runBaoxinTaotao` 用 `c.name === BasicCardName.ATTACK` 过滤，只认字面【杀】；
  AI 侧用 `isSlash` 挑目标和数张数，把【火杀】【雷杀】也算了进来。
- 归属：这是「AI 与引擎合法性不一致」，不是技能结算 bug；按纪律不擅自改技能实现，先把 AI 对齐引擎。
- 改动位置：`local-ai-play-candidates.ts` 的募讨候选改为按字面 `ATTACK` 计数、并在执行那一刻重算目标
  （目标可能在本回合前一步被【决斗】/【借刀】消耗掉，报价时算得出、执行时已经没了），算不出来就返回 false
  让 `playTail` 落到下一个动作，而不是整条被拒。
- 断言：`_checks-ai.ts`「鲍信的【募讨】不把【火杀】当【杀】」（负例；修复前会报价）。
- 验证：`repro --seed=2936` → 拒绝 0；`selfplay:bug 2930–2959` 与 `2960–2999` → 合计 70 局、
  完成 70 / 卡死 0 / 异常 0 / 超时 0 / 崩溃 0 / 拒绝 0。
- **口径变更（用户 2026-12-09 确认「募讨：【杀】包含火杀、雷杀」）**：引擎按牌名族取【杀】，
  `skill-resolve.ts` 两处 `c.name === BasicCardName.ATTACK` 改为 `isSlashName`（含普通杀 / 火杀 / 雷杀 / 冰杀 / 刺杀），
  AI 侧 `slashCount` 同步改回 `isSlash`；断言反转为「鲍信的【募讨】把【火杀】也算作【杀】」（修复前会不报价）。

### 2026-12-09 F-263 P1 第 19 条：徐母【☆严教】接线（探针 0 → 36）

- 文本依据（`generals.ts`）：出牌阶段限一次，选一名其他角色，亮出牌堆顶四张，双方把这些牌等分成点数之和相等的两组各取一组，未分组的弃掉；未分组张数 >1 时本回合手牌上限 −1。
- 接线：`local-ai-play-candidates.ts` 报价 48（只要有队友；目标指向敌人等于白送一半牌），
  `ai-respond-targets.ts` 的 `xumu_yanjiao_target` 挑「手牌最少的队友」。
- 只读探针：`probe:general -- --generals=xumu --games=2 --fast` → `☆严教×36`（修复前显示 0，见 F-264）。
- 断言：`_checks-ai.ts`「徐母的【严教】会进入出牌候选」；`selfplay:bug 3000–3029` → 完成 30 / 拒绝 0。
- 遗留：徐母的【嚣獚】【☆挑衅】仍为 0（嚣獚在队列里；☆挑衅是另一个未接的主动技）。

### 2026-12-09 F-264 探针口径 bug：「☆/★」前缀让技能名永远匹配不到（主动技零触发清单被高估）

- 现象：徐母的两条 ☆ 技能（☆严教、☆挑衅）以及嚣獚被列为「主动技零触发、疑似未接入」，
  但调试打印显示 `useSkill('xumu_yanjiao')` 返回 true（引擎已接受、日志已写）。
- 根因：`_general-probe.ts` 用 `【${skill.name}】` 在全量日志里做 token 计数，而 `generals.ts` 里这类技能名带
  `☆`/`★` 前缀，引擎日志写的是去掉标记的名字 → 计数恒为 0。
- 修复：token 改成 `【${skill.name.replace(/^[☆★]+/, '')}】`，并注释说明为什么不能直接用定义名。
- 影响面：此前全量 sweep 的「89 名武将至少一条技能零触发 / 主动技零触发 38 条」里，凡是 ☆/★ 前缀的技能都是假阴性；
  已重跑 `--limit=500 --games=2 --fast` 到 `.batch/probe-sweep2.log` 重新出清单（数字以新日志为准）。
- 回归命令：`probe:general -- --generals=xumu --games=2 --fast` 必须出现 `☆严教×>0`。

### 2026-12-09 F-265 新口径全量 sweep 结果 + 三处类型漏网（PlanKind / EquipSlot / GeneralInstance）

- 全量 `probe:general -- --limit=500 --games=2 --fast` 落到 `.batch/probe-sweep2.log`（口径修好后的第一次全量）。
  「主动技零触发」从旧的 38 条降到 **20 条**（分属 18 行，`嚣獚 ☆挑衅`、`辩眉 营盈` 各一行两条）：
  崇信、金烬、定叛、激将、斩钉、断发、平讨、神愤、轻袭、奋剑、奋迅、长标、神君、攒和、嚣獚、☆挑衅、捐往、辩眉、营盈、踏浪。
  其中 辩眉（结构罕触发）、攒和/捐往/嚣獚/踏浪 已在待办队列，其余 14 条是本轮新暴露的。
- 类型漏网：本轮接线时写出的 `offer(..., ['kill'])` / `['support']` 不是 `PlanKind` 成员（`'value'|'control'|'burst'|'defense'`），
  esbuild 不做类型检查所以运行时无感、`npx tsc` 才报错；已分别改为 `value`/`control`。
  `ai-skill-option.ts` 补 `EquipSlot` import（`option.action as EquipSlot` 与 `'decline'` 比较被 tsc 判为无重叠，
  改成先取 `string` 再窄化）；`local-ai.ts` 补 `GeneralInstance` import。
  结论：**新写的 offer 之后要跑一次 `npx tsc --noEmit`**，否则 `npm run check` 之外的漏网要等到别人才暴露。
- 补充：这份清单里的断发、平讨、定叛、斩钉已在本轮接线（F-266/F-267/F-268/F-270），剩 16 条仍待处理。
- 验证：`npx tsc --noEmit -p client/tsconfig.json` → 0 error；`_checks-ai.ts` 全通过；
  `selfplay:bug 3020–3059` → 完成 40 / 拒绝 0 / 卡死 0 / 超时 0。

### 2026-12-09 F-266 P1 第 20 条：周鲂【断发】接线（探针 0 → 7）

- 文本依据：出牌阶段弃任意张黑色牌再摸等量，本阶段总张数不超过体力上限（`generals.ts`）。
- 接线：`local-ai-play-candidates.ts` 只把 70 分以下的黑牌交出去（桃/无懈/杀都在基准之上，不会被换掉），
  每次最多交到「体力上限 − 本阶段已弃数」，分数 `26 + 张数×3`。
- 只读探针：`probe:general -- --generals=zhoufang --games=3 --fast` → `断发×7`（修复前 0）。
- 断言：`_checks-ai.ts`「周鲂的【断发】会用黑废牌换牌」「周鲂的【断发】不拿桃和杀去换」。

### 2026-12-09 F-267 P1 第 21 条：闪孙坚【平讨】接线（探针 0 → 4）

- 文本依据：出牌阶段限一次，令一名其他角色二选一——交给你一张牌（你本回合下一张【杀】可多指定一个目标），
  或者你视为对其使用一张【杀】（有次数限制）。
- 两条对我们都是白赚，所以报价条件只要「目标手里有牌或血不多」；目标挑体力最低的敌人。
- 被问的一方（`ai-skill-option.ts` 的 `sunjian_shan_pingtao_choice`）：对方是敌人时先给 64 分以下的废牌，
  没有废牌且手里有闪、体力 ≥2 才接这一刀；发起者是队友则一律给牌。
- 只读探针：`probe:general -- --generals=sunjian_shan --games=3 --fast` → `平讨×4`。
- 断言：「闪孙坚的【平讨】会进入出牌候选」「被【平讨】时：手里有废牌就给牌，只有闪才接杀」。

### 2026-12-09 F-268 定叛的可用次数恒为 0：类别记账被恃才独占（引擎改动，已确认）

- 现象：`probe:general -- --generals=buzhi` 里 `定叛×0`，且调试打印显示 `usedCardCategories` 恒为空。
- 根因：本回合用过的牌的类别只在**恃才（许攸）**的分支里记录（`card-play.ts`），
  而定叛的「出牌阶段限 X 次，X 为使用过的类别数」读的是同一个字段 → 对任何非许攸武将恒为 0。
- 修复：把类别记账提到恃才判断之外（先算 `newCategory` 并写入，恃才只读这个结果），
  恃才的「与已用类别都不同」语义不变。
- 归属：这是「技能实现缺一条通用记账」，不是 AI 漏接；改完后 AI 侧（`local-ai-play.ts` 旧块 +
  `local-ai-play-candidates.ts` 新块）立刻能发。****作者 2026-12-09 确认保留。**
- 只读探针：`定叛×63`（修复前 0），失败 0。
- 断言：`_checks-engine-rules.ts`「非恃才武将也会记账本回合用过的牌的类别」「本回合用过牌后【定叛】可以发动」；
  `_checks-ai.ts`「步骘的【定叛】在本回合用过牌后会进入出牌候选」「被【定叛】时：1 血宁可丢牌、掉不了血时宁可收回装备挨一下」。

### 2026-12-09 F-269 英魂弃牌把「已无牌的目标」拒成 4 连拒（引擎改动，已确认）

- 现象：`selfplay:bug 3060–3099` 的 seed 3092 出现 4 次拒绝：`respond：需要弃1张牌（当前选了0张）`。
- 根因：英魂发弃牌询问时按「当时的手牌+装备」把 `discardCount` 封顶，但目标可能在响应前阵亡、
  牌已进弃牌堆；响应侧仍按旧值校验 → 永远过不去。
- 修复：`respond.ts` 的 `SKILL_YINGHUN_DISCARD` 分支在「要求 0 张之外」补一个例外——
  目标手牌与装备合计为 0 时放行。****作者 2026-12-09 确认保留。**
- 验证：`repro --seed=3092` 拒绝 4 → 0；`selfplay:bug 3060–3099` → 完成 40 / 拒绝 0。
- 断言：`_checks-engine-rules.ts`「英魂：目标手上已无牌时弃 0 张不被拒」。

### 2026-12-09 F-270 P1 第 22 条：族吴班【斩钉】接线修正（探针 0 → 12）

- 现象：`斩钉` 已有报价块，但门槛写成 `keepValue(zdJunk) <= 8`，实测最低牌价是 56（闪电），永远不成立。
- 修正：材料门槛改成 70 分以下；只在「手里没有真【杀】」时报价（已经有【杀】就是拿一张牌换掉本来就有的一刀）。
- 位置从 `local-ai-play.ts` 移到 `local-ai-play-candidates.ts`（外价层），避免两层各报一条。
- 只读探针：`--generals=wuban_zu` → `斩钉×12`。
- 断言：「族吴班的【斩钉】在没有【杀】时把废牌当【杀】」「族吴班的【斩钉】在手里已有【杀】时不报价」。

### 2026-12-09 F-271 P1 第 23 条：界祝融【长标】接线（探针 0 → 6）+ 次数额度闸门

- 文本依据：出牌阶段限一次，将任意张手牌当一张无距离限制的【杀】使用；造成过伤害则本阶段结束摸等量。
- 接线：只把 70 分以下的牌当材料；只在「手里没有真【杀】」或「敌人在射程外」时报价（否则等于拿牌换掉本来就有的一刀）。
- 一次反转：第一版没有挡【杀】次数额度，`selfplay:bug 3140–3179` 冒出 3 次
  `use_skill：每回合最多使用 1 张【杀】`——长标按普通杀结算、占次数。补 `state.attackUsedThisTurn < slashQuota(state, active)`
  之后同批 0 拒绝，探针 6 次（比不加闸门时的量更少，但都是能真正打出去的）。
- 断言：`_checks-ai.ts`「界祝融的【长标】在敌人射程外时把废牌当【杀】」。
- 教训：任何「视为使用【杀】」的技能都要先问「占不占次数额度」，否则报价合法、结算必被拒。

### 2026-12-09 F-272 P1 第 24 条：SP许攸【轻袭】接线（探针仍 0：受势力限制）

- 文本依据：群势力技，出牌阶段对每名角色限一次，选择一名手牌数小于你的角色，把手牌弃至与其相同，
  然后视为对其使用一张无次数距离限制的刺【杀】。
- 接线：报价按「差额张数 ≤3 且这些牌合计 ≤150 分」判断（引擎自动挑最低价值的几张），
  同阶段对同一目标只报一次（按 `qingxiPhaseKey` / `qingxiTargets` 复刻引擎的限次）。
- 只读探针：`--generals=xuyou_sp` → `轻袭×0`。原因不是接线：SP许攸默认曹操**魏**势力，
  而【轻袭】要求**群**，只能用【离叛】改势力。断言 `_checks-ai.ts`「SP许攸的【轻袭】在群势力下会进入出牌候选」
  直接构造 `kingdomOverride='qun'`，钉住接线本身。
- 待办：把「离叛选势力」纳入 AI 的目标权衡（改群可解锁轻袭 + 额外出牌阶段，代价是结算时同势力角色可以用【决斗】反打）。

### 2026-12-09 F-273 P1 第 25 条：丁奉【奋迅】接线（探针 0 → 34；界丁奉 0 → 6）

- 文本依据：出牌阶段限一次，令本回合与一名其他角色的距离视为 1；直到回合结束若未对其造成过伤害，你弃一张牌
  （界丁奉无此代价，引擎用 `fenxunNoPenalty` 区分）。
- 接线：只在「手里有【杀】且目标在射程外」时报价——否则等于白挂一个「没打中就弃牌」的赌注；目标挑射程外体力最低的。
  两个 id（`dingfeng_fenxun` / `dingfeng_jie_fenxun`）各报一条，`onceUsed` 按 id 分别判断。
- 只读探针：`--generals=dingfeng,dingfeng_jie` → `奋迅×34` / `奋迅×6`。
- 断言：「丁奉的【奋迅】在敌人射程外时会进入出牌候选」；`selfplay:bug 3220–3259` → 完成 40 / 拒绝 0。

### 2026-12-09 F-274 乱斗池：小乔【天香】改回转移伤害 / 公孙渊换界版【怀异】/ 岑昏体力 4（P3，已实现）

- 文本依据（作者原话）：
  - 小乔【天香】：当你受到伤害时，你可以弃置一张红桃手牌并选择一名其他角色。若如此做，你将此伤害转移给该角色，然后其摸X张牌（X为该角色已损失的体力值）。
  - 界公孙渊【怀异】：出牌阶段限一次，你可以展示所有手牌，若包含：一种颜色，你摸一张牌，然后此技能本阶段改为“出牌阶段限两次”；两种颜色，你弃置其中一种颜色的所有牌，获得至多X名角色的各一张牌（X为你以此法弃置的手牌数），然后若你获得的牌大于一张，你失去1点体力。
  - 岑昏：体力上限 3 → 4。
- 修复前现象：`xiaoqiao_tianxiang` 的文本与结算都写成了界版「防止伤害 + 二选一（受到 1 点伤害 / 失去 1 点体力并获得弃牌）」，普通小乔的伤害实际上被防止成固定 1 点，且不按目标已损失体力摸牌；乱斗池只有本体公孙渊，`gongsunyuan_huaiyi` 遇单一颜色直接报「手牌须包含两种颜色」。
- 实现：
  - `respond.ts` 新增 `resolveXiaoqiaoTianxiangTransfer`：把这次伤害按原值、原来源整份转给目标，再按目标已损失体力摸牌（不设 5 张上限）；`pushTianxiangChoose` 与 `SKILL_TIANXIANG_CHOOSE` 对「非界小乔」直接走该函数，界小乔仍走 `SKILL_TIANXIANG_OPTION` 二选一。
  - 新增 `gongsunyuan_jie`（界公孙渊）与 `gongsunyuan_jie_huaiyi`；因文本与机制都不同于本体，按变体规则登记进 `SEPARATE_BASE_SKILL_IDS`。乱斗池用 `gongsunyuan_jie` 顶替 `gongsunyuan`（本体定义保留：爬塔辽东战役仍取本体）。
  - `useCaseGongsunyuanJieHuaiyi`：一种颜色 → 摸 1 张并把本阶段上限写成 2（`huaiyiUsesPhase` / `huaiyiLimitPhase`，出牌阶段开始重置）；两种颜色 → 复用本体弃色 + 选至多 X 人各取一张 + 多于一张失 1 体力。`options.ts` 的弃色处理器抽成 `huaiyiColorOption`，两个 id 共用。
  - AI / 界面接线：`ai-skill-option.ts`、`ai-respond-targets.ts`、`respond-target-pick.ts`、`local-ai-play.ts`、`local-ai.ts`、`hand-tendency.ts`、`skill-buttons.ts`、`ai-taunt.ts`、`general-meta.ts`、`general-archetypes.ts` 均补界公孙渊；`generalImages.ts` 指到新增的 `gongsunyuan_jie.webp`。
  - 岑昏 `maxHp` 3 → 4。
- 只读探针：`_checks-skills-1.ts` 新断言块（见下）全绿；改前该块第一条即报 `hand=2`（未摸牌）。
- 断言（`_checks-skills-1.ts`）：
  - 天香把伤害整份转给目标 / 不再走「二选一」后续 / 目标按已损失体力摸等量的牌。
  - 怀异一种颜色：摸一张牌、本阶段改为限两次；两种颜色：询问红黑数 → 弃红后可选至多 2 名 → 拿到两张 → 失 1 体力；本阶段最多两次。
  - 岑昏体力上限为 4；乱斗池已换入界公孙渊。
- 验证命令：`npx tsc -b --pretty false` 通过（`_checks-ai.ts` 那处并行批次的隐式 any 已顺手补类型）；`_checks-skills-1`、`_variant-check`、`_images-check`、`_checks-engine-rules` 全绿；`selfplay:bug --from=4820 --count=20 --generals=xiaoqiao_jie,gongsunyuan_jie,cehun` 完成 20 / 卡死 0 / 超时 0 / 拒绝 0（普通小乔不在乱斗池，池内只有界小乔，故用小乔的池内 id 覆盖怀异与岑昏）。
- 未完成：`generals-tags.xlsx` 已把「公孙渊」行改名为「界公孙渊」，但并行批次新增的 7 名武将（皇甫嵩 / 董白 / 谋孟获 / 高定 / 孙资刘放 / 李异谢旌 / 留赞）尚无标签行，`npm run tags:gen` 拒绝生成，故 `general-tags.ts` 仍是旧快照；等那批补行后重跑即可。

### 2026-12-09 F-275 P1 第 26 条：界刘备【激将】接线 + 探针主帅技自动选座（探针 0 → 62）

- 文本依据：主公技，当你需要使用或打出一张【杀】时，你可以令其他同势力角色选择是否打出一张【杀】（视为由你使用或打出）。
- 接线：外报价只在「自己在主帅位、有能出【杀】的边锋、目标非同势力、本回合【杀】额度未用完」时报；射程外有敌人或自己没有【杀】时，
  边锋池取「手里可能有杀」的敌方阵营不成立，故改取己方边锋（`jjFlankHasSlash` 用 `seatRole !== COMMANDER` 判定）。
- 只读探针：`--generals=liubei_jie` → `激将×62`（此前恒为 0）。
- 探针口径修复（与 ☆/★ 前缀同一类假阴性）：探针默认座位是 `flank`，而主帅技（`commanderOnly`）在边锋位根本无法发动。
  未显式传 `--seat` 时按技能定义自动放主帅位；`--seat=flank/commander` 仍可覆盖。
- 断言：`_checks-ai` 现有激将候选断言随探针座位口径一起生效；`selfplay:bug 3240–3299` → 完成 60 / 拒绝 0。

### 2026-12-09 F-276 P1 第 27 条：族陈泰【奋剑】接线（探针 0 → 70 / 6 局）

- 文本依据：出牌阶段每项限一次，可以视为对一名角色使用一张不计入次数限制的【杀】；该角色攻击范围须小于 / 等于 / 大于你；
  若选择角色与上次不同，须先弃置一张牌；此【杀】造成伤害后，本回合攻击范围 -1。
- 接线：外报价按「射程内、威胁最高」挑目标，并按双方攻击范围算出唯一可用的比较项；首次选目标不弃牌，
  换目标只在手里有 ≤60 分的废牌时报价（否则等于拿好牌换一刀）。内应答新增 `chentai_zu_fenjian_choice` 分支，直接选可用项。
- 只读探针：`--generals=chentai_zu --games=6` → `奋剑×70`（改前 0）。
- 断言：「族陈泰的【奋剑】会进入出牌候选」「【奋剑】被问比较项时选可用项，不会一律不选」。
- 验证：`selfplay:bug 3240–3299`（含奋剑改动）完成 60 / 拒绝 0；`_checks-ai` 全绿。

### 2026-12-09 F-277 P1 第 28 条：羊祜【崇信】接线（探针 0 → 64，日志补技能标签后转正）

- 文本依据：出牌阶段限一次，你可以令一名有手牌的其他角色与你各重铸一张牌。
- 接线：外报价只在「手里有 ≤60 分废牌 + 有带手牌的其他角色」时报，优先队友（互换重铸对双方都是换掉废牌，给敌人换牌是净亏）；
  内应答新增 `yanghu_chongxin_recast` 分支，被问的一方永远交自己最便宜的牌，绝不重铸桃/闪。
- 实测：自建探针（`.batch/cx-probe.ts`，同一套 forcedSetup）4 局 → 每局「重铸」日志 8–31 条、拒绝 0，
  说明技能在对局里确实在跑；但探针按 `【崇信】` 计数，而引擎 `recastYanghuCard` 只写「【羊祜】重铸X，摸了N张牌」，
  **不带技能名 → 探针永远显示 0**。这是继 ☆/★ 前缀、主帅座位之后的第三类探针假阴性。
- 断言：「羊祜的【崇信】在手牌有废牌时会进入出牌候选」「被【崇信】要求在重铸时交废牌（不会重铸桃/闪）」。
- 待作者确认（引擎改动，未擅自改）：`respond-tail.ts:1096` 的日志是否补上【崇信】标签，补上后探针才能给出真实数字。

### 2026-12-10 F-278 神吕布【狂暴】② 记账位置错了 → 【神愤】在正常对局里凑不到 6 枚“暴怒”

- 文本依据（`generals.ts` 神吕布【狂暴】）：锁定技，①游戏开始时你获得 2 枚“暴怒”标记；②**当你造成或受到 1 点伤害后，你获得 1 枚“暴怒”标记**。
- 修复前现象：②的记账写在 `damage-triggers.ts` 的 `triggerDamagePassiveSkills` 里，而那个函数只有「伤害致濒死」这条管线会调用
  （`dying.ts` / `respond-confirm.ts`）；非致命伤害一条都不加。开局 +2 之后标记再无进项，【神愤】的 6 枚门槛在正常对局里不可达。
- 只读探针（改前）：`--generals=lvbu_shen --games=10` → `狂暴×49 / 无前×98 / 神愤×0`。
- 改动位置：
  - `brawl29-skills.ts`：把 ② 迁到 `registerDamageAftershock('afterDamageAny', 60, …)`——这个锚点在 `damage.ts:973` 对每一处伤害都会跑
    （含致命伤，所以不必再保留濒死管线那份）；造成方与受伤方各自按 `amount` 加标记，并写「【狂暴】获得N枚“暴怒”」日志。
  - `damage-triggers.ts`：删掉原来那段（只留注释说明已迁走），避免濒死伤害被两份同时记一次。
- 断言（`_checks-engine-rules.ts`）：`狂暴：造成 1 点非致命伤害后获得 1 枚“暴怒”`、`狂暴：受到 2 点伤害后获得 2 枚“暴怒”`。
- 只读探针（改后）：`--generals=lvbu_shen --games=6` → `狂暴×132 / 无前×51 / 神愤×101`（101 是按行计数，含每名受击角色的结算日志，实际每次发动 1 条主日志）。

### 2026-12-10 F-280 神吕布 AI：把“暴怒”当【神愤】的专用资源，并按敌我净账决定发不发

- 编号说明：第十七批的并行改动已占用 F-279，本条改用 F-280。
- 修正前的两个口径问题：
  - 【无前】只要求 ≥2 枚标记，AI 每回合都花 2 枚去破防具，标记永远攒不到 6；【神愤】整局零发动。
  - 【神愤】的旧评分只算「敌人挨打」，没算它把**队友一起拆**（文本是「所有其他角色」）与翻面的代价。
- 改动（`local-ai-play.ts`）：
  - 【无前】加「留标记」闸门：本阶段还没发过神愤、场上 ≥2 个敌人、标记在 2..7 枚之间时不报——把 6 枚留给【神愤】，8 枚以上才两边都发得起。
  - 【神愤】评分改为 `40 + (敌人损失 − 队友损失) / 8`，损失 = 装备价值 + min(4, 手牌)*45 + 濒死风险 60；只有净账为正才报。
  - 删除 `local-ai-play-candidates.ts` 里重复的那份神愤报价（同一动作报两次会互相抢执行）。
- 断言（`_checks-ai.ts`）：`暴怒标记快到 6 枚时不再拿去【无前】`、`神吕布的【神愤】在敌人资产明显占优时会进入出牌候选`。

### 2026-12-10 F-281 羊祜：崇信日志补技能标签（探针 0 → 64）

- 修复前现象：`recastYanghuCard`（`respond-tail.ts`）只写「【羊祜】重铸X，摸了N张牌」，不带技能名，
  探针按 `【崇信】` 计数永远是 0；实测 4 局每局「重铸」日志 8–31 条、拒绝 0，技能其实一直在跑。
- 改动：日志改为「【羊祜】【崇信】重铸X，摸了N张牌」。这是继 ☆/★ 前缀、主帅座位之后的第三类探针假阴性（引擎日志不带技能标签）。
- 只读探针：`--generals=yanghu --games=6` → `崇信×64`（改前 0）。
- 断言：`羊祜的【崇信】在手牌有废牌时会进入出牌候选`、`被【崇信】要求在重铸时交废牌（不会重铸桃/闪）`。


### 2026-12-10 F-279 乱斗池第十七批：7 名武将 13 个技能落地（焰靖/奋钺 · 连诛/黠慧 · 击虚/再砺 · 叛探/蛮异 · 勤慎/伪谠 · 斗阵 · 奋音/力激）

- 文本依据（作者逐条给出，`generals.ts` 为准）：皇甫嵩【焰靖】准备阶段指定一名其他角色造成 1 点火焰伤害，并跳过双方各 X 个阶段（X 为其体力值），【奋钺】转换技，回合结束若本回合自己受伤或有角色受过属性伤害可选阳摸两张 / 阴使用一张；董白【连诛】交一张黑色牌给其他角色，其选择令董白摸两张或自己弃两张，未横置可续、选择不同则横置，【黠慧】黑色牌不计手牌上限、其他角色获得的黑牌打“黠慧”标记，体力值减少前不能使用 / 打出 / 弃置；谋孟获【击虚】观看并交换目标一张手牌、能响应则摸两张，伤害后再把任意张牌当【决斗】，【再砺】弃牌堆【杀】数等于已损体力时转移并重置【击虚】；高定【叛探】将一张牌当【知己知彼】，含伤害牌摸一、同名视为【决斗】、两者兼有变更势力，【蛮异】结束阶段三选一含背水；孙资刘放【勤慎】按本回合未进弃牌堆的花色数摸牌，【伪谠】其他角色结束阶段按字数置牌堆底并取同字数牌；李异谢旌【斗阵】转换技锁定技，阳黑基本牌当【决斗】并获目标一张牌、阴红基本牌当【杀】且无次数限制；留赞【奋音】每种花色本回合首次进弃牌堆摸一张，【力激】按本回合弃牌数 /8（存活 <5 则 /4）的次数上限弃一张造成 1 点伤害。
- 只读探针（改前）：`node scripts/run-engine-checks.mjs checks/engine/_checks-generals17.ts` → 13 组 21 项失败。共同根因是选择目标响应读 `targetIndex`，而 `askChooseTarget` 写的是 `candidateIndices`、通用分发只给 `targetIndices`，所以 击虚 / 再砺 / 叛探 / 蛮异 / 力激 / 连诛 的选目标一律判非法、pending 卡住。
- 改动位置：
  - `client/src/engine/game-actions/{generals17-shared,huangfusong-skills,dongbai-skills,menghuo-mou-skills,gaoding-skills,sunziliufang-skills,liyixiejing-skills,liuzan-skills}.ts`（新建；按武将建包，不占批次号）。
  - 选目标读取统一为 `(data.targetIndices ?? [])[0] ?? (data.targetIndex as number | undefined)`（6 个包里 11 处）。
  - 黠慧锁定抽到 `legal-gates.ts` 的 `xiahuiLocksCard`：使用在 `card-use.ts`、打出在 `respond.ts`（复难旁边，展示阶段排除）、弃置在 `turn-discard-phase.ts` 的 `handleDiscard`、拆牌在 `respond-confirm.ts`（顺手牵羊是获得，不受限）。
  - 斗阵打出侧改用 `legal-gates.ts` 的 `registerSlashConversion` 登记「阴面红基本牌当【杀】」，并在 `card-play-tail.ts` 的 `isCardUsableAsAttack` 认这条转化；「你的回合内」由 `turn-start-phase.ts` 的 `noteDouzhenTurnStart` 与 `turn-end-phase.ts` 的 `clearDouzhenTurn` 维护 `douzhenActive`。
  - 引擎装配：`skill-packs-load.ts` / `skill-packages.ts`（`initGenerals17Shared`）/ `game-actions/index.ts`（`useVirtualDuel` 注入）。
  - AI：`local-ai.ts` 的 `SKILL_SCORE` 补第十七批 13 条报价。
  - 定位与流派：`general-meta.ts`（`GENERAL_ROLES`）新增 7 条主职责；`general-archetypes.ts` 按流派各补一行（皇甫嵩 直伤/技能直伤、董白 牌差/破坏手牌、谋孟获 菜刀/多刀、高定 控制/影响手牌、孙资刘放 辅助/条件补牌、李异谢旌 直伤/决斗、留赞 牌差/多摸牌）。
  - 校准表：`docs/武将标签/generals-tags.xlsx` 补 7 行（十维 + 13 个位置分缓存列按权重公式算出），`npm run tags:gen` 重新生成 `general-tags.ts`（369 名）。
  - 流派检查基线：`_archetypes-check.ts` 的 `EXPECTED` / `EXPECTED_TAGS` / 主分类指纹同步（416 → 424 条，指纹 c314093e）。**注意：基线原本少算了 1 条**——工作区里已有的`界公孙渊`补登（控制/减少手牌）未同步基线，这次一并补上。
  - 原画：`client/public/generals/` 下 7 张 png/jpg 转成 webp（质量 92），并在 `src/data/generalImages.ts` 登记映射；原始文件移到 `.batch/portraits-originals/` 留底，未删除。
  - 文档：`npm run map:anchors` 刷新 `docs/design/arch-trigger-model.md` 锚点表（179 行）。
- 断言（`_checks-generals17.ts`，已在 `checks-manifest.json` 登记）：焰靖阶段跳过、奋钺阴阳、连诛交牌/重复流程、黠慧手牌上限 + 使用/打出/弃置三条路与体力解锁、击虚换牌摸二、再砺重置、叛探改势力、蛮异背水、勤慎缺失花色、伪谠字数置换、斗阵两仪与打出转化、奋音花色去重、力激次数上限、池内登记。
- 已知口径：焰靖「第 X 个阶段」按判定=1…结束=5 逐项跳过（X 取伤害后体力值上限 5），延时锦囊按 `skipJudge` 留原处；连诛「弃置两张」落地为目标自己弃，且优先挑未打标的牌。
- 验证：`_checks-generals17.ts` 全绿；`tsc --noEmit` 仅剩全仓既有的 `_checks-ai.ts(820,59)` 隐式 any；除 `_checks-brawl29.ts` 外清单全部通过。
- 遗留（不属本批）：`_checks-brawl29.ts`「神愤：移去 6 枚暴怒」现为 5，来自工作区未提交的【狂暴】②`afterDamageAny` 改动（神愤自身伤害会再加标记），需改动作者决定是修断言还是收窄触发范围；AI 报价（确认层 / 出招候选 / 选目标 / 选牌）由 F-283 补齐。




### 2026-12-10 F-282 第 29~31 条：徐母【嚣獚】/【挑衅】、王浚【踏浪】接线 + 崇信「目标选成自己」修复

- 文本依据（`generals.ts`）：
  - 嚣獚：出牌阶段限一次或造成伤害后，可对一名手牌数大于体力值的其他角色发动“挑衅”；若其因此使用【杀】，下次【严教】额外亮一张。
  - ☆挑衅：出牌阶段限一次，选择一名攻击范围含你的角色，除非其对你使用【杀】，否则你弃置其一张牌。
  - 踏浪：摸牌阶段，可改为与手牌多你一张的角色交换手牌并重复。
- 接线：
  - 嚣獚（`local-ai-play-candidates.ts`）：只在「有敌人手牌 > 体力、自己 ≥2 血」时报价，分数随差额递增；
    选目标分支 `xumu_xiaohuang_target` 挑「手牌 − 体力」差额最大的敌人。
  - ☆挑衅：引擎侧原来**没有裸 tiaoxin 的处理器**（只有 jiangwei_tiaoxin），徐母这条技能是死的，AI 报价会直接报「未知技能：tiaoxin」。已在 skill-use.ts 里把 tiaoxin 接到同一份 useCaseJiangweiTiaoxin（文本与姜维基础挑衅一致），一次发动按各自的技能 id 记。AI 侧只对「空手（只能白掉装备）」或「手牌 ≤2 且自己手里有闪」的敌人报价；它与嚣獚共用同一段挑衅流程，
    嚣獚先发就把这条路吃掉**（嚣獚还额外给严教加亮牌，严格更优），所以探针里 ☆挑衅 长期为 0 属于结构性的，
    不是没接线——嚣獚没目标时它才会发。
  - 踏浪（`ai-respond-branches.ts`）：`wangjun_talang_use` 一律先看能不能换队友——换队友永远值；
    只有手牌平均价值 ≤55（全是废牌）才愿意跟敌人换，否则宁可正常摸两张。
- 只读探针：`--generals=xumu --games=20` → `嚣獚×68 / 舌耕×110 / ☆严教×450 / ☆挑衅×0`（☆挑衅见上）；
  `--generals=wangjun --games=6` → `踏浪×55 / 乘流×82`。
- 另一处修复（崇信）：`myGenerals` 把自己也算在队友里，`cxPartner` 可能选到自己 → 引擎判「请选择一名有手牌的其他角色」，
  候选整条作废（seed 3404 过滤池 `--generals=yanghu` 连拒 11 次）。改为排除 `self`，队友优先、没有队友才给敌人。
- 断言（`_checks-ai.ts`）：`徐母的【挑衅】在敌人空手时会进入出牌候选`、
  `徐母的【嚣獚】在敌人手牌多于体力时会进入出牌候选`、`【嚣獚】挑「手牌 − 体力」差额最大的敌人`、
  `【踏浪】有队友可换时选择发动（手牌变多）`、`【崇信】不会把目标选成自己`。
- 验证：`selfplay:bug --from=3400 --count=20 --generals=yanghu` → 拒绝 0（修前 11 次）；
  `selfplay:bug --from=3420 --count=60` 见批次报告。


### 2026-12-10 F-283 第十七批 AI 报价：13 条主动技接线（确认层 / 出招候选 / 选目标 / 选牌）

- 修复前现象：引擎侧 13 条技能已落地，但规则 AI 一条都不会主动发动——出牌阶段的 5 条没有出招候选，
  阶段触发的 8 条只有 `SKILL_ACTIVATE_CONFIRM` 的默认放弃；而【焰靖】连确认层都没有，
  AI 一被询问就必然发动（自跳 X 个阶段），等于每回合把自己的摸牌/出牌阶段搭进去。
- 改动：
  - 引擎侧补「你可以」的确认层（`huangfusong-skills.ts`）：`maybeYanjingPrep` 先 `askSkill(YANJING, action='yanjing')`，
    确认后再弹 `huangfusong_yanjing_target` 选目标；`_checks-generals17.ts` 的焰靖用例同步多一步确认。
  - 确认分支（`ai-respond-branches.ts`，7 条）：焰靖只在有敌人能被打到 2 血以下时确认；奋钺阳面一律发、
    阴面有手牌才发；连诛的**目标侧**针对手牌数选「令董白摸两张 / 自己弃两张」（董白是队友一律给牌，
    是敌人则手牌 ≥4 才弃）；黠慧②手里有黑牌才发；击虚的伤害后【决斗】在手牌非空且场上有敌人时发；
    蛮异能打到敌人就「两项都做（背水）」，打不到就退成只摸两张；勤慎弹窗即发；伪谠换上来能用就接着用。
  - 出招候选（`local-ai-play-candidates.ts`，5 条）：击虚（筛伤害牌，【杀】要求射程内有敌人）、再砺、
    连诛（黑牌 ≤70 分）、叛探、力激；力激的次数上限与再砺的【杀】计数统一走
    `cardsDiscardedThisTurn`（与引擎同一口径，不用 `discardTurn`），伤害牌口径共用 `generals17-shared` 的
    `isDamageCard`（起别名 `isDamageCardShared`，避免与 brawl40 / card-play-tail 的同名导出在打包时撞名）。
  - 选目标（`ai-respond-targets.ts`，8 条）：焰靖/力激/蛮异·伤害挑最残敌人，蛮异·摸牌优先给自己、
    否则给手牌最少的队友，连诛/叛探挑手牌最厚的敌人，再砺收给自己，击虚按【杀】射程过滤。
  - 选牌（`ai-respond-targets.ts`，2 条）：奋钺·阴挑最有用而非最便宜（残血桃 → 射程内杀 → 顺手锦囊 → 废牌）；
    击虚的交换分两段——自己交「能响应这张伤害牌的最便宜牌」（凑摸两张），从对手那里拿最值钱的。
  - `dongbai-skills.ts` 文件头把「打出/弃置只在弃牌阶段兜底」的旧差异说明改成四处门禁的事实。
- 断言（`_checks-ai-legality.ts`，新增 16 项）：力激攒够 8 张报价 / 不够不报；击虚有伤害牌报价 / 只有【闪】不报；
  连诛有黑牌报价 / 只有红牌不报；叛探报价 / 本阶段已发过不报；焰靖目标 ≤2 血确认 / 满血不确认；
  奋钺阳面确认 / 阴面空手不确认。
- 验证：`tsc --noEmit` 0 错误；`_checks-ai-legality.ts` 全绿；`_checks-generals17.ts` 全绿；
  完整清单与 `check:selfplay:fast` 见批次结论。
- 已知口径：焰靖的 pending 顺序从「直接选目标」变成「先确认再选目标」，界面与检查都按新顺序走。

### 2026-12-10 F-283 第 32~35 条：攒和 / 神君 / 营盈 / 辩眉 接线（含三处引擎口径修正）

- 文本依据（`generals.ts`）：
  - 攒和（费诗）：依次与手牌数差 1/2/3 的角色交换手牌，凑满三次视为使用一张基本牌（带伤给【桃】，否则给【杀】）。
  - 神君（族荀淑）：其他角色使用【杀】或普通锦囊时，展示手里同名牌记为“神君”，本阶段结束可把这些牌折成一张已记录牌名的牌。
  - 营盈（马伦）：把手牌数调到上限，视为使用一张【杀】；累计摸牌多于弃牌后只能靠弃牌发动。
  - 辩眉（马伦）：与手牌恰好比马伦多一张的角色拼点，赢了摸 1 或摸 2（对方收回拼点牌）。
- 收益口径（这批没有官方口径，按“确定性收益”自定，已写进代码注释）：
  - 攒和：先用与引擎 `performSwaps` 同一套规则预演，**少于三次不报**（凑不满等于白换一手牌）；
    只在「带伤吃【桃】」或「手里平均 ≤62 的废牌 + 场上有敌人」时发。
  - 神君：登记标记本身不花牌，只在**同名牌平均 ≤62**（废牌）时登记；若手里是两张【决斗】这类好牌，
    登记后会被「折成一张」的选项吃掉，反而降配，所以不登记。
  - 营盈：优先「摸到上限」（白赚牌 + 白送一刀）；「弃到上限」只在末尾那几张平均 ≤60 时换这一刀。
  - 辩眉：只要手里有 75 分以下的牌、且找得到「手牌多我一张」的角色就报；拼点赢了按对方拼点牌价值二选一——
    值钱（≥58）选「摸 1」把他那张扣进弃牌堆，不值钱才选「摸 2」还给他。
- 顺带修的三处引擎口径（都属于「AI 报价合法、引擎判非法」）：
  1. **营盈的【杀】目标**（`brawl43-skills.ts`）：原来固定取「第一个其他存活角色」，AI 坐 2 号位时那个位置是队友，
     这一刀必定砍自己人。改成优先取「不是自己队友的存活角色」。
  2. **嚣獚的挑衅合法性**（`brawl42-skills.ts`）：`startTiaoxin` 里 `canSlash` 写死 true，远距离目标被问出【杀】，
     用牌阶段判「距离太远」整条被拒。改为按目标对徐母的攻击范围计算，够不到就只能令她弃牌。
  3. **定叛的目标键**（`ai-respond-targets.ts`）：读引擎 `targetIndex`（单数）却只写 `targetIndices`，
     目标等于没选 → 「请选择一名角色」；且没有敌人时直接 decline 而这条面板没有放弃项，
     seed 3549 一局连拒 16 次。改为同时写两个键，没有敌人时退回候选里第一个。
  4. 挑衅/借刀的回应侧（`ai-respond-branches.ts`）：canSlash=false 时不再硬交【杀】；借刀的被砍者在攻击范围外时放弃。
- 只读探针（`--games=12 --fast`）：
  - 费诗 → `攒和×79 / 按祚×0`
  - 马伦 → `辩眉×171 / 营盈×32`
  - 族荀淑 → `神君×4 / 八龙×15 / 蹈节×98`
  - 张嶷 → `捐往×0 / 矢志×0`（**未接**，见下）
- 捐往（张嶷）为什么不接：引擎 `resolveJuanwang` 只把「输家的代价」算在张嶷身上（拼点没赢 → 使用拼点牌或失 1 血，
  然后继续拼点），**张嶷拼点赢则流程直接结束、对手不付任何代价**。按现实现接线只会持续损血损牌，
  收益口径无从谈起，故标记为待确认的引擎差异，不接线。
- 断言（修复前必失败）：
  - `费诗的【攒和】在能凑满三次交换时会进入出牌候选` / `【攒和】凑不满三次交换时不报价`
  - `马伦的【营盈】在手牌不足上限时会进入出牌候选`
  - `马伦的【辩眉】在有「手牌多一张」的对手时会进入出牌候选` / `【辩眉】拼点赢时按对方拼点牌价值选选项`
  - `族荀淑的同名废牌会被记为【神君】`
  - `嚣獚：范围外的目标不能出【杀】（canSlash=false）`
  - `营盈视为使用的【杀】不会砍队友`
- 验证：`_checks-ai` / `_checks-engine-rules` 全绿；`check:selfplay:fast` 20 局 0 拒绝；
  `selfplay:bug --from=3540 --count=60` → 完成 59 / 卡死 1（剩 seed 3542 的【黠慧】，属并行批次的已知问题）。
- 另发现（本批未修）：`local-ai-play-candidates.ts` 从 `generals17-shared` 裸名导入 `isDamageCard`，
  与该文件里 brawl40 / card-play-tail 的同名导出在批量子进程里撞名，运行时报
  `isDamageCard is not defined`（seed 3499/3502/3528 崩溃即此）。已改为别名导入 `isDamageCardShared`。

### 2026-12-10 F-284 第十七批 AI 残留拒绝清零（黠慧四处选牌 + 斗阵自目标 + 弃牌死锁）

- 修复前现象（定向自对弈 `--generals=huangfusong,dongbai,...`）：种子 2200–2211 一轮为
  `完成 11 / 卡死 1（seed 2202，phase=playing turn=discard pending=none）/ 拒绝 6`。
  拒绝两类：`use_card：目标无效` 5 次（斗阵把自饮【酒】劫成【决斗】、目标是自己）与
  `respond：【黠慧】…不能使用或打出此牌` 1 次。
- 只读探针（诊断完即撤，`skill-resolve.ts` / `respond.ts` 均无残留）：
  - `skill-resolve.ts` 的 `noteRejectedAction('use_card', …)` 临时拼接牌名与目标 → `wine → [0] extra={}`，
    即李异谢旌回合「斗阵（阳）」把黑基本牌接管成【决斗】、AI 的 `use(wineCard, [self])` 被改写到自己身上。
  - `respond.ts` 的黠慧门禁临时把 `pending.type / card / action / ctxSkill` 写进错误串 → 依次读到
    `skill_activate_confirm ctxSkill=equip_green_dragon`、`equip_double_swords_choice`，
    再配合 `turn-discard-phase.handleDiscard`、`aiDiscard` 的临时日志读到 `hand=2 limit=1 excess=1` 而 `ids=0`。
- 改动（4 处根因，各自一条断言）：
  1. 斗阵不能压到自己（`liyixiejing-skills.ts`）：`useDouzhenCard` 的阳面原本只挡阴面自目标，
     现改为两种形态都拒。AI 侧同步在「喝酒」候选上加门禁（`local-ai-play-candidates.ts`：
     斗阵阳面且【酒】为黑牌时不报价，免得引擎把「酒→自己」接成决斗）。
  2. 黠慧牌不能弃 ⇒ 不能计入弃牌要求（`game-state.getHandLimit`）：他人获得的“黠慧”黑牌在体力减少前
     连弃置都不许，仍计入上限就成了「必须弃、又不许弃」的死锁（seed 2202 卡死即此）。改为这类牌也
     `delta += 1`（与黠慧①同一层），解锁后自动不再加。
  3. AI 选“交给结算层的牌”时补黠慧过滤：青龙偃月刀追杀、忠勇出【杀】、激将出【杀】、雌雄双股剑的
     弃牌选择；火攻的弃同花色牌（`ai-respond-branches.ts`）。
  4. 其余三处（`local-ai-play.ts` 的手牌快照与敌方名单、`aiRespond` 出口 14 类型兜底）为上一轮已落地，
     本轮保持。
- 断言：
  - `_checks-generals-shared.ts`：`斗阵：阳面不能对自己用黑基本牌`、`黠慧：带标牌不计入弃牌要求`
    （同一手牌带标 / 不带标各算一次上限，差 1）。
  - `_checks-ai-legality.ts`：`青龙刀：黠慧锁住的杀不作为追杀牌` + 正对照 `普通杀照常追杀`。
- 验证：`tsc --noEmit` 0 错误；`_checks-generals-shared.ts` / `_checks-ai-legality.ts` 全绿；
  `selfplay:bug --from=2200 --count=12 --generals=<本批 7 将>` → 完成 12 / 卡死 0 / 拒绝 0；
  `--from=2212 --count=20` → 完成 20 / 卡死 0 / 拒绝 0；`check:selfplay:fast` 20 局 failures=0 rejected=0。
- 口径补充（2026-12-10，用户确认）：击虚的「伤害牌」含南蛮入侵 / 万箭齐发。AOE 牌仍先选一名角色观看手牌，
  随后这张牌按正常流程**全体结算**（引擎忽略此处传下去的单个目标，不是缩成单体）——
  `_checks-generals-shared.ts` 的「击虚·南蛮：向所有其他角色发起响应」按存活对手数逐条核对，防止以后被改成单体；
  `_checks-ai-legality.ts` 另加两条报价断言（南蛮 / 万箭都不受「杀要够得着」那条限制）。

### 2026-12-10 F-286 乱斗池第十八批：杨仪（狷狭 / 定措）入池（引擎 + AI + 元数据）

- 文本依据：`generals.ts` 杨仪（蜀，3 体力）——
  狷狭：结束阶段，你可以选择一名其他角色，视为依次使用至多三张牌名各不相同的仅指定唯一目标的普通锦囊牌；
  若如此做，该角色的下一个结束阶段开始时，其可以视为对你使用等量张【杀】。
  定措：每回合限一次，当你对其他角色造成伤害后，或受到伤害来源不为你的伤害后，你可以摸两张牌，
  然后若这两张牌颜色不同，你弃置一张手牌。
- 实现口径（本轮确定，供后续同类别参考）：
  1. 狷狭牌名池只取「决斗 / 顺手牵羊 / 过河拆桥 / 火攻」四张单目标普通锦囊，逐个用
     `engineDeps().trickTargetIndices()` 过滤合法性（顺手牵羊距离 1、火攻目标须有手牌、拆桥目标须有牌）。
  2. 「依次使用」用 `xiaanQueue: string[]` 队列 + `runXiaanQueue` 逐张 `executeVirtualTrick`；
     遇 `pendingResponseQueue` / `negateWindow` 即停，由 `resumeStalledTurn` 的 TURN_END 分支
     `continueYangyiQueues` 续接（不走 `continueEndPhase`，它只处理 `dianjunPending`）。
  3. 欠账记在目标身上（`xiaanDebt` / `xiaanDebtOwnerIndex`），目标下个结束阶段 `maybeXiaanDebtEnd`
     读一次清零后询问，确认后 `useVirtualSlash({ noRange: true, noLimit: true })` 逐张反打；目标中途死亡则剩余锦囊不结算、
     欠账按实际已用张数。**`noRange` 才是「无距离限制」，`noLimit` 只管【杀】的次数额度**——
     本轮最初只传了 `noLimit`，欠账杀在距离 3 时被 `useVirtualSlash` 判「距离太远」直接吞掉，
     由新断言「欠账【杀】不受距离限制」抓出（修复前 `hp 3/3`，修复后照样砍中且日志无距离报错）。
     AI 侧同口径：队友默认不当狷狭目标，只有「满血且受伤有收益」（`damageBackfire >= 8`，如郭嘉遗计 /
     曹操奸雄）的队友才值得吃那几张欠账的刀。
  4. 定措挂在 `registerDamageAftershock('afterDamageAliveAsk')`：该锚点的 `target` 永远是「被打的人」，
     判「造成伤害」要看 `attacker !== target && attacker.alive && hasSkill(attacker, DINGCUO)`；
     判「受伤」看 `target.hasSkill(DINGCUO)`。无来源伤害不触发。
- 修复前现象（入池后连带暴露的三处）：
  1. `_position-check`：「标签行数 = 乱斗池规模」369 / 370、「乱斗池每名武将都有标签」缺 `yangyi`。
  2. `_images-check`：`public/generals/yangyi.png` 未转 webp、`generalImages.ts` 未登记。
  3. `_checks-ai-legality`：「狷狭：候选里有敌人时发动」「定措：摸两张一律确认」两项红。根因不是 AI 判据，
     而是**带 `options` 的技能确认询问在 `ai-respond-branches.ts` 的 switch 之前就被 `ai-skill-option.ts`
     的 `pickSkillOption` 拦下**（`ai-respond-branches.ts:234-239`），写在后者里的分支是死代码；
     同时测试载荷没带 `options`，走不到 `pickSkillOption`。
- 改动位置：
  - 新增 `client/src/engine/game-actions/yangyi-skills.ts`（狷狭 / 定措全部结算）；
    `skill-packs-load.ts` 侧载、`generals-shared.ts` 的 `Generals17Deps` 增 `executeVirtualTrick`。
  - `shared/src/types/general.ts` 增 `xiaanQueue/xiaanTargetIndex/xiaanUsedCount/xiaanDebt/xiaanDebtOwnerIndex/
    xiaanSlashLeft/xiaanSlashOwnerIndex/dingcuoTurn` 八个状态字段。
  - `turn-end-phase.ts` 挂 `maybeXiaanEnd` / `maybeXiaanDebtEnd`；`turn-advance.ts` 的 `resumeStalledTurn`
    TURN_END 分支挂 `continueYangyiQueues`。
  - AI：`ai-skill-option.ts` 的 `pickSkillOptionRaw` 增 `yangyi_xiaan`（有敌人或满血卖血队友→`xiaan`，
    其余→`decline`）、`yangyi_xiaan_pick`（决斗>拆桥>顺牌>火攻>finish）、`yangyi_xiaan_slash`（债主是敌人→还账）、
    `yangyi_dingcuo`（一律确认）；`ai-respond-targets.ts` 增 `yangyi_xiaan_target`（敌人优先，其次
    `damageBackfire >= 8` 且满血的队友，同时写 `targetIndex` / `targetIndices`）与 `yangyi_dingcuo_discard` 分支。
  - 元数据：`general-meta.ts`（`['core', 'damage']`）、`general-archetypes.ts`
    （`['yangyi', '牌差', '爆发式牌差']`）、`generalImages.ts` 登记 `/generals/yangyi.webp`、
    `docs/武将标签/generals-tags.xlsx` 追加第 423 行（十维 R1/A7/O3/C5/S0/K0/Q8/G0/D1/X0，
    13 个位置分按 `10×Σ(w·d)/Σ|w|` 现算并与缓存列自洽）、`npm run tags:gen` 重生成 370 名。
    `yangyi.png` 转 webp（quality 92）后删除，仅留 webp。
- 断言（修复前会红）：`_checks-generals-shared.ts` 的杨仪 9 组（发动/选目标/多张队列/欠账/欠账不受距离限制/
  定措双向/每回合限一）；`_checks-ai-legality.ts` 的 9 条报价断言（含「候选只有普通队友时不发动」
  「满血卖血队友可以作为目标」「选目标优先敌人，不挑队友」「只剩卖血队友时打他」「只剩结束选项时收手」）。
- 验证命令：`npx tsc --noEmit -p tsconfig.json`；`node scripts/run-engine-checks.mjs
  checks/engine/_checks-generals-shared.ts`、`checks/engine/_checks-ai-legality.ts`、
  `checks/repo/_images-check.ts`、`checks/repo/_skill-map-check.ts`、`checks/engine/_position-check.ts`、
  `checks/engine/_archetypes-check.ts`；改表后 `npm run tags:gen` + `npm run map:anchors`。
  定向自对弈 `selfplay:bug --from=2300 --count=60 --generals=…,yangyi` → 完成 60 / 卡死 0 / 异常 0 /
  超时 0 / 崩溃 0 / 协议 0 / 拒绝 0（平均 364 步，最长 797 步）；改 `noRange` + 卖血口径后
  `--from=2360 --count=40` → 完成 40 / 卡死 0 / 异常 0 / 超时 0 / 崩溃 0 / 协议 0 / 拒绝 0；`_checks-skill-text` /
  `_pending-coverage-check` / `_skill-id-check` / `checks/repo/_skill-packages-check.ts` 全绿；
  `check:selfplay:fast` 20 局 `failures=0 rejected=0`（`hashAgg=8189ff1f7a60ef3b`）。
- 提醒（下一批同类加将仍要过一遍）：`generals-tags.xlsx` 的位置分缓存列必须按「维度权重」表的
  **1..10 列**（不是 2..11）计算，写完用 `npm run tags:gen` 看有无「缓存列不一致」告警——本轮第一次
  写入就踩了这个坑（13 列全偏 10 分以上，生成后告警「1 行不一致」）。

### 2026-12-10 F-285 攒和换牌口径 + 捐往求输 + 神君登记口径 + 奋剑范围外目标

- 文本依据：`generals.ts` 的 攒和（依次与手牌数差 1/2/3 的角色交换，三次后视为使用基本牌，手牌未减少则本轮失效）、
  捐往（拼点没赢的一方可用拼点牌中的伤害牌，之后继续拼点）、神君（使用过的牌名可被“神君”牌转化）、
  奋剑（视为对该角色使用一张【杀】）。
- 修复前现象：
  1. seed 3637 卡死 3000 步：日志连续输出「【费诗】【攒和】只交换了 0 次，不视为使用基本牌」——
     0 次交换既不消耗次数也不触发「本轮失效」，AI 原地重报。
  2. seed 3496 两次 `respond` 被拒：`【界徐庶】距离太远（距离3（基础3），攻击范围2）`，
     拒因事件为 `skill_activate_confirm/chentai_zu_fenjian_choice`（奋剑选项面板确认后，
     用牌阶段发现目标是范围外敌人）。
  3. 捐往拼点始终挑「点数最大的一张」，探针长期 0：`pushPindianPick` 下发 `skillId='pindian'`，
     而选牌分支只认 `'pindian_pick'`，于是捐往求输、孤城求不赢、雅俊求赢全部落到「通用最高点数」。
- 只读探针（诊断后已撤）：`respond.ts` 拒因临时带上当前事件 `type/ctx.skillId`（该字段保留，属诊断增强）；
  `local-ai-play-candidates.ts` 攒和预演临时打印 `{swaps,finalSize,lastIndex}` 与各差值命中项 → 读到
  `delta 1 pick 3(3张) / delta 2 无 / delta 3 pick 4(0张)`，即差 3 命中的是空手牌角色，换完手牌 2→0。
- 改动（5 处根因）：
  1. 攒和换牌对象：同差值多候选时挑手牌最多者（并列先敌人），且**只跟手牌不少于自己的角色换**
     （`feishi-skills.performSwaps` + `local-ai-play-candidates.zanhePreviewPlan` 同一口径）。
  2. 攒和 0 次交换：引擎返回 `没有可以交换手牌的角色`，AI 报价闸门加 `swaps >= 1`（原来只看 finalSize）。
  3. 攒和报价口径：`finalSize >= 当前手牌` 即可报价（凑不满三次也报），不再要求凑满三次。
  4. 拼点选牌：条件放宽为 `pindian_pick | ctx.mode==='pindian' | 'pindian'`，按 `state.pindian.skillId`
     分派——捐往挑**点数值最小的伤害牌**、孤城挑最小、雅俊挑最高，其余走通用公式。
  5. 捐往：付代价优先「用拼点牌打出去」；出牌阶段补报价；目标挑血最少敌人（并列手牌多者）。
  6. 奋剑：报价按 `getAttackRange` 过滤（`local-ai-play.ts`，候选侧原本已有）。
  7. 神君：登记一律确认（好牌也登记）；折牌上限在「带的都是基本/装备」时放宽到 3 张，
     选项评分对锦囊出口 +8（八龙要求手牌锦囊最多）。
- 断言（修复前必失败）：`_checks-ai.ts` 的「攒和：凑不满三次但手牌不减少时照样报价」「攒和：同差值多个候选时
  挑手牌最多的角色」「攒和：一次都换不成时不报价」「捐往：AI 拼点挑点数值最小的伤害牌」「捐往：付代价时优先用
  拼点牌打出去」「捐往：手里有伤害牌时进入出牌候选」「神君：同名好牌也会被记为神君」「神君：带八龙时优先选锦囊出口」；
  `_checks-zhangni.ts` 的「营盈：视为【杀】弹出选目标面板」「营盈：目标候选里没有自己人」「营盈：选中的目标真的挨了这一刀」。
- 验证：`tsc --noEmit` 0 错误；`_checks-ai` / `_checks-zhangni` / `_checks-xunshu-zu` / `_checks-ai-b` /
  `_checks-engine-rules` 全绿；`selfplay:bug --from=3600 --count=100` → 完成 100 / 卡死 0 / 超时 0 / 拒绝 0；
  `npm run repro -- --seed=3496` 拒绝 0、`--seed=3637` 174 步正常结束；`check:selfplay:fast` 20 局
  `failures=0 rejected=0`；`probe:general --generals=feishi,zhangni,xunshu_zu`（3 局口径）→
  攒和 45 / 捐往 32（原 0）/ 神君 86（原 4）/ 八龙 6 / 蹈节 26。

### F-244 出牌轨迹的候选只有分数、没有可执行动作，同一局面的其它选择无法离线重跑（P1，已修复）

#### 依据

- [ai-strength-roadmap.md](file:///C:/Users/ASUS/MyProjects/SGSOffline/docs/design/ai-strength-roadmap.md) 的测量结论：整局成对胜率 200 局分辨率 ±8pp，完整搜索 342–411 秒/局，于是「牌序 / 留牌 / 目标」这一层的改动一律落在噪声里。要测这类改动，只能把度量单位换成「同一局面、同一批定牌世界、只换根动作」的单决策配对比较。
- 这条路的前提是「候选能被重新执行一遍」。而 `PlayTrace.candidates` 只记 `key` 与分数，动作只活在 `offer` 的 `run` 闭包里，出局即失。

#### 修复前现象

- 离线工具拿到 trace 后，只能看到 AI 选了哪条，没有任何办法把另外几条候选在同一局面上真的执行。
- 覆盖率探针（单局 `--trace-all` 统计）：81 个出牌决策、165 条候选里只有 103 条带可执行动作；19 个决策的选中候选不可重放，装备、桃、桃园、五谷全部在列。

#### 改动

- [local-ai-play.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai-play.ts)：`PlayTrace.candidates` 新增 `act?: PlayAction`；`equip_*` / `peach` / `huomo_peach` 五处 `offer` 补第 6 参（静态可执行形态）。`peach_garden` / `harvest` 暂不补：结算方向依赖执行时局面，报价时提前算会改变行为。
- [local-ai-play-tail.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai-play-tail.ts)：写 trace 时带上 `candidate.act`。
- 新增 [ai-decision-probe.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/ai-decision-probe.ts)：候选挑选口径（只收带 act、被选中一定保留、恒定补 PASS）。
- 新增 [checks/engine/_decision-ab.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/checks/engine/_decision-ab.ts)：`npm run ab:decision -- --seed= --step=`，重放到该步取动作前局面 → 同一批 worldSeed 下逐候选 rollout → 配对差分与胜率。
- 新增 [checks/engine/_decision-ab-check.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/checks/engine/_decision-ab-check.ts) 并登记 `checks-manifest.json`；`package.json` 加 `ab:decision` / `check:ab`。

#### 验证

- `npm run check:ab`：10 条断言全过。反向验证：临时去掉 trace 里的 `act` 后「出牌轨迹的候选带可执行动作」「杀候选的动作与候选键一致」两条变红，恢复后转绿。
- `check:selfplay:fast` 20 局 `hashAgg=513c9943100f2c90`；把两个改动文件 `git checkout` 回滚后重跑，指纹同为 `513c9943100f2c90`，说明本次改动不改变 AI 决策。
- 覆盖率（单局 `--trace-all` 统计）：候选总数 165 / 带可执行动作 163，被选中候选可重放 79/81。
- `npm run ab:decision -- --batch=... --worlds=8 --plies=8`：12 个决策点 33.6 秒跑完，产出 6 个疑似错手点（配对胜率 ≥70%、world ≥6）。
- `npx tsc -b` 通过。

### F-245 决策 A/B 的扫描把「被选中候选没有可执行动作」误判成分歧点，产出的错手全是覆盖率假象（P1，已修复）

#### 依据

- [test-decision-ab.md](file:///C:/Users/ASUS/MyProjects/SGSOffline/docs/design/test-decision-ab.md)：`ruleDisagreement` 只在带 `act` 的候选之间比较，被选中的那条一旦缺 `act` 就会被剔出排序，次高分被迫顶成「规则分最高」。
- 扫描实测：10 局报 34 个「规则层分歧点」，其中 30 个因此跳过；补完 `wine` / `harvest` / `peach_garden` 的 `act` 后同一批种子只剩 4 个分歧点——差额 30 个全是假分歧。

#### 修复前现象

- `--scan` 的分歧点清单大部分不可用：`wine` 14、`harvest` 8、`dismantle_ally` 2、`ganning_shen_poxi` 2、`liuxie_mizhao` 2、`baoxin_taotao` 1、`skill:jushou` 1 依次被报成「被选中的候选没有可执行动作」。
- 覆盖率没有地方统计，读报告的人只会看到「跳过 N 个」，无法判断剩下几个点是否代表全局。

#### 改动

- [ai-decision-probe.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/ai-decision-probe.ts)：`ruleDisagreement` 增加 `chosen.act === undefined` 即返回 null，不再让次高分顶成 top。
- [ai-sim.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/ai-sim.ts)：`PlayAction` 的 skill 分支补 `extra` 并透传给 `handleUseSkill`（英略的 `mode`、捷思的 `count` 原先无处安放）；`applyPlayAction` 把 `extra.direction === 'auto'` 在落子时按 `activeGeneralIndex` 求值，供桃园 / 五谷重放。
- 报价侧补 15 处 `act`（`local-ai-play.ts` / `local-ai-play-candidates.ts` / `local-ai-play-tail.ts`）：`wine`、`peach_garden`、`harvest`、`dismantle_ally`、`skill:jushou`、`ganning_shen_poxi`、`baoxin_taotao`、`liuxie_mizhao`、`skill:rende`、`skill:keji`、`skill:zigu`、`chenqun_pindi_foe`、`skill:yinglue_hp`、`skill:yinglue_draw`、`skill:jiesi`。
- [checks/engine/_decision-ab.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/checks/engine/_decision-ab.ts)：新增 `--scan`（跑整局自动取点）、`uncomparable` 覆盖率计数与 `uncomparableByKey` 分布。
- [checks/engine/_decision-ab-check.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/checks/engine/_decision-ab-check.ts)：新增 3 条断言（不可重放时不算分歧、`'auto'` 方向与手动方向结算一致、技能 `act` 能驱动引擎）。

#### 验证

- `npx tsc -b` 0 错误；`npm run check:ab` 13 条断言全过。
- 反向验证：把 `chosen.act === undefined` 的判断去掉，「被选中的候选不可重放时不算分歧」这条立即变红。
- `check:selfplay:fast` 20 局 `hashAgg=8189ff1f7a60ef3b`，与改动前一致——补 `act` 与 `extra` 只影响离线重放，不改决策。
- 扫描 10 局（worlds=4、plies=4）：分歧点 34 → 4，跳过 30 → 0，不可比较 30 → 1（`skill:jiesi`，补完后为 0）。
- 扫描 20 局（worlds=6、plies=8）：10 个分歧点、3 个疑似错手、不可比较 48（换种子段换出 `feishi_zanhe` / `guanyu_jie_yijue` / `zhuzhi_anguo` 等新键）。
- 3 个疑似错手单点深推（worlds=14、plies=12）全部收敛为 `ok`，配对胜率 43%–57%：`seed=2018 step=92` gap 42.5 → 57%、`seed=2007 step=56` gap 28.9 → 43%、`seed=2019 step=65` gap 14.3 → 50%。结论：浅层门槛只够排优先级。

### 2026-12-10 F-287 乱斗池第十九批(1/7)：闪黄忠（摧锋 / 登难 / 献馘）入池

- 文本依据：`generals.ts` 闪黄忠（蜀，4 体力）——摧锋（限定技，出牌阶段视为使用一张唯一目标的伤害牌，无距离次数限制）；
  登难（限定技，出牌阶段视为使用一张非伤害类普通锦囊）；献馘（锁定技，回合结束若未造成伤害或伤害>1 重置摧锋；
  登难指定过的目标均已受伤则重置登难）。
- 实现口径：
  1. 摧锋牌名池取【杀】/【决斗】/【火攻】：唯一目标的伤害类普通锦囊只有决斗与火攻（南蛮/万箭是多目标，铁索只传导属性）。
     【杀】走 `useVirtualSlash({ noRange: true, noLimit: true })`，其余 `executeVirtualTrick`；火攻过滤「目标须有手牌」。
  2. 登难牌名池取「无中生有 / 过河拆桥 / 顺手牵羊 / 桃园结义 / 五谷丰登」，需要目标的两种用 `trickTargetIndices` 过滤，
     没目标就不给该选项。
  3. 献馘用 `damageDealtThisTurn`（引擎每回合归零的口径）+ 登难目标受伤记账（`dennanTargets` / `dennanHit`，
     由 `afterDamageAliveAsk` 补记）；`maybeXianguoEnd` 挂在 `turn-end-phase.ts` 的 `maybeXiaanEnd` 之后。
- 改动位置：新建 `client/src/engine/game-actions/huangzhong-shan-skills.ts`；`generals.ts`（条目 + 乱斗池）、
  `shared/src/types/general.ts`（4 个字段）、`skill-packs-load.ts`、`turn-end-phase.ts`、
  `ai-skill-option.ts`（摧锋选牌：目标手牌 ≤1 用决斗，否则【杀】；登难：无中 > 拆 > 顺）、
  `ai-respond-targets.ts`（两个选目标）、`local-ai-play-candidates.ts`（两处 `offer`）、
  `general-meta.ts` / `general-archetypes.ts`（直伤 / 技能直伤 + 收割残血）、`generalImages.ts`、
  `docs/武将标签/generals-tags.xlsx`（第 424 行）、`checks-manifest.json`、`checks/engine/_checks-huangzhong-shan.ts`（17 条）。
- 探针（断言首次全红 → 修复后全绿）：登难「视为使用【无中生有】摸两张」最初 FAIL，detail 只有 `1` 张——
  日志已打印「摸了 2 张牌」，实际手牌却是 1。根因是 `buildMatch` 夹具的牌堆是空的（`state.deck = []`），
  摸牌摸到的是刚进弃牌堆的那张虚拟牌。**不是引擎问题**，断言里给 `s.deck` 种 4 张牌即通过；
  这条经验记在此处：**空牌堆夹具下任何「摸牌数量」断言都要先种牌堆**。
- 验证：`node scripts/run-engine-checks.mjs checks/engine/_checks-huangzhong-shan.ts` → 17/17；
  `npm run map:anchors`；`_images-check` / `_position-check` / `_skill-map-check` 全通过；
  `npm run tags:gen` 无「缓存列不一致」告警。

### 2026-12-10 F-288 乱斗池第十九批(2/7)：闪刘备（积善 / 振鞘）入池

- 文本依据：`generals.ts` 闪刘备（蜀，4 体力）——积善（每名角色的回合限一次，其他角色受伤时可失去 1 点体力防止此伤害，
  然后各摸一张；每名角色的回合限一次，造成伤害后可在体力最少的「被积善救过的人」中选一名回复 1 点）；
  振鞘（①攻击范围 +1；②使用【杀】指定目标后，若武器栏无牌，此【杀】结算执行两次）。
- 实现口径：
  1. 积善①走 `registerDamageInterceptHook`：返回 true 接管本次伤害；放弃时按 `dealDamage(..., { skipJishan: true })`
     原样补结算（与对辩同款）。**自己只有 1 点体力时不询问**——挡了会进濒死。
  2. 积善②挂在 `afterDamageAliveAsk`（order 47，紧跟闪黄忠的 46），只认 `attacker`，候选由引擎按「血量最少」过滤。
  3. 振鞘①在 `game-state.ts` 的 `getAttackRange` 里直接加 1（与怀远并列），不走 `huaiyuanRange` 那种持久字段。
  4. 振鞘②在指定目标时给牌记 `zhenqiaoTargetIndex`，`noteSlashTargetResolved` 收尾时用
     `useVirtualSlash({ noRange: true, noLimit: true })` 再打一刀（第二刀要再出【闪】）。
     **虚拟牌必须跳过振鞘**（`card.virtual === true`）：否则第二刀会再触发振鞘、无限递归——首次测试目标直接被打到 `-4`。
- 改动位置：新建 `client/src/engine/game-actions/liubei-shan-skills.ts`；`game-state.ts`（范围 +1）、
  `card-play.ts`（指定目标后 `markZhenqiaoRepeat`）、`card-play-tail.ts`（收尾 `maybeZhenqiaoRepeat`）、
  `generals.ts`、`shared/src/types/general.ts`（`jishanTurn` / `jishanSaved` / `jishanHealTurn`）、
  `pending-context.ts`（5 个 `jishan_*` 键）、`skill-packs-load.ts`、`ai-skill-option.ts` / `ai-respond-targets.ts`、
  `general-meta.ts` / `general-archetypes.ts`（防御 / 团队保护 + 给牌）、`generalImages.ts`、
  `docs/武将标签/generals-tags.xlsx`（第 425 行）、`checks-manifest.json`、`checks/engine/_checks-liubei-shan.ts`（12 条）。
- 探针：振鞘「无武器结算两次」首次 FAIL：目标掉 4 点（递归）→ 加虚拟牌判断后掉 2 点；
  对照「装备了武器只掉 1 点」同时转绿。积善②首次 FAIL 是因为测试自己给自己人打伤害、把积善①的询问插在前面，
  改成「先置 `jishanTurn` 再做伤害」后通过。
- 验证：`node scripts/run-engine-checks.mjs checks/engine/_checks-liubei-shan.ts` → 12/12；其余同 F-287。

#### 标签表口径（本轮踩坑，后续新增武将照此）

- 「维度权重」表的十维在 **B..K 列（0-based index 1..10）**，不是 2..11；位置分 = `10 × Σ(w·d) / Σ|w|`。
  本轮先用 `row[2+i]` 算，两位武将平均分只有 12.6 / 9.3 且 `tags:gen` 报「缓存列不一致」；
  改成 `row[1+i]` 后复算，与表内既有行（如杨仪 `AA=27.2727`）完全一致。
- 写行时 inlineStr 必须是 `<is><t>文本</t></is>`；少了 `</t>` 会让 A/B/E/K 列整列读不出来（Python 侧正则也解析不到）。

### 2026-12-10 F-289 乱斗池第十九批(3/7)：转马超 → 闪马超（id 改名 + 马术换飏驹）

- 文本依据：`generals.ts` 闪马超（蜀，4 体力）——追命（不变）；飏驹（锁定技，摸牌阶段多摸 X 张，X 为你与全场角色的最远距离；
  本回合你每对其他角色使用一张牌，你计算与其他角色的距离 -1；因此进入你攻击范围的角色可与你拼点，至多 X 次）。
- 结构改动（与行为改动分开）：`machao_zhuan` → `machao_shan`，17 个文件、共 21 处引用一次性替换
  （`generals.ts` / `game-state.ts` / `general-archetypes.ts` / `general-tags.ts` / `hand-tendency.ts` / `local-ai.ts` /
  `pending-context.ts` / `position-roles.ts` / `ai-skill-option.ts` / `generalImages.ts` / `game-actions/{card-play,options,
  respond,respond-target-pick}.ts` / `modes/Roguelike/roguelike-run.ts` / `checks/{_checks-ai-b,_checks-skills-2b}.ts`），
  原画 `machao_zhuan.webp` 删除（新的 `machao_shan.webp` 由用户给的原图按高 760 转出，135KB），
  标签表行「转马超」改「闪马超」。
- 行为改动：`马术（距离-1）` 整条移除，换成飏驹：
  1. 摸牌阶段 `+X` 张，X 用 `getSeatDistance` 取与全场角色的最大座位距离（不算马匹 / 技能修正），
     挂在 `turn-action-phase.ts` 怀橘之后（`state.turnPhase === TurnPhase.DRAW` 的补发点）。
  2. 距离 -1 每回合按 `yangjuUsed` 递减：`noteYangjuCardUse` 在 `dispatchCardUse` 的「使用牌结算结束」处记账
     （同回合首次使用时先归零，目标里必须有其他角色），`getAttackRange` 里按 `-min(yangjuUsed, effectiveDist)` 生效。
- **未落地**：末句「因此进入你攻击范围的角色可与你拼点（至多 X 次）」。引擎没有「由对手发起拼点」的范式
  （`pindianStart` 要求发起方是当前行动者），本轮只保留距离缩减；拼点分支等口径确认后再接，不要当成已实现。
- 断言：`_checks-skills-2b.ts` 里原来的「转马超马术令距离-1」改为 4 条——「已改名为闪马超」「未用牌时不减距离」
  「对他人用一张牌后距离 -1」「摸牌阶段多摸最远距离张（3）」。修复前该段测的是 `马术` 标签，改名后必然红。
- 验证：`_checks-skills-2b.ts` / `_checks-ai-b.ts` / `_position-check.ts` / `_images-check.ts` 全通过；
  `npm run tags:gen` 无告警。

### 2026-12-10 F-290 接线门禁：主动技零触发基线进 `npm run check`

- 文本依据：`docs/design/ai-strength-roadmap.md` P1「有分无候选」24 条的教训——技能接线靠手写分支，
  没接好的技能在对局里只有一个表现「一次都不发动」，而 `npm run check` 一个字都不管这件事。
  路线图把「零触发清单归零」写成 P1 的验收口径，但没有对应的检查，等于靠人肉记忆。
- 修复前现象：新武将进池 → `generals.ts` 写定义 → `SKILL_SCORE` 补一行 → `npm run check` 全绿，
  漏接线只有跑 `probe:general` 才会暴露。本轮实证：并行会话加 闪刘备 / 闪马超 进池后，
  门禁初版立刻报 `2 名未登记：liubei_shan,machao_shan` 与 `1 名已不在池内：machao_zhuan`。
- 只读探针输出（`--limit=500 --games=2`，372 名池内武将）：
  主动技零触发 8 条；按 `--games=4` 复核后 4 条仍为 0（焰靖 / 勤慎 / 金烬 / 轻袭 → 登记 `未接入`），
  4 条为低频（三陈 13 / 力激 2 / 刚鲠 2 / 挑衅 14 → 登记 `低频`）。
  **口径修正**：`--games=2` 会把低频技能误报成未接入，分诊必须先按 4 局复核。
- 改动位置：
  1. `checks/engine/ai-wiring-baseline.ts`（新增）：`PROBED_GENERALS`（372）、`POOL_ACTIVE_SKILLS`（200）、
     `ZERO_TRIGGER`（探针原样输出）、`ZERO_TRIGGER_TRIAGE`（分诊原因）。
  2. `checks/engine/_wiring-gate-check.ts`（新增）：4 组断言，见下。
  3. `checks/engine/_general-probe.ts`：新增 `--json=<path>` 机器可读输出，行内补 `fireById` / `skills` /
     `activeSilentIds`（基线按技能 id 比对，改名不误报；手工抄 372 行不可复核）。
  4. `checks-manifest.json`：登记这一片（`npm run check -- wiring` 可单跑）。
- 断言（每条都能在修复前失败，已用三次人工变异逐一验证）：
  - `乱斗池武将都跑过覆盖探针`：抽掉 `baoxin` → 红；
  - `基线里的武将仍在乱斗池里`：改名/下架不同步 → 红；
  - `池内主动技数量与基线一致`：给老武将加主动技不重跑 → 红；
  - `探针报出的零触发技能都有分诊条目`：删掉 `duyu_sanchen` 条目 → 红；
  - `分诊表没有探针未报过的条目`：加假条目 → 红；
  - `零触发分诊只写登记过的原因`：写 `TODO` → 红；
  - `分诊表的键都是池内主动技`：键指向非主动技 → 红。
- 验证：`npm run check -- wiring` 7 条全过（1.1 秒）；`_general-probe.ts --generals=liubei --games=1
  --json=.batch/probe-smoke.json` 冒烟通过。门禁只用数据比对，不跑对局，不改变任何对局行为。
- 遗留：4 条 `未接入`（皇甫嵩焰靖 / 孙资刘放勤慎 / 谋戏志才金烬 / SP许攸轻袭）是下一批接线对象；
  修完必须删分诊条目，否则「分诊表没有探针未报过的条目」会红——这是刻意留的反向约束。

### 2026-12-10 F-300 蒸馏闭环最小版：review 轨迹直接进训练、竞技场记账带权重指纹

- 文本依据：`docs/design/ai-strength-roadmap.md` P6/P7——蒸馏一直是「人类示教」一条腿（`ai-teach` +
  `teach:fit` + `teachAdjustment`），搜索回灌那条腿缺的不是算法而是数据管道：`selfplay:review --trace`
  写出的 `traces/seed-*.jsonl` 里没有训练要的列，`_value-train` 只能现场再跑一遍自对弈重采。
- 修复前现象：
  1. 轨迹决策行只有 `step/round/faction/turnPhase/window/snapshot/play/respond/discard/skill`，
     **没有 `prior`**（12 维公开特征，`step.withPrior` 打开时才有），所以已有轨迹一条样本都取不出来；
  2. 轨迹里**没有终局信息**（`games.jsonl` 在批次层，单文件里没有），拿不到 y；
  3. `.batch/arena-history.jsonl`（30 行）只记 `winRate/ci/elo`，**没有权重指纹、没有结论字段**——
     换过权重的前后两次记录会被并成一条曲线，读出的强弱是假的。
- 改动位置：
  1. `client/checks/engine/_batch-game.ts`：决策行补 `prior`；每份轨迹末尾补一行
     `{"kind":"result","seed":…,"winner":…,"ok":…}`（写失败不影响对局判定）。
  2. `client/checks/engine/value-trace-samples.ts`（新增）：轨迹解析纯函数，
     分别计数「样本 / 出牌决策缺 prior / 非出牌决策 / 无终局标签」——读错格式只会表现为样本 0，不报错。
  3. `client/checks/engine/_value-train.ts`：新增 `--traces=<目录或单文件>`，同一批 review 对局既复盘又训练；
     自对弈现场采样保留为默认路径。
  4. `client/checks/engine/arena-record.ts`（新增）：记账行改由纯函数生成，带 `weights`（12 维叶评估权重
     sha1 前 8 位）与 `decision`（`keep` / `drop` / `inconclusive` / `calibrate` / `no-hits`），
     `p ≥ 0.05` 一律 `inconclusive`，不看胜率高低。
  5. `client/checks/engine/_loop-closure-check.ts`（新增，16 条断言）+ `checks-manifest.json` 登记。
  6. `client/scripts/batch-selfplay.mjs`：strength（复盘）档**默认写轨迹**，新增 `--no-trace` 关闭；
     `summary.txt` 的「训练：」一行直接打印 `_value-train --traces=<本批 traces>`。`AGENTS.md` 与路线图同步。
- 断言（修复前必红）：出牌决策都变成样本 / 响应决策不算缺 prior / y 按 result 行 winner 打标 /
  特征向量原样带入 / 无 result 行不出样本且单独计数 / 出牌决策缺 prior 单独计数 / 坏 JSON 行跳过 /
  记账行带 8 位指纹 / 显著强判 keep / 保留阶梯字段 / 显著弱判 drop / 不显著一律 inconclusive /
  对称性记 calibrate / 没测到记 no-hits / 换权重就换指纹 / 同一权重稳定。
- 只读探针输出：`selfplay:bug --from=9000 --count=3 --trace` → `traces/seed-9000-r0.jsonl` 268 行，
  其中带 `prior` 67 行（出牌决策）、末行 `{"kind":"result","winner":"warm",…}`；
  `_value-train --traces=.batch/bug-20261210-123903/traces` → 3 文件 / 206 样本 / 出牌决策缺 prior 2 行 /
  非出牌 551 行 / 无终局 0 文件，30 epoch 准确率 82.04%、Brier 0.1361。
- 真实复盘链路验证：`selfplay:review --from=3100 --count=2`（未加 `--trace`）→ 批次内自动出现 `traces/`；
  `seed-3100-r0.jsonl` 单文件 → 77 样本、**出牌决策缺 prior 0 行**，准确率 88.31%、Brier 0.1044；
  整个 `traces/` 一起喂 → 2 文件 / 77 样本 / 缺 prior 2 行 / 无终局 1 文件（seed 3101 那局
  `protocol` 退出、`exitCode=-1`、`stdoutTail` 为空，属完整搜索档的资源问题，与本次改动无关，
  它的半截轨迹被正确记为「无终局标签」而不进训练集）。
- 验证：`npm run check -- loop` 16 条全过（1.3 秒）；`_audit.ts --arena --games=2 --fast --patch=.batch/arena-smoke-patch.json
  --record=.batch/arena-smoke-record.jsonl` 冒烟行含 `weights:"880e284a"`、`decision:"inconclusive"`；
  `npx tsc --noEmit` 在本次改动范围 0 错误（工作区另有 `_checks-shan18.ts` 6 条 `BasicCardName.SLASH`
  与 `_dock-registry-check.ts` 1 条参数数报错，属并行改动，未动）。
- 遗留：闭环仍缺「自动回灌」——训练出的权重还要人工粘回 `ai-value.ts`，也没有「新权重在同一批种子上复测
  通过才替换」的守门；这一步要等 P2 的离线代理指标（叶评估只走结构分、完整搜索在本机不可证伪）。

### 2026-12-10 F-301 焰靖 / 勤慎零触发：AI 的「选项打分」出口挡死了技能分支表

- 文本依据：`generals.ts` 皇甫嵩【焰靖】「准备阶段，你可以指定一名其他角色，对其造成1点火焰伤害，
  然后跳过本回合下X个阶段…（X为其体力值）」；孙资刘放【勤慎】「弃牌阶段结束时，你可以摸X张牌
  （X为本回合没有进入过弃牌堆的花色数量）」。两者引擎实现与 AI 分支都早已写好，探针 4 局却都是 0 次。
- 修复前现象：`probe:general --generals=huangfusong,sunziliufang --games=4` → `焰靖×0 奋钺×58`、
  `勤慎×0 伪谠×114`。逐动作轨迹里能看到询问确实发出、AI 一律 `chosen:"decline"`：
  `{"skillId":"sunziliufang_qinshen","options":["qinshen"],"chosen":"decline"}`。
- 根因（分发顺序，不是缺分支）：`askSkill` 把可选项一起塞进 `pending.context.options`；AI 侧
  `respondSkillActivateConfirm` 原来在技能分支表**之前**就有「`ctx.options` 非空 → `pickSkillOption` → return」。
  于是「既给 options、又在分支表里登记过专属分支」的技能永远走不到分支；通用选项打分（`ai-skill.ts`
  的 `OPTION_HINTS`）认不出 `yanjing` / `qinshen` 这类 action 名，`摸2张牌` 也不匹配 `摸两张`，
  得分 0 → `没有可判定的正收益` → decline。只读探针确认：`decideUnregisteredSkill` 对这两个选项返回
  `decline 0`。
- 影响面：全仓只有这两个技能同时满足「传 options」+「分支表有专属 case」（按 `askSkill(...options:[...])`
  与分支表 125 个 case 求交集得到）；所以顺序反转只改变这两条路径。
- 改动位置：
  1. `src/engine/ai-respond/skill-activate-confirm.ts`（重构前为 `ai-respond-branches.ts`）：删掉分支表之前的
     options 提前返回；把「选项打分」落到 `switch (skillId)` 的 `default` 分支——登记过的技能以专属分支为准。
  2. `checks/engine/_checks-ai-legality.ts`：新增两条断言（带 options 的真 pending 仍走专属分支）。
  3. `checks/engine/ai-wiring-baseline.ts`：`ZERO_TRIGGER` / `ZERO_TRIGGER_TRIAGE` 删掉这两个 id
     （接线修完必须删，否则门禁的「分诊表没有探针未报过的条目」会红）。
- 断言：`焰靖：pending 带 options 时仍走专属分支（不被选项打分吞掉）`、
  `勤慎：pending 带 options 时仍判定发动（白摸 X 张）`。修复前两条必红——修复前同一 ctx 会走选项打分，
  而对这两个选项打分返回 decline（上面的只读探针即为反向证据）。
- 验证：`probe:general --generals=huangfusong,sunziliufang --games=4` → 焰靖有触发、勤慎有触发，
  零触发 0 / 2；`npm run check -- wiring` 7 条全过；`npm run check -- ai` 6 片全过（139.7 秒）；
  `npm run check:selfplay:fast` 20 局 0 失败 0 拒绝（决策指纹必然变化，`hashAgg` 由 cefe678b… 变为 50b8a4d9…，
  变化来自这两条技能开始发动）。
- 遗留：`ZERO_TRIGGER` 还剩 5 条 `未接入`（谋戏志才【金烬】、SP许攸【轻袭】、闪王濬【乘流】、闪甄姬【称贤】、
  闪张辽【突围】），其中闪将三条属并行会话领地。

### 2026-12-10 F-314 双 SP鲁肃对局卡死：两名【盟谟】互相换牌，无懈窗口永不了结

- 文本依据：`generals.ts` SP鲁肃【盟谟】——「你可以将手牌弃至与一名其他角色等量，视为使用一张
  【无懈可击】并与其交换区域内的牌」。引擎口径（`respond-batch.ts` 的 盟谟 分支）：换完牌后
  `passedPlayerIds = []` 重开一问，这是「无懈可击可被再反制」的正常规则。
- 修复前现象：`probe:general --generals=lusu_sp --games=4` → **4/4 局 `ok=false`、平均步数 8000**、
  `盟谟×126799`（`赈济×16` 正常）。探针的阵容把同一名武将钉进**双方**，所以场上同时有两名 SP鲁肃：
  A 用盟谟把牌换过来 → 换完的牌堆让 B 也「换过来更值钱」→ B 再盟谟换回去 → A 又更值钱……
  一次翻转一次抵消，牌只是来回搬，窗口永远结束不了。
- 只读探针输出（`--games=1` 前的失败日志尾部）：
  `【SP鲁肃】发动【盟谟】，视为使用【无懈可击】，反制无懈，【顺手牵羊】继续生效` 紧接
  `【SP鲁肃】【盟谟】与【SP鲁肃】交换手牌与装备区`（两条日志名字相同，因为一方是暖色方、一方是冷色方，
  都是 SP鲁肃）。
- 改动位置：`client/src/engine/local-ai.ts` 新增 `mengmoChainBlocked(state)`——窗口的
  `lastNegateBySkill === true` 且 `lastNegateByIdx` 指向的武将持有【盟谟】时，返回 true；
  `aiAct` 的盟谟候选改用 `!mengmoChainBlocked(state)` 过滤。判定只看窗口记的「上一条无懈是谁、
  用什么打的」，不看牌价（换完之后牌价本来就会反过来）。
- 断言（修复前必红：`mengmoChainBlocked` 不存在，检查文件直接编译不过）：
  `checks/engine/_checks-ai-legality.ts` 三条——上一条也是盟谟 → 不再跟 / 上一条是实体【无懈可击】→ 仍可跟 /
  没有无懈窗口 → 不阻断。整局口径的证据用探针复测，不放进 CI（一次 4 局）。
- 验证：同命令复测 → **0 失败、平均步数 220、盟谟×16**（技能仍在用，不是靠禁用止住）；
  `_checks-ai-legality.ts` 全绿。
  （注：本机当时还有别的会话在跑 `_audit --swing` / `_regression`，4 局整局断言会让 check 变得很慢，
  所以只把判定放进 CI，整局证据留在本条目。）
- 补记（同日，见 F-316）：本条是**症状**不是根因。真正的根因是「场上出现了同一个武将」——
  夹具把同一套三名武将塞进双方。修法已改为夹具侧不重复 + 引擎选将唯一性断言，
  `mengmoChainBlocked` 退为第二道防线（单技能不自激），保留但不再是主修法。

### 2026-12-10 F-316 夹具把同一武将放进双方，才是「卡死」的根因：点将阵容改为两侧不重复

- 口径依据：用户指出——卡死根因是避免场上出现同一个武将，不少武将都有同类 bug
  （例：两个刘禅互相放权）。真实对局并不允许镜像：`localPickGeneral` 有
  「武将已被选走」校验（`local-match.ts` 跨阵营 `taken` 判定），`applyPointGenerals`
  点将时也按 `taken` 让另一方另选。**只有检查夹具绕过了这条规则。**
- 修复前现象（探针口径）：`probe:general --generals=lusu_sp --games=4` → 4/4 局 `ok=false`、
  平均 8000 步、`盟谟×126799`；`_audit --generals=<id>` 的强制阵容同样 warm = cool。
  两处都是 `warmPicked` / `coolPicked` 被写成同一套三名武将，于是双 SP鲁肃【盟谟】互顶、
  双刘禅互相放权这类镜像链在夹具里被稳定复现，而人类对局根本打不出来——问题被记成了「技能 bug」。
- 改动位置：
  - `checks/harness.ts` 新增 `forcedLineup(generalId, seat)`：固定陪练池
    `liubei/zhangfei/zhenji/sunquan/caocao/guojia/machao/huatuo/xiahoudun`，
    目标武将与 2 名队友坐暖方（`commander` / `flank` 决定座位），冷方取另外 3 名，两侧必不重复。
  - `checks/engine/_general-probe.ts`、`checks/engine/_audit.ts` 的 `forcedSetup` 改用该夹具。
  - `checks/engine/_checks-engine-rules.ts` 新增「阵容唯一性」段，并修正该文件尾部结构：
    `finishChecks('检查')` 原先排在【神吕布·狂暴】段之前，导致该段断言一直在退出后执行、
    从不影响退出码；现移到文件末尾（该段两条断言本次起真正生效，实测通过）。
- 断言（修复前必红）：
  - `点将夹具：目标武将坐暖方主将位 / flank 座位把目标武将放中间`；
  - `点将夹具：双方 6 名武将互不重复`（三组阵容，`Set.size === 6`）；
  - `选将：同一武将不能被另一方再选走`（`localPickGeneral` 的跨阵营去重）。
- 验证：
  - `probe:general --generals=lusu_sp --games=4` → **0 失败、平均 270 步、赈济×23 盟谟×10**；
  - `node scripts/run-engine-checks.mjs checks/engine/_checks-engine-rules.ts` → 全绿（含新增 6 条）。

### 2026-12-10 F-325 价值先验的参与度：窗口 6 等于关掉它；抬到 16–21% 仍无增益（P2 第二轮）

- 口径依据：`docs/design/ai-strength-roadmap.md`「P2 首轮实测」——重训后 holdout log-loss 0.5490、
  但竞技场 80 局只改写 5 次、40 胜 40 负。首轮结论是「先验没机会说话」，本条把「机会」量出来并证伪该解释。
- 只读诊断（`.batch/vp-engage.mjs` 读 2 局 `--fast` 轨迹，131 个出牌决策）：
  有 ≥2 条带 `act` 候选的决策 69 个；首名/次名分差 p25=19、中位 39、p75=71；
  按现接线（窗口 6、`final ≥ 通过线`）只有 3 个决策可参与（2.3%），窗口 12/20/30 分别 6.9% / 16.0% / 20.6%。
- 改动位置：
  - `client/src/engine/ai-variant.ts`：`ThresholdName` 增加 `VALUE_TIE_WINDOW` / `VALUE_SWAP_MARGIN`，
    默认值 6 / 0.002（与 `ai-sim.ts` 常量一致，注释里写明必须同步）。
  - `client/src/engine/local-ai-play-tail.ts`：`value_prior` 段改用 `thresholdFor(dc, ...)` 读取窗口与边距，
    默认行为不变（无补丁时取原常量）。
- 断言：`checks/engine/_audit-checks.ts` 四条——默认窗口/边距与引擎常量一致、具名阈值清单与默认值一一对应、
  窗口可被补丁覆写（20）。
- 两个 A/B（`--arena --games=50`，各 100 局，`--fast`）：

  | 补丁 | 窗口 / 边距 | `exp:value_prior` 命中 | 胜率 | Elo | p |
  | --- | --- | ---: | ---: | ---: | ---: |
  | `vp-window20` | 20 / 0.002 | 110 | 47.0% | −21 | 0.55 |
  | `vp-w30m10` | 30 / 0.01 | 173 | 46.0% | −28 | 0.42 |

- 结论：参与度提高 20–35 倍，胜率仍不动（略负、不显著）。价值先验的瓶颈不是接线密度，
  而是模型只看结果局面、看不到「这一步做了什么」。默认值保持不变，两个补丁留在 `.batch/`。
- 验证：`_checks-audit` 全绿；`--arena` 两个臂的命中/胜率如上（检查点已进 `.batch/arena-history.jsonl`）。

### 2026-12-10 F-317 爬塔敌人生成原样抽池：玩家自带的武将能当敌人刷出来（同一个武将上场）

- 口径依据：与 F-316 同一条——场上不应出现同一个武将。3v3（`localPickGeneral`）、
  斗地主（`commitLandlordPick`）、欢乐成双（`commitPairPick`）都有「武将已被选走」守卫，
  **爬塔的敌人生成没有**：`battleSpecFor` 的 `weakEnemyIds` / `fillFromPool` / 战役池都只按池抽，
  不看 `run.roster`。玩家带曹操，第一场敌人就可能刷出曹操；斗将（`duel`）按队列逐个配对，
  同名直接变成自己打自己。
- 修复前现象：同一批种子下 `battleSpecFor` 返回的 `enemies` 与 `run.roster` 有交集
  （新增断言在去掉修复时直接红：`随机战斗的敌方阵容里没有我方上阵武将` FAIL）。
- 改动位置：`client/src/modes/Roguelike/roguelike-run.ts`
  - 新增 `dedupeEnemiesAgainst(ids, allies, protect)`：与上阵（含战役 NPC）重复的敌人换成池内其他武将，
    保持下标与人数不变；`protect` 里的下标不替换——特殊战役的 `enemySkills` / `enemyEquip` 按下标对齐。
  - `battleSpecFor` 返回前统一走一遍（`enemyLineup`），`leaderId` 只在首领仍在阵容里时才给；
    斗将分支在建 `createDuel` 之前先剔掉我方上阵者。
- 断言：`checks/modes/Roguelike/_checks-roguelike.ts` 的「敌方阵容不与上阵重复」两条——
  6 个种子 × 整张地图的全部节点无交集、且确实覆盖到普通战斗与首领节点（>20 个节点）。
  顺带在 `_checks-ddz.ts` / `_checks-pair.ts` 补「同一武将不能被第二席再选走」各两条
  （这两条规则本来就有，但此前没有断言守着）。
- 验证：爬塔检查全绿；斗地主 / 欢乐成双检查全绿；
  `selfplay:roguelike --from=1300 --count=8` 跑完 8/8、异常 0（通关 0 是历史水平，
  12-06 的同口径批次同样 0%，与本次无关）。
- 残留（已定口径：战役允许同名武将）：特殊战役的固定敌人（雷狱 / 藤甲壁 / 连营火舟等）不替换，
  玩家正好带同名武将入场时仍是镜像；招募池也不为此排除任何武将。理由是固定敌人和
  `enemySkills` / `enemyEquip` / `enemyStartCards` 按下标对齐，换人会串技能、也毁掉战役身份。
  塔防是单位/牌组模式，同名单位是该模式的正常玩法，不在此列。



### 2026-12-10 F-313 批量自对弈改为可并发（`--jobs`）：同批种子 31 秒 → 10 秒

- 文本依据：`docs/design/ai-strength-roadmap.md`「测量预算」——AI 强弱的唯一判据是同种子、
  对调座位的成对胜率，而瓶颈一直是**测量吞吐**：完整搜索 342–411 秒/局（200 局 19 小时，等于做不起）。
- 修复前现象：`scripts/batch-selfplay.mjs` 用 `spawnSync` 逐局串行跑，本机 16 个逻辑核只有 1 个在干活；
  `selfplay:review` 想跑 20 局就要 2 小时。
- 改动位置：
  1. `client/scripts/batch-selfplay.mjs`：新增 `--jobs=N`（默认 1、上限 16）。
     单局改由 `runGame()` 异步 spawn，硬超时语义不变（SIGTERM，5 秒后补 SIGKILL），
     stdout 限长 32 MB、stderr 只留尾部 1 MB；结果按下标落位，**汇总仍按任务顺序**，
     所以 `games.jsonl` 行序与每局 `hash` 都不受并发影响。每局参数抽成 `gameArgsOf()`，串行/并发共用一份。
  2. `client/checks/engine/_batch-parallel-check.ts`（新增，4 条断言）+ `checks-manifest.json` 登记。
  3. `AGENTS.md` 两条自对弈小节的耗时说明、`docs/design/ai-strength-roadmap.md`「测量预算」补并发口径。
- 断言（修复前必红：`--jobs` 参数不存在，脚本直接报未知参数）：并发与串行局数一致 / 行序一致 /
  每局 `hash` 一致 / `hash` 非空。跑 4 局（2 种子 × 2 档），约 25 秒（含两次打包）。
- 验证：同 6 种子（2000–2005）`--jobs=3` **10 秒** vs `--jobs=1` **31 秒**（3.1×），
  6 局 `hash` 逐条一致；`--timeout=1` 两局并发 → 两局都判 `kind:timeout`、退出码 1（超时链未被并发打乱）；
  `npm run check -- batch-parallel` 4 条全过。
- 预算重算：**只确认了 `--fast`（`selfplay:bug`）这一档**——同 6 种子 31 秒 → 10 秒，`hash` 一致。
  完整搜索档（`selfplay:review`）反而不能开高并发：实测 `--from=3200 --count=8 --jobs=6` →
  **6/8 局在 900 秒上限被杀**（完成 2 局，总耗时 6490 秒）；同机当时还有别的会话在跑 `_audit --swing` /
  `_regression`，但即便折半算，6 个完整搜索进程也确实把单局从 342–411 秒拖到 >900 秒。
  结论：`--fast` 用 `--jobs=6`；完整搜索档 `--jobs=1..2` 并把 `--timeout` 提到 1200 秒以上。
  `_audit.ts --arena` 是单进程内串行，**完全不受益**，200 局成对胜率仍是 7.2 分钟——那条尺子要提速得单独拆多进程。
- 内存口径：完整搜索单局约 1 GB，16 核 / 31 GB 上 `--jobs=6` 内存够、CPU 不够；别超过 10。



### 2026-12-10 F-311 SP许攸【轻袭】零触发：【离叛】的势力选项没有专属打分，永远落到「不发动」

- 文本依据：`generals.ts` SP许攸【轻袭】（群势力技）——出牌阶段每名角色限一次，可获得攻击范围内
  任意名角色各一张牌；【离叛】——回合结束可变更势力至任意势力，摸 X 张并获得一个额外出牌阶段。
  SP许攸初始势力为魏，不先改群，【轻袭】的门槛 `kingdomOf(active) === 'qun'` 永不成立。
- 修复前现象：`probe:general --generals=xizhicai_mou,xuyou_sp --games=4` → `离叛×51 轻袭×0 烬灭×28`。
  轨迹里【离叛】的询问带 `options:["shu","wu","qun","decline"]`，`chosen` 恒为 `decline`：
  选项打分只认固定的几类 label，势力名一项都认不出 → 全 0 分 → 兜底放弃。
- 只读探针输出：`_batch-game.ts --seed=4300 --generals=xuyou_sp --fast --trace-all` →
  同一回合内 `lipan` 询问连续出现且 `chosen:"decline"`，`轻袭` 一条都没有。
- 改动位置：
  1. `client/src/engine/ai-skill-option.ts`：`switch (skillId)` 新增 `case 'xuyou_sp_lipan'`——
     按「盟友多、敌人少」给四个势力算账（盟友 ×10 +15；同势力敌人 ×6 −16），
     群势力在【轻袭】本回合有目标时再 +8（否则平手会挑到别的势力，轻袭整条线白断）；
     全为负才放弃。
- 断言（修复前必红）：`checks/engine/_checks-ai-legality.ts` 两条——
  `离叛：轻袭能开时优先变群（同分靠加分打破）`、`离叛：没有轻袭时不额外偏向群`。
- 验证：同命令 4 局 → `离叛×116 轻袭×16 烬灭×16`（烬灭下降是因为变群后失去魏势力技，属预期权衡）；
  `npm run check -- wiring` 7 条全过（`xuyou_sp_qingxi` 已从 `ZERO_TRIGGER` 与分诊表删除）。

### 2026-12-10 F-312 谋戏志才【金烬】零触发：报价 / 牌名 / 选牌池三处都缺，且选牌池指错了地方

- 文本依据：`generals.ts:1529` 谋戏志才【金烬】——「你可以移出本回合弃牌堆中任意张不同花色的牌并
  失去本技能，视为使用一张普通锦囊牌，然后你下次受到伤害的回合结束时令一名角色获得移出牌和本技能」。
- 修复前现象：`probe:general --generals=xizhicai_mou --games=4` → `金烬×0`（`薪传` 为被动，另计）。
  三处缺失叠在一起：
  1. 出牌阶段没有【金烬】报价（`local-ai-play-candidates.ts` 搜不到该 id）；
  2. 牌名询问 `xizhicai_mou_jinjin_name` 无专属分支，通用打分不认识 `duel` / `dismantle` 这类 action，
     全 0 分 → 放弃；
  3. 选牌询问 `xizhicai_mou_jinjin_pick` 的候选是**本回合弃牌堆**的牌，而通用选牌池取的是
     「自己手牌 + 装备区」，过滤后为空 → 放弃。
- 只读探针输出：接线后单局轨迹（seed 5100）`skill:{"skillId":"xizhicai_mou_jinjin_name",
  "options":[…,"duel",…],"chosen":"duel"}`，随后 `attack_duel` 正常结算；
  接线前同一位置是 `skill_pick_card:decline` + `candidates:[]`，并且**每次决策都重新报价**，
  引擎侧无进展 → 该局步数一路涨到 2.5 万步才被超时杀掉（这是这三处同时缺失时的表现，不是独立的引擎 bug：
  报价一次就成功的话技能立刻失去，不会再报）。
- 改动位置：
  1. `client/src/engine/local-ai-play-candidates.ts`：新增【金烬】报价——本回合弃牌堆有牌、
     且「决斗 / 过河拆桥 / 顺手牵羊 / 无中生有」里至少一张当前有合法目标（`virtualTrickUsable`）才报；
     群体锦囊不进表（同样会打到己方）。
  2. `client/src/engine/ai-skill-option.ts`：新增 `case 'xizhicai_mou_jinjin_name'`，
     按「决斗 → 拆 → 顺 → 无中生有」取第一项，都没有才放弃。
  3. `client/src/engine/ai-respond-targets.ts`：`respondSkillPickCard` 里【金烬】单独分支，
     从 `state.discard` 按花色各取一张（单张取 `keepValue` 最低的），张数不超过 `maxPicks`。
- 断言（修复前必红）：`checks/engine/_checks-ai-legality.ts` 六条——
  `金烬：本回合弃牌堆有牌会报价`、`金烬：弃牌堆空时不报价`、`金烬：声明牌名优先【决斗】`、
  `金烬：只剩群体锦囊时收手`、`金烬：移出的牌从弃牌堆里选（手牌池里没有）`、
  `金烬：按花色各取一张，不超过 maxPicks`。
- 验证：同命令 4 局 → `薪传×0 金烬×50`；`npm run check -- wiring` 7 条全过
  （`xizhicai_mou_jinjin` 已从 `ZERO_TRIGGER` 与分诊表删除）；`_checks-ai-legality.ts` 全绿。
- 遗留：`ZERO_TRIGGER` 还剩 3 条 `未接入`（闪王濬【乘流】、闪甄姬【称贤】、闪张辽【突围】），
  按分工归并行会话。



#### 依据

- [test-decision-ab.md](file:///C:/Users/ASUS/MyProjects/SGSOffline/docs/design/test-decision-ab.md) 第 4.2 节：`uncomparable` 既不是错手、也不是「这一步没问题」，而是尺子对这批技能沉默。
- 实测：20 局（种子 2000–2019）曾积 48 个这样的决策；换到 2000–2005 六局又冒出 8 个新键；武将池扩容后再换一批。

#### 修复前现象

- 20 局扫描：`feishi_zanhe` 18、`guanyu_jie_yijue` 6、`zhuzhi_anguo` 6、`sunjian_shan_pingtao` 5、`dongbai_lianzhu` 5、`zhongyao_sp_huomo` 2、`skill:zhiheng` 2、`skill:fanjian` 2、`skill:guose_mou_discard` 1、`menghuo_mou_jixu` 1，全部「报价了、AI 也选中了，但没有可执行形态」。
- 再取 2000–2005 六局：`skill:xiangchen`、`skill:lijian`、`skill:qiangxi`、`zhurong_changbiao` 又是 8 个。
- 后果是「零错手」的报告里混着大量未测点：AI 真在用这些技能，而每一处「该不该发」的复盘都被静默跳过。

#### 改动

- 报价侧补 `act`（`local-ai-play.ts` / `local-ai-play-candidates.ts`）：`feishi_zanhe`、`zhuzhi_anguo`、`guanyu_jie_yijue`、`zhongyao_sp_huomo`、`sunjian_shan_pingtao`、`dongbai_lianzhu`、`skill:zhiheng`、`skill:fanjian`、`skill:guose_mou_discard`、`menghuo_mou_jixu`、`skill:xiangchen`、`skill:lijian`、`skill:qiangxi`、`zhurong_changbiao`（两个站点）、`sunquan_zhi_zhenxian`、`xumu_yanjiao`、`sunquan_sp_zhiheng`。
- [checks/engine/_decision-ab-check.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/checks/engine/_decision-ab-check.ts)：新增覆盖率守卫——固定 6 局（种子 2000–2005、brawl 池、关搜索档位），断言「被选中的出牌候选一定带 `act`」，失败时打印 `seed:key`。
- [checks/engine/_decision-ab.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/checks/engine/_decision-ab.ts)：`--plies` 默认 8 → 12（依据见 F-247 的深度实测）。

#### 验证

- `npm run check:ab`：14 条断言全过，6 局守卫耗时 7.1 秒（关搜索档位；默认档位下同样的 6 局要几十分钟）。
- 反向验证：把 `skill:xiangchen` 的第 6 参去掉，守卫立刻变红并报出 `2002:skill:xiangchen`；恢复后转绿。
- 覆盖率：20 局扫描 `uncomparable` 48 → 6 → 0；六局守卫 8 → 0。
- `npx tsc -b` 在本次改动范围内 0 错误（工作区另有 `simayi-shan-skills.ts` / `turn-start-phase.ts` 的 4 条 `tuiguSkippedRound` / `beishiMark` 报错，来自正在接入的司马懿闪，与本次改动无关）。
- 决策指纹不可比：工作区在此期间被并行改动（黄忠闪 / 刘备闪 / 马超闪 / 杨仪 / context-owner 审计），`check:selfplay:fast` 的 `hashAgg` 已从 `8189ff1f7a60ef3b` 变为 `cefe678b4941e24a`、`maxSteps` 882 → 492，变化来自那些改动，不是补 `act`。补 `act` 只写 trace 的 `act` 字段，语义上不参与决策。

### 2026-12-10 F-290 乱斗池第十九批(4/7)：闪司马懿（鹰视 / 蜕骨 / 背誓）入池

- 文本依据：`generals.ts` 闪司马懿（魏，4 体力）——鹰视（翻面时观牌堆底 3 张，用其中的牌蓄谋，其余牌与区域内一张牌放回牌堆顶/底）；
  蜕骨（回合开始时翻面：摸 X 张且本回合手牌上限 +X，X 为存活势力数；可令一名装备区有牌的角色收回全部装备；
  每轮结束若本回合未行动过则执行一个额外回合；失去最后一张装备后回复 1 点）；背誓（锁定技，有角色于你的回合内失去装备牌后，其下次受到的伤害 +1）。
- 实现口径：
  1. 蓄谋张数 = `min(2, 已死亡角色数)`（用户确认），取观到的 3 张里 `cardKeepValue` 最高的 N 张扣进判定区；
     区域内最低价的一张放牌堆顶，其余回牌堆底；无询问（简化，日志可见）。
  2. 蜕骨走「回合开始询问 → 翻面」：翻面直接置 `flipped`（并补一次鹰视），不做 `flipGeneral` 的通用翻面链，
     避免与鹰视互相调用；摸牌数用 `kingdomCount(state)`，手牌上限写 `handLimitDelta`（仅蜕骨持有者回合开始清 0）。
  3. 额外回合不走 `startNewRound`，而是「回合结束记 `tuiguSkippedRound` → `resumeAdvanceAfterTurn` 消费」，
     与苦渡 / 放权同一范式（`turn-advance.ts`）。
  4. 背誓挂在 `clearEquipSlot`（装备离开的唯一出口）：`activeGeneralIndex` 的持有者带背誓且 ≠ 失去装备者时打
     `beishiMark`，`dealDamage` 里 +1 后清标记。
- 改动位置：`game-actions/simayi-shan-skills.ts`（新建）、`respond-tail.ts`（flipGeneral 调鹰视）、`base.ts`（`clearEquipSlot` 调背誓 +
  蜕骨失最后装备回血）、`damage.ts`（背誓 +1）、`turn-start-phase.ts`（蜕骨回合开始询问）、`turn-end-phase.ts`（记跳过轮次）、
  `turn-advance.ts`（额外回合）、`pending-context.ts`、`generals.ts` / `BRAWL_POOL_IDS` / `skill-packs-load.ts` /
  `general-meta.ts` / `general-archetypes.ts`、标签表行 426。
- 验证：`node scripts/run-engine-checks.mjs checks/engine/_checks-simayi-shan.ts` → 18/18。

### 2026-12-10 F-291 乱斗池第十九批(5/7)：闪张角（相濡 / 悟道 / 惊雷）入池

- 文本依据（用户更正后的版本）：相濡——当一名已受伤其他角色/你受到致命伤害时，你/已受伤其他角色可以弃置两张牌防止此伤害，
  若有角色因此失去所有手牌，其他角色可依次交给其一张牌（觉醒前为「交给伤害来源一张牌，本回合此后改为弃置两张」）；
  悟道（觉醒技，一名角色进入濒死状态时若你没有手牌：+1 上限、回复 1 点、获得惊雷、修改相濡）；
  惊雷（准备阶段或有人死亡后，选一名角色，令任意名手牌数之和小于其的角色各对其造成 1 点雷电伤害）。
- 实现口径：
  1. 「致命伤害」没有独立钩子，用 `registerDamageInterceptHook` 里 `target.hp - amount <= 0` 判；放弃时按
     `dealDamage(..., { skipXiangru: true })` 原样补结算（与积善 / 对辩同源）。
  2. 谁付代价在引擎里无法跨玩家询问，确认一律发给闪张角，代价从应付出的一方扣（已写入文件头，属唯一偏差）；
     觉醒后「其他角色依次交给其一张牌」按每个有手牌的其他角色各交一张自动结算。
  3. 惊雷三段询问：确认 → 选目标 → 多选帮手（`maxCount`），合计手牌数必须小于目标手牌数，逐个 `dealDamage(nature: 'thunder')`。
- 改动位置：`game-actions/zhangjiao-shan-skills.ts`（新建）、`turn-start-phase.ts`（准备阶段调惊雷）、`dying-hooks.ts` 登记（
  悟道 order 5 / 惊雷死后 order 30）、`pending-context.ts`、`generals.ts` / 池 / 技能包 / meta / archetypes、标签表行 427。
- 验证：`_checks-zhangjiao-shan.ts` → 19/19。

### 2026-12-10 F-292 乱斗池第十九批(6/7)：闪陆抗（筑围 / 匡谏）入池

- 文本依据：筑围（出牌阶段限一次或其他角色使用牌指定多个目标后，可移动场上一张装备牌，然后可令一名攻击范围内角色数为 0 的角色失去 2 点体力）；
  匡谏（可将一张装备牌当任意基本牌使用，无次数限制；结算后目标为其他角色则其使用弃牌堆中的此装备牌，不为其他角色则当前回合角色下一张牌可额外指定你为目标）。
- 实现口径：
  1. 移牌复用 `applyFieldMove`（与巧变 / 尊嫡同一套合法性与结算），流程为「选来源 → 选去处 → 选牌」。
  2. 「攻击范围内角色数为 0」用 `getAttackRange(...).inRange` 逐个统计，0 者为候选。
  3. 匡谏转化选项取【杀】/【桃】/【酒】（【闪】只能响应，进不了主动技），【杀】走 `useVirtualSlash({noRange,noLimit})`；
     目标为其他角色时把那张装备牌从弃牌堆装回目标装备区；自己吃桃/喝酒则登记 `kuangjianExtraTargetIdx`（额外目标仍由 UI 正常选）。
  4. 多目标触发点挂在 `dispatchCardUse` 的 `noteYangjuCardUse` 之后（`maybeZhuweiMultiTarget`）。
- 改动位置：`game-actions/lukang-shan-skills.ts`（新建）、`card-play.ts`、`pending-context.ts`、`state.ts`、`generals.ts` / 池 / 技能包 / meta / archetypes、标签表行 428。
- 验证：`_checks-lukang-shan.ts` → 11/11。

### 2026-12-10 F-293 乱斗池第十九批(7/7)：闪张辽（整兵 / 突围）改版

- 文本依据（用户新版）：整兵——群势力技，出牌阶段限三次，重铸一张牌：【杀】本回合手牌上限 +2；【闪】摸一张；
  【桃】/【酒】视为使用此牌；三项均触发过则变更势力至魏。突围——魏势力技，出牌阶段每名角色限一次，
  获得攻击范围内任意名角色各一张牌，然后下一张牌无次数限制；此阶段内对其造成伤害后视为未对其发动过；
  本回合结束时其中未受伤者各获得你一张牌。
- 改动：
  1. 整兵（`skill-resolve.ts`）：手牌上限 +1 → +2；【桃】/【酒】从「回合结束时额外出牌阶段」改为**立即结算**
     （桃回血 / 酒置 `wineDrunk`，用户确认的口径）；`zhengbinExtraPhase` 不再置位。
  2. 突围从「出牌阶段开始时询问」改成真正的**主动技**：原来那段只 push 了确认询问而没有处理器（死询问），
     现已删除；新实现 `game-actions/zhangliao-shan-skills.ts` → 多选目标（`_pick`，`maxCount`）→ `gainRandomCardFrom` 各拿一张，
     `extraSlashCount += 1` 作为「下一张牌无次数限制」，记 `tuweiDebt`；造成伤害后（aftershock 53）把该角色从 `tuweiUsed` / `tuweiDebt` 移除，
     可再拿一次；`maybeTuweiEnd` 在回合结束把牌还给它。
- 验证：`_checks-skills-3b.ts` 闪张辽段全部转绿（整兵 9 条 + 突围 12 条）。

### 2026-12-10 F-294 乱斗池第十八批：闪邓艾 / 闪王濬 / 闪诸葛诞 / 闪甄姬 / 闪郭照（10 个技能）

- 文本依据（用户 2026-12-10 原文，`generals.ts` 为权威）：
  1. 闪邓艾：辟奇——出牌阶段限两次，视为对一名其他角色使用【顺手牵羊】（两次目标不能相同）。此牌结算过程中，
     目标及其相邻角色可将【闪】当【无懈可击】使用直到本回合结束，然后你再视为对其及一名如此做的角色使用【杀】；
     骤临——锁定技，当你使用【杀】造成伤害时，若本回合开始时你不在受伤角色的攻击范围内，此伤害 +1。
  2. 闪王濬：乘流——准备阶段，可对一名装备区内牌数小于你的角色造成 1 点伤害或视为对其使用火【杀】，
     然后可弃置装备区内一张牌，对一名本回合未以此法选择过的角色重复此流程；舰楼——当你使用装备牌时可摸一张牌；
     每回合每副类别限一次，当一张装备牌进入弃牌堆时可获得之，若不为本回合第一次则弃一张牌，然后若该装备栏没有牌则使用之。
  3. 闪诸葛诞：坐瞻——游戏开始时选你与两名其他角色，攻击范围 +X（这些角色最大的体力值，至多 5），
     坐瞻角色死亡后你与一名坐瞻角色各从弃牌堆获得两张牌名各不相同的基本牌；摧冰——锁定技，出牌阶段结束时手牌摸或弃至
     与攻击范围内角色数相同，若因此弃牌则弃场上至多等量张，否则跳过弃牌阶段；阑干——锁定技，其他角色死亡后选回复 1 点体力或摸两张牌，
     每选一项攻击范围 -1（至多 -X）。
  4. 闪甄姬：济乡——回合内每种牌名限一次，当一名其他角色需要使用或打出一张基本牌时，可弃置一张牌令其视为使用或打出之，
     然后你摸一张牌并令「称贤」于此阶段可发动次数 +1；称贤——出牌阶段限两次，可将一张手牌当一张本回合未以此法使用过的普通锦囊使用，
     目标数不超过原牌合法目标数。
  5. 闪郭照：偏宠——每回合限一次，每阶段结束时若你于此阶段内失去过牌，可判定，红/黑则摸此阶段进入弃牌堆的红/黑牌数量的牌；
     尊位——出牌阶段限一次，选一名其他角色并选一项后永久移除该项（摸至其手牌数且至多 5 / 移其装备至不少于其 / 回复至其体力）。
- 实现口径：
  1. 辟奇：`executeVirtualTrick(STEAL)` 开无懈窗口，把「目标 + 存活相邻座位」写进 `NegateWindow.pibiSeats`；
     `canRespondNegate` 与 `handleNegateRespondImpl` 各加一条【闪】当无懈的分支（记录 `piqiResponder`）；
     后半段【杀】挂在 `executeDeferredTrickEffect` 的 `steal` 分支，push `autoExecute` 询问（排在选牌之后）。
     两段式是为了不动「顺手牵羊」原有结算顺序。
  2. 骤临：回合开始写快照（`recordZhuolinTurnStart`），伤害钩子 order 56 判 `damageCardId` 是【杀】且目标不在快照内。
  3. 乘流：三段循环询问（目标 → 伤害/火杀 → 是否弃装备），准备阶段用 `maybeChengliuTurnStartAsk` 自动询问
     （引擎入口 `handleUseSkill` 要求出牌阶段，准备阶段主动技只能走询问）。
  4. 舰楼：①挂在 `card-play.ts` 装备牌结算之后；②用「本回合进弃牌堆且未被检视过」的懒检测，在出牌阶段结束与回合结束各扫一次，
     副类别按装备槽位区分。
  5. 坐瞻：开局两段选人（先一人再一人，避开多选 UI）；范围加值在 `getAttackRange` 内按 `zuozhanSeats` 当前体力实时计算（体力变化立即生效）；
     死亡询问钩子 order 26 发牌（两张牌名各不相同的基本牌）。
  6. 摧冰：出牌阶段结束检查点（`turn-manager.ts` 进弃牌前），弃牌时优先弃敌方装备区的牌；摸牌 / 恰好相等时置 `skipDiscardPhase`。
  7. 阑干：死亡询问钩子 order 27，询问选项后 `langanPenalty += 1`，范围计算里直接扣减。
  8. 偏宠：阶段结束检查点抽到独立 `pianchong.ts`（避免 turn-* 与技能文件成环），用「区域牌 id 差集」判是否失去过牌、
     「弃牌堆 id 快照差集」数红黑；判定直接翻牌堆顶（不走 `performSkillJudge`，避免与鬼才 / 缓释 / 天妒的 resume 死锁）。
  9. 尊位：选项按「已移除 / 当前不可执行」过滤后只发可执行的项，执行后写入 `zunweiRemoved` 永久移除。
  10. 称贤：选牌 → 选锦囊名（`cx:` 前缀）→ 单目标再选目标；牌名池 = 虚拟锦囊表 + 【无中生有】，
      过滤本回合已用过的牌名与无合法目标者；`chengxianLimit = 2 + chengxianBonus`（供济乡加次数）。
  11. 济乡：本项目响应链没有「他人代打」原语，因此不改协议，改为**在「放弃响应」的路口拦截**——
      `respond-tail.handleRespond` 在真正处理之前调 `maybeJixiangHelp`：只认「纯放弃意图」（无 `cardId` /
      `action` / `cardIds` / `targetIndex`），按队首 `pending.type` 映射所需基本牌（闪 / 杀 / 桃），
      找一名有【济乡】且本回合该牌名未用、付得起牌的存活角色；命中则把原意图存进 context，改为询问该角色
      （`zhenji_shan_jixiang_ask`），询问 `unshift` 到原响应之前。答应后弃一张（手牌或装备区）→ 构造虚拟基本牌
      临时进目标手牌 → 用**目标自己的 `playerId`** 调 `handleRespondImpl` 走完整原有结算（闪 / 拼杀 / 南蛮万箭 /
      濒死救援共用一条路径）→ 清掉虚拟牌 → 记账（`jixiangTurn` / `jixiangNames`）→ 摸一张 → `boostChengxian`。
      拒绝则把暂存的放弃意图原样重放，不打乱原结算顺序。
- 改动位置：`game-actions/{dengai-shan, wangjun-shan, zhugedan-shan, zhenji-shan, guozhao-shan}-skills.ts`（新建）、
  `pianchong.ts`（新建）、`game-actions/{card-play, respond-batch, respond-confirm, setup, skill-packs-load}.ts`、
  `card-utils.ts`、`game-state.ts`（`RangeSubject` 与 `getAttackRange`）、`turn-start-phase.ts`、`turn-manager.ts`、
  `turn-finish.ts`、`pending-context.ts`、`shared/src/types/{general,state,cards}.ts`、`generals.ts`（5 名定义 + 池 + 变体登记）、
  `general-meta.ts`、`general-archetypes.ts`、`pages/game/skill-buttons.ts`、`local-ai-play.ts`（辟奇 / 尊位报价）、
  `checks/engine/_checks-shan18.ts`（新建，42 条断言）、`checks-manifest.json`、`game-actions/respond-tail.ts`
  （`handleRespond` 的济乡拦截点）、`zhugedan-shan` 等 5 名将原画 `public/generals/*.webp` 与 `src/data/generalImages.ts`。
- 验证：`npx tsc -b` 无本批 `src/` 错误；`_checks-shan18.ts` 42/42（含济乡 10 条：拦截成询问 / 满意结算 / 弃一摸一 /
  记账 / 称贤 +1 / 虚拟牌不残留 / 同回合同牌名限一次 / 拒绝时原放弃重放且不记账）；`_variant-check` / `_skill-id-check` /
  `_context-keys-check` / `_legal-check` / `_images-check` 全绿；`selfplay:bug --from=5600/5620 --count=20 --generals=…`
  两批均 → 完成 20 / 卡死 0 / 异常 0 / 超时 0 / 崩溃 0 / 协议 0 / 拒绝 0（本批前两批曾出现 119 / 94 次拒绝，
  已由 AI 报价口径修正）；`check:regression` 6 个场景全部完成、退出码 0（3v3 暖/冷、pair 暖/冷、斗地主地主/农民）。
- 遗留（本批未完成，不得视为已交付）：
  1. 标签表：`generals-tags.xlsx` 未加 5 行。`npm run tags:gen` 当前仍被并行批次（第十七批 7 名将缺标签）阻断，
     补行也仍会失败，需等并行批次一并补齐后再生成。
  2. AI：`respondSkillActivateConfirm` 补了济乡分支——被帮助者不是敌人就发动（替对手挡刀无意义），
     选牌走 `respondSkillPickCard` 通用池（候选含装备区，弃最便宜的一张）。自对弈实测已出现 accept + 选牌。- 补记（同日，并行批次继续加将）：基线快照随池子刷新为 380 名武将 / 209 个主动技 / 11 条零触发，
  新增分诊：闪王濬【乘流】、闪甄姬【称贤】、闪张辽【突围】（各按 3–4 局复核仍 0 次，记 `未接入`）；
  闪刘备 / 闪马超 / 闪黄忠 / 闪司马懿 / 闪陆抗 / 闪张角 等探针均已有触发。
  `gen-wiring-baseline.mjs` 会保留已有分诊、只给新出现的零触发写「未接入（未复核）」。

### 2026-12-10 F-294 闪陆抗【筑围】选牌段接上 AI（探针里成对的「请选择一张牌」拒绝）

- 现象：`probe:general --generals=lukang_shan --games=4` 的控制台出现成对拒绝：
  `[local-ai] 首个负载被拒绝 { type: 'skill_pick_card', skillId: 'lukang_shan_zhuwei_card' … error: '请选择一张牌' }`
  紧跟 `放弃也被拒绝，强制跳过以避免卡死`；同一批 筑围 只触发 8 次（真实发动被卡在选牌段）。
- 根因：筑围选牌段的候选牌在**来源角色的装备区**（`candidateCardIds` 来自 `movableFieldCards(src, dest)`），
  而 `respondSkillPickCard` 的通用池是 `self.hand ∩ candidates`，必为空 → 不写 `cardIds` 也不写 `decline`
  → 引擎按「请选择一张牌」驳回，AI 退到放弃又被同一个 handler 驳回。与振翼（势赵云）当初同一种形态。
- 修复：`ai-respond-targets.ts` 的 `respondSkillPickCard` 增加 `lukang_shan_zhuwei_card` 分支，
  按 `ctx.zhuwei_src` 取来源装备区里保留价值最高的一件（移牌目的地通常是自家人）。
- 验证：`_general-probe.ts --generals=lukang_shan --games=4` → 筑围 由 8 次升到 69 次，拒绝日志消失；
  4 局 0 失败。

### 2026-12-10 F-295 闪张辽【突围】AI 永不发动（整兵凑不齐三项、势力停在群）

- 现象：`probe:general --generals=zhangliao_shan --games=4` 报「主动技零触发：突围」，整兵 30 次、
  突围 0 次，日志里从未出现「已触发所有选项，势力变更为魏」。
- 根因：整兵的 AI 报价固定挑「保留价值最低的一张」，于是永远只重铸【杀】；
  其余两支（【闪】/【桃】或【酒】）碰不到，`zhengbinOptions` 永远到不了 3 项，势力停在群，
  而突围是魏势力技 → `skillKingdomAllowed` 直接拒绝，AI 一次都发不出来。
- 修复：`local-ai-play-tail.ts` 整兵报价改成「只挑还没拿到的选项对应的牌」，
  代价从小到大排：【酒】（本身即视为使用，白赚）>【桃】（残血才值）>【闪】>【杀】，
  都拿不到才退回原来的废牌重铸。
- 验证：同一探针 → 整兵 27 次、**突围 59 次**，零触发清零；4 局 0 失败。
  接线门禁 `_wiring-gate-check.ts` 8 条全绿（基线由 `probe-brawl.json` + 本批 4 局复核重建）。

### 2026-12-10 F-296 接线基线随第十九批重建（提示：第二十批 2 条零触发已入队）

- 基线重建：`node scripts/gen-wiring-baseline.mjs .batch/probe-brawl.json .batch/probe-new.json
  .batch/probe-shan19-all.json .batch/probe-shan20.json` → 380 名武将 / 209 个主动技 / 零触发 10 条。
- 本批 7 名闪将（黄忠 / 刘备 / 马超 / 司马懿 / 张角 / 陆抗 / 张辽）4 局复核后**主动技零触发为 0**；
  闪司马懿【背誓】是锁定技不写日志，属低置信，不列分诊。
- 并行会话的第二十批（闪邓艾 / 闪郭照 / 闪王濬 / 闪甄姬 / 闪诸葛诞）同时进池，探针里
  `wangjun_shan_chengliu`（乘流）、`zhenji_shan_chengxian`（称贤）仍为 0 次，
  基线按「未接入（未复核）」登记，等该批自己消掉——不属本批改动。

### F-247 决策 A/B 只在报价表内部比较，「规则层压根没报价的动作」永远测不到（P1，已修复）

#### 依据

- [test-decision-ab.md](file:///C:/Users/ASUS/MyProjects/SGSOffline/docs/design/test-decision-ab.md) 原第 4 节局限 3：只测报价表内的候选，「规则层根本没报价的好动作」测不到——那需要 legal-actions 全枚举。
- 这一层补 `act` 补不上：那些动作连候选都不是，`uncomparable` 也计不到它们。

#### 修复前现象

- 所有 A/B 结论都是「在 AI 想到的 3–4 条里挑最好的」，无法回答「AI 是不是压根没想到那条」。
- 用户三大痛点里「武将不会用」正对应这里：技能没接线时，不是选错时机，而是从未进过候选表。

#### 改动

- 新增 [ai-legal-probe.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/ai-legal-probe.ts)：`enumeratePlayActions`（牌走 `cardUseInfo`，技能在克隆局面上用 `applyPlayAction` 真发一次）、`legalGap`、`quotedPlayIds`。
- [_decision-ab.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/checks/engine/_decision-ab.ts)：新增 `--include-legal`（+ `--legal-extra`，默认 4）把合法动作并进候选池；新增 `--legal-gap` 宽口径统计；并入前逐个试执行，被拒的动作剔除。
- [_decision-ab-check.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/checks/engine/_decision-ab-check.ts)：新增 4 条断言（枚举能列出能出的牌、漏报价方向、全报价时不误报、同名牌不算漏、逐目标枚举）。

#### 验证

- `npm run check:ab` 16 条断言全过。
- `--legal-gap` 8 局：532 个出牌决策、345 个"有漏"、583 条。**比例无信息量**，是宽口径的必然结果。
- 两个口径陷阱，都由实测发现并修正：
  - 按牌 id 对照 → 同名牌互相当漏报，8 局 717 条；改按牌名后降到 583 条（`attack` 从 196 降到 129）。
  - 目标只取 `targets[0]` → `seed=2000 step=22` 的 `legal:dismantle→0` 读出 −44.9（打队友），改成逐目标后 `→2` 是 −41.1、被选中的 `dismantle` −11.5，靶子才对得上。
- `--include-legal` 单点：`seed=2000 step=22` 候选池出现 `legal:attack→0/→2`、`legal:dismantle→0/→2`，判定 ok。
- 浅层假阳性再现：`seed=2005 step=111` 在 `worlds=8 plies=12` 判 `legal:liulanzhi_xiangfu` 100%/gap 37.6（misplay），`worlds=16 plies=20` 掉到 56%/ok；且该技能本就有报价（`local-ai-play.ts` 的 `skill:liulanzhi_xiangfu`），只是那步没进 top-K——正是宽口径的典型假信号。
- 本次新增代码 `npx tsc -b` 0 错误；工作区其余 12 条报错来自并行改动（`_checks-shan18.ts` 的 `BasicCardName.SLASH`、`hand-area.tsx` 拆分中的模块路径），与本次无关。

### F-248 界贾诩的【乱武】从没被 AI 报价过：限定技整局一次都不发（P1，已修复）

#### 依据

- [test-decision-ab.md](file:///C:/Users/ASUS/MyProjects/SGSOffline/docs/design/test-decision-ab.md) 局限 3 与 [ai-strength-roadmap.md](file:///C:/Users/ASUS/MyProjects/SGSOffline/docs/design/ai-strength-roadmap.md) 的 P1「有分无候选」清单。
- 旧决策尺子只能回答「AI 想到的几条里哪条更好」，回答不了「AI 是不是压根没想过发动这个技能」。

#### 修复前现象

- `local-ai-play*.ts` 里 `jiaxu_luanwu` / `jiaxu_jie_luanwu` **0 处出现**，界贾诩的限定技从未进过候选池，整局一次都不会发。
- `ab:decision --include-legal` 在 `seed=2004 step=87` 抓到该动作：深推 `worlds=24 plies=24` 均值 **359.1**，AI 实选【铁索连环】重铸 **266.1**，gap **93**，配对胜率 **0.88（21/24 世界）**——判定 misplay，且是宽口径下少数几个在加深推演后不掉的稳定信号。
- 应答侧其实早就接好了（[ai-respond-branches.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/ai-respond-branches.ts) 的 `SKILL_LUANWU_RESPONSE` 分支），缺的只有外报价：别人发了乱武 AI 会应答，自己拿着乱武则永远不发动。

#### 改动

- [local-ai-play.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai-play.ts) 紧跟【神愤】之后新增乱武报价，与神愤同构按「敌人的损失 − 队友的损失」估净收益：每人的损失取下限——手里有【杀】时多半会交杀（约一张牌 45），没有则必掉 1 血（120），净收益为正才发。
  - 首版把 `allies`（含自己）直接投进减项，等于把发动者本人那张【杀】也算成队友损失，条件恒不成立、报价永远发不出来；改成 `index !== self` 后候选池才出现该条。
- [_decision-ab-check.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/checks/engine/_decision-ab-check.ts)：新增 2 条断言——构造「敌方三人无【杀】、队友各留一张【杀】」的固定局面，要求 `skill:luanwu` 必须进候选池、且候选带可重放的 `act`。

#### 验证

- 反向验证：把报价条件临时改成 `false && (...)`，`npm run check:ab` 立刻红两条（`限定技乱武会进候选池`、`乱武候选可离线重放`，「没有乱武候选」），恢复后 18 条全绿。
- 接线后同一决策点候选池出现 `skill:luanwu`（均值 359.1，胜率 0.60），判定回到 ok；**注意此处胜率从接线前的 0.88 掉到 0.60 不是回归**——接线改变了整条重放路径，同一 `step` 已经不是同一个局面，跨接线前后比较同一点的胜率没有意义，接线依据只认「修复前它压根不在候选池」这一条。
- `npm run --silent check:selfplay:fast` 20 局：`failures=0`、`rejected=0`、`maxSteps=848`、`hashAgg=78ef6388597f2251`（较上一基线变化属预期，决策变了）。
- `npx tsc -b` 本次改动 0 错误（工作区其余 5 条报错来自并行改动：`_checks-shan18.ts` 的 `BasicCardName.SLASH`、`hand-area.tsx` 拆分中的模块路径、`GamePage.tsx` 的 `Faction | null`）。
### 2026-12-10 F-297 矮窗口里整条手牌区消失（被两行武将顶出可视区后裁掉）（P1，已修复）

#### 现象与复现条件

- 作者截图（斗地主，地主闪张辽 5/5、手牌 6，种子 1710364034）：底部没有手牌条，界面只剩
  `.hand-peek` 那几行极淡的竖排牌名（贯石斧 / 决斗 / 借刀杀人 / 寒冰剑），其余部分位置正常。
- 只读探针（真实 CSS + 导出的真实 DOM 骨架，`.batch/hand-layout-probe.html`）：
  - `1300x600`：`.hand-area` 的 rect 是 `top 606 / bottom 797`，`handVisiblePx = 0`（整块在视口外）；
  - `1457x700`：`top 606 / bottom 797`，只剩 94px；
  - `1897x894`：`top 683 / bottom 894`，可见 211px（这一档看不出来，所以截图分辨率不同观感不同）。

#### 根因

- 底边带排在 flex 流里 `.my-row` 之后，而 `.my-row` 还有 `margin-bottom: 88px`（给操作坞让位）；
  两行武将各 259px，`259 + 259 + 88 + 191 = 797`，超过视口高度后由 `.game-main { overflow: hidden }` 整块裁掉。
- 矮窗口的压缩本该生效却失效：`@container game-page (max-height: 760px) { .general-card-img { height: 96px } }`
  特异性 `(0,1,0)`，被后面那条 `.game-page:not(.layout-pair) .general-panel .general-card-img { height: 112px }`
  （`(0,3,1)`）无条件盖掉，所以 600 高时卡图仍是 112px、行高仍是 259px。

#### 改动（`client/src/pages/GamePage.css`）

- `.game-main`：新增 `--hand-band-h: clamp(196px, 24cqh, 216px)` 与 `padding-bottom: var(--hand-band-h)`。
- `.game-main > .hand-area`：改为 `position: absolute; left: 0; right: 0; bottom: 0`，不再参与上方的 flex 排布，
  任何视口高度都钉在底边；`.my-row` 的 `margin-bottom: 88px` 归零（预留空间已由 padding 给足）。
- 文件末尾补「矮窗口：武将行跟着收」三档（760px / 600px / 640px），特异性与上面那条 112px 对齐，
  卡图按 `clamp(64px, 12cqh, 96px)` / `56px` 收缩，`general-info` 的内边距与间距同步收；
  `.layout-pair`（欢乐成双）另给 `clamp(84px, 14cqh, 132px)` / `72px`。

#### 验证

- `node .batch/probe-static-layout.mjs`（真实 CSS + 真实 DOM 骨架）三档全部 `handFullyVisible: true`：
  `1897x894` → hand `683..894`、my-row `420..679`；`1457x700` → hand `509..700`、my-row `288..504`；
  `1300x600` → hand `409..600`、my-row `216..404`（改动前 600 高时手牌区可见 0px，且 my-row 会压在手牌条下）。
- 真实页面（vite + 内置浏览器，558x496 极小视口）：`.hand-area` 由改动前 `top 587`（视口外）
  变为 `337..502`，可见 158px，手牌逐张可点。
- 该 bug 属纯 CSS 布局，没有可断言的引擎行为；复现条件与数值即上面两组探针输出，回归时按同一脚本复测。

### 2026-12-10 F-298 空装备槽不再显示「-1」「+1」的灰字（P3，已修复）

- **文本依据**：作者反馈「当装备栏没有『+1马』『-1马』时，不要显示『+1』『-1』的灰色字样」。
- **修复前现象**：`display-parts.tsx` 的装备区把 `badge: '-1' / '+1'` 写死在这两个槽位上，
  与是否真的装了马无关，`{badge && <span className="equip-badge">{badge}</span>}` 无条件渲染；
  空槽的 `.equip-item.empty` 只把底色与描边去掉，于是两格空马位各挂一个半透明的「-1」「+1」，
  读起来像"这里有字但被禁用"。
- **改动**：`client/src/pages/GamePage.css` 末尾追加 `.equip-item.empty .equip-badge { display: none; }`。
  槽位本身仍占 18px（`height: 18px`），出马时高度不跳。
- **验证**：真实 CSS 骨架（`.batch/hand-layout-probe.html`，1300x600）—— 两格空马位的 `.equip-badge`
  计算样式 `display: none`、宽 0；把某一格去掉 `empty` 类后立刻恢复 `display: block`、宽 8px（有马时仍显示）。

### 2026-12-10 F-299 闪张辽（群势力）没有「整兵」按钮；技能面板改为始终列出全部技能（P1，已修复）

- **文本依据**：① 作者反馈「闪张辽（开局选了群势力）没有技能按钮（整兵）」；② 作者要求「武将只要拥有武将技能，
  无论是否可以主动触发，都在左下角头像下方显示出来。锁定技、觉醒技等，在技能名前加一个对应 icon，例如 🔒」。
- **修复前现象**：斗地主里闪张辽选了群势力，头像下方空白，没有「整兵」；看别人的武将卡时，
  「咆哮」这类锁定技从头到尾都不出现。
- **根因**（两条，各自独立）：
  1. `ACTIVE_SKILL_IDS` 里**没有 `zhangliao_shan` 条目** —— 而 `generals.ts` 里闪张辽有两个势力技
     （`zhangliao_shan_zhengbing` 整兵 / `kingdomOnly: 'qun'`，`zhangliao_shan_tuwei` 突围 / `'wei'`），
     `ACTIVE_SKILLS_FOR('zhangliao_shan')` 返回空数组，两个技能都成不了按钮。同表里其它势力技都有条目，纯漏登记。
  2. `ViewSkillRow` 只在 `isActionPhase && isMyTurn && isViewingActive && !pendingResponse && !negateWindow && !activeSkillId`
     时渲染，且只画 `ACTIVE_SKILLS_FOR` + `acquiredSkillDefs`（后者还只留 `SkillType.ACTIVE`）。
     锁定 / 觉醒 / 限定 / 被动技在这条路径上根本没有出口，回合外连主动技也一起消失。
- **改动**：
  - `client/src/pages/game/skill-buttons.ts`：`SkillDef` 增 `kingdomOnly` 与 `type`（供面板挂角标、按势力过滤）；
    `ACTIVE_SKILL_IDS` 补 `zhangliao_shan: ['zhangliao_shan_zhengbing', 'zhangliao_shan_tuwei']`；
    `ACTIVE_SKILLS_FOR` 透传这两个字段；新增 `panelSkillDefsOf(general)`——武将定义里的全部技能 + `acquiredSkills`，
    排除已进按钮的（`ACTIVE_SKILLS_FOR` + `acquiredSkillDefs`，后者含地主技「强易」）、`lostSkills` 里的、重复的。
  - `client/src/pages/game/view-skill-row.tsx`：新增 `tags` / `interactive` 两个 prop；按钮按 `kingdomOnly === general.kingdom`
    过滤（群看整兵、变更到魏后才换突围）；不能点时不显示「·已用」后缀、`title` 补一句「现在不是你出牌阶段」，
    但**按钮仍然画出来**（灰的）；新增 `SKILL_TYPE_MARK`（LOCKED 🔒 / AWAKENED ✨ / LIMITED ⭐ / PASSIVE ◆）
    并把标签渲染成 `.view-skill-tags > .view-skill-tag`。
  - `client/src/pages/GamePage.tsx`：按视角武将算 `viewSkillDefs`（过滤 `lostSkills`、`commanderOnly`）与
    `viewSkillTags`；JSX 条件由那一长串收成 `{displayGeneral && ...}`，把 `interactive` 传进去。
  - `client/src/pages/GamePage.css`：`.view-skill-tags`（`grid-column: 1 / -1`、可换行）与
    `.view-skill-tag` / `.view-skill-mark` 样式；角标 `flex: none`，名字过长时才省略。
    顺带修掉 F-297 矮窗口规则里引用的未定义字号 `--text-13` → `--text-12`（`npm run check -- design-token` 原本单点红）。
- **验证**：
  - `npm run check -- skills-1` 新增五条断言（修复前「闪张辽的两个势力技都进了按钮表」必然失败，其余四条守面板口径）：
    势力技登记与 `kingdomOnly`；主动技不在只读标签里重复；锁定技带 `SkillType.LOCKED` 进标签；
    `lostSkills` 不显示、`acquiredSkills` 补进标签；地主技「强易」只在按钮里。
  - 临时预览页（真实 `GamePage.css` + `ViewSkillRow`，`1200x520`）读到：
    闪张辽·群 → 只有「整兵」（`disabled: true`，回合外）；闪张辽·魏 → 只有「突围」；张飞 → `🔒咆哮`；
    孙权 → 「制衡」；夏侯渊 → `◆神速`。截图 `.batch/skill-panel-preview.png`。
  - 真实对局（vite + 无头 Edge，种子 1710364034，`1897x894`）：地主郭嘉的视角卡里
    「强易」是按钮，标签是 `◆天妒` `◆遗计` `飞扬` `🔒跋扈`；农民刘备（回合外、响应期）仍显示灰色「仁德」。
    首轮实测暴露了「强易」在按钮和标签里各出现一次 —— `panelSkillDefsOf` 原来只排除
    `ACTIVE_SKILLS_FOR`（武将自带按钮），漏掉 `acquiredSkillDefs` 授予的按钮，已按上面第 5 条断言修掉。
    截图 `.batch/skill-live.png`。

### F-249 规则层「自洽」不等于对：缺一把量「规则冠军会不会被推演翻掉」的尺子（P1，已新增）

#### 依据

- `--scan` 的定义是「规则分最高 ≠ 被选中」，20 局只出 2 个分歧点——因为 AI 最终选的就是规则分最高那条，规则层几乎不自相矛盾。
- 但「牌序差」的真实形态不是内部打架，而是「规则层排第一的那条，推演下来不如排第二的」。这种点规则层自己永远看不出来，只会被当成「已经算对了」。
- 历史上 `过牌门槛±10`、`keep_aggro` 这类牌序实验都靠整局胜率验收，落在 ±8pp 的噪声里；单点 A/B 又只能手工挑点。缺的是「牌序错误率」这个可重复的指标。

#### 修复前现象

- 没有任何数字回答「AI 的出牌排序有多少是错的」。
- 整局看录像会看到「这一步该先上装备却先出杀」，但既不能计数，也不能判断是普遍现象还是个案。

#### 改动

- [_decision-ab.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/checks/engine/_decision-ab.ts)：新增 `--rank-audit` 模式与 `rankAuditGame`——**只在规则层自洽的点上**按 `--rank-sample`（默认 6）抽样，用同一套配对推演看推演冠军是否还是规则冠军；结果按轮次分层（`byRound`），因为残局双方分数都趋同于终局值（dump 里常见 `median=10000`），那层的「翻盘」只反映「谁先打完」。
- [_decision-ab-check.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/checks/engine/_decision-ab-check.ts)：新增 1 条断言——同一批局面里规则自洽点必须远多于分歧点（> 3 倍），否则前提不成立，说明该先修规则层排序而不是测翻盘。

#### 验证

- 10 局（`--rank-sample=4 --worlds=6 --plies=8`）：自洽点 621 个、抽样 152 个、翻盘 49 个（**32%**）；按轮次 31% / 38% / 26% / 33%——各轮均匀，**不是残局噪声**。
- 深推 13 个（每 4 个取 1，`--worlds=16 --plies=12`）：留存 2、掉回 ok 11。再对留存的 2 个加深到 `--worlds=24 --plies=24`：**留存 1**。
  - 唯一稳定留存：`seed=2007 step=257`，AI 出【杀】（规则 92 分）不如【五谷丰登】（规则 60 分），胜率 0.79、gap 26.1。
  - 掉回 ok 的典型：`2007@455` 浅层 gap 8062（`--worlds=6` 下多个世界直接终局），深推后 `barbarians` 自己就是最优。
- 结论：**规则层排序的真实翻盘率约 8%**（十几步错一步），浅层 32% 里约 3/4 是假阳性——与 `test-decision-ab.md` §4.1「浅层只筛点、定案必须深推」的纪律一致。
- 顺带量出一个结构指标：152 个决策点里，被选中候选是技能的只有 11 个（**7%**）。`BASE_SCORE` 的牌在 60–90（`draw_two` 90、`overlong` 70、`supply_shortage` 65、`harvest` 40），技能报价普遍 40–60——同一量纲下技能天然排在牌的后面。这不是「不会用」，是「排不上队」，但要不要整体抬估值必须另做 `check:swing` 成对验证，本次不动。
- `npm run check:ab` 19 条断言全绿；`npx tsc -b` 本次改动 0 错误（工作区其余 6 条来自并行改动：`_checks-shan18.ts` 的 `BasicCardName.SLASH` ×5、`_dock-registry-check.ts` 的实参个数 ×1）。- **负面结论（同一批顺手否掉的一条路线）**：秩审计里「最优候选是技能」的点全部深推到 `24/24` 后，`2001@124`（评鉴胜率 100%、gap 44）掉到 0.58/7.7、`2001@31` 掉到 0.56/3.2，`2007@257` 的最优从剪灭换成【五谷】（剪灭自身胜率 0.67、gap 5）。即技能报价 40–60 排在牌 60–90 之后**多数时候是正确排序**，7% 的参与度不是量纲事故。要动这个常数只能靠 `check:swing` 的成对胜率，不靠这个指标——已写进 `test-decision-ab.md` §4.6，避免下一轮照着 7% 去抬分白做一遍。
### 2026-12-10 F-300 界祝融【烈刃】改为「使用【杀】指定目标后」拼点，补「没赢交换拼点的牌」（已修复）

- **文本依据**（作者 2026-12-10）：「当你使用【杀】指定目标后，你可以与目标角色拼点，若你赢，你获得其一张牌；
  若你没赢，你与其交换拼点的牌」。
- **修复前现象**：旧实现挂在 `ON_DAMAGE_DEALT`——必须这一【杀】真的造成伤害才询问，被【闪】挡下就整条技能消失；
  且「没赢」分支只写日志，没有任何结算。
- **改动位置**：
  - `client/src/engine/generals.ts`：`zhurong_lierend` 的 `description` 换成新文本，`trigger` 由
    `ON_DAMAGE_DEALT` 改为 `ON_USE_CARD`（与铁骑同口径的「指定目标后」）。
  - `client/src/engine/game-actions/card-play.ts`：在【杀】的目标结算循环里（振鞘之前、DODGE 之前）`unshift`
    一条 `SKILL_ACTIVATE_CONFIRM`（`zhurong_lierend`，带 `zhurong_lierend_targetIndex` 与 `attackCardId`）；
    条件是目标不是自己、双方都有手牌（拼点条件），多目标【杀】逐个目标各问一次。
  - `client/src/engine/game-actions/damage-triggers.ts`：删掉造成伤害后的旧钩子。
  - `client/src/engine/game-actions/pindian.ts`：`zhurong_lierend` 的「没赢」分支补交换——两张拼点牌在比较前
    已进弃牌堆，这里按 `discard.indexOf` 取回，对方的牌给发起者、发起者的牌给对方（对方已死不接收）。
  - `client/src/engine/ai-respond-branches.ts`：AI 有手牌就 confirm（赢赚一张、没赢只是交换，牌数不亏）。
- **验证**：
  - `checks/engine/_checks-skills-4b.ts` 新增 4 条断言（修复前第 1 条必失败）：指定目标后即挂询问且带目标座位；
    赢则获得其一张牌；没赢则交换拼点的牌；交换后拼点牌不再留在弃牌堆。分片全绿。
  - `selfplay:bug --from=5800 --count=20 --generals=zhurong_jie` → 完成 20 / 卡死 0 / 异常 0 / 超时 0 /
    崩溃 0 / 协议 0 / 拒绝 0；对局日志实测三种结算都出现：「【烈刃】获得【鲁芝】一张牌」
    「【烈刃】获得【审配】一张牌」「【烈刃】拼点没赢，与其交换拼点的牌」，且拼点发生在目标「没有出【闪】」之前（新时机生效）。

### 2026-12-10 F-301 神司马懿受伤拿到“忍”之后，武将牌上看不到标记数（P2，已修复）

- **文本依据**：作者反馈「神司马懿受到伤害（获得『忍』后），武将牌区域未显示其拥有标记数」。
- **修复前现象**：`generals.ts` 的【忍戒】写着「受到伤害后获得 X 枚『忍』」，日志也会打
  「【忍戒】获得2枚『忍』」，但武将卡上什么标记都没有，玩家只能靠日志数自己攒了几枚。
- **根因**：`renjieMarks` 是引擎侧 `GeneralInstance` 上的字段（`shared/src/types/general.ts:1104`），
  但 `GeneralClientView`（`protocol.ts`）里**没有这个字段**，`toClientView` 也就没往外拷——
  界面拿到的武将对象里根本没有“忍”的数量；`display-parts.tsx` 的标记区同样只画了珠/橘/爵/烈/粮/武将牌牌堆，
  从来没有“忍”这一支。引擎实现、AI 判断都对，只是数据没送到 UI。
- **改动**：
  - `shared/src/types/protocol.ts`：`GeneralClientView` 增 `renjieMarks?: number`（挨着 `pearlMarks`，
    注明极略每次移去 1 枚、拜印觉醒需 ≥4 枚）。
  - `client/src/engine/game-state.ts`：`toClientView` 透传 `renjieMarks: g.renjieMarks`。
  - `client/src/pages/game/display-parts.tsx`：武将卡左下标记区补一枚「忍N」角标（铁灰蓝，与珠/橘/爵同形），
    `title` 说明来源与两个消耗点；数量为 0 时不画。
- **验证**：
  - `checks/engine/_checks-skills-2b.ts` 新增断言「客户端视图带出『忍』标记数（武将牌展示用）」
    （`toClientView(...).generals[3].renjieMarks === 4`，修复前该字段是 `undefined`，断言必失败），分片全绿。
  - 临时预览页（真实 `GamePage.css` + `GeneralPanel`）：`renjieMarks: 3` 读到 `.chain-badge` 文本「忍3」，
    `title` 为「忍戒：持有 3 枚“忍”（【极略】每发动 1 次移去 1 枚；【拜印】觉醒需不少于 4 枚）」；
    不传该字段时卡片上没有任何标记。截图 `.batch/ren-badge.png`。

### 2026-12-10 F-302 结算页在 200% 缩放下标题被顶出可视区、还多一条横向滚动条（P2，已修复）

- **文本依据**：作者反馈「结算页面，200% 缩放条件下显示不全，有滚动条」。
- **修复前现象**：浏览器缩放到 200%（1366×768 的窗口 → 视口约 683×384）后，结算页只剩「本局统计」表格的
  下半截，标题「胜利」和「傲视群雄」横幅不见了，滚动条往上拉也拉不到。
- **根因**（两条，都在 `GameOverPage.css`）：
  1. `.gameover-page` 是 `height: 100vh` 的 flex 竖排 + `justify-content: center`，内容一旦超过一屏，
     居中的对齐方式会把溢出部分平均推到上下两侧；而 `scrollHeight` 只算得出“下方”那部分，
     上方被裁的内容既不在滚动范围内也拉不出来（flex 居中溢出的老问题）。
  2. `width: 100vw` 把竖向滚动条的宽度也算了进去，出竖向滚动条时横向多出约 7px，于是同时出现横向滚动条。
- **改动**（`client/src/pages/GameOverPage.css`）：
  - `width: 100vw` → `width: 100%`；`height: 100vh` → `height: 100%`。
  - `justify-content: center` → `flex-start`，改用 `.gameover-page > :first-child { margin-top: auto }`
    与 `> :last-child { margin-bottom: auto }`：满屏放得下时仍然上下居中，放不下时 auto 归零、从顶部开始排。
  - `overflow-x: hidden`，避免任何情况下再出横向滚动条。
  - 新增 `@media (max-height: 560px)`（分屏、笔记本、150%~200% 缩放）：`gap` 18→10、`padding` 24→14、
    标题 46→34、横幅 `min(190px, 44vw)`、统计表内边距收到 4/8——首屏重新装得下标题与统计表头。
- **验证**（`.batch/probe-gameover.mjs`，真实 `tokens.css` + `index.css` + `GameOverPage.css` + 结算页完整 DOM，
  同一页面切 `old` 类现场对比新旧写法）：

  | 视口（≈缩放） | 旧：滚动到顶时标题位置 | 旧：可滚动高度 | 新：滚动到顶时标题位置 | 新：可滚动高度 |
  |---|---|---|---|---|
  | 1366×768（100%） | −72px（看不见） | 96 | +24px | 191 |
  | 683×384（200%） | −264px（看不见） | 288 | +14px | 391 |
  | 683×600（≈200%，高窗口） | −156px（看不见） | 180 | +24px | 359 |
  | 800×450（≈150%） | −231px（看不见） | 255 | +14px | 325 |

  四档都是「旧写法标题被裁在容器上方且 `maxScroll` 小于被裁高度 → 拉不回来」，新写法标题恒在 +14~+24px；
  滚到底时「再战一局／换边再战／同种子复现／返回大厅」四颗按钮全部在可视区内（4 档均为 `true`）。
  截图：`.batch/gameover-new-683x384-top.png`（首屏已能看到标题 + 横幅 + 统计表头）、
  `-bottom.png`（滚到底：完整统计、技能明细、种子、按钮）。

### 2026-12-10 F-303 左下角技能区把整条手牌带撑高，压到武将行上（P2，已修复）

- **文本依据**：作者反馈「左下角的技能按钮，要适应手牌区高度。现在技能按钮令区域高度提升，导致与武将卡重叠显示」。
- **修复前现象**：斗地主角色的视角卡上有三个技能按钮（灭计／焚城／强易）+ 四条技能标签时，
  `.hand-area` 高度被撑到 245px，而 `.game-main` 只为底边带预留了 `--hand-band-h`（216px 上限）；
  `.hand-area` 是绝对定位钉底的，多出来的高度只能往上长，`.my-row` 底边与底边带顶边重叠 29–30px
  （1897×894 与 1457×700、1300×600 三档实测都是 29–30px）。
- **根因**：`.hand-area` 没有高度上限，高度由内容撑开；`.view-card` 是 `flex: none` 的竖排 flex，
  `.view-skills` 又用了 `margin-top: auto`，技能按钮与标签一多就把卡撑高，进而把整条带子顶上去。
- **改动**（`client/src/pages/GamePage.css`）：
  - `.game-main > .hand-area` 加 `height/max-height: var(--hand-band-h)` + `overflow: hidden`：
    底边带高度恒等于预留高度，不再随内容变化。
  - `.view-card` 加 `min-height: 0; max-height: 100%`，允许在带内被压缩（卡内已有 `overflow-y: auto`）。
  - `.view-skills` 改为 `flex: 0 1 auto; min-height: 0; overflow-y: auto`：技能多了先收技能区、区内滚动，
    头像与名字始终可见。
  - 卡内空间同时收紧（`padding` 8/10/10→6/8/6、`gap` 5→4、技能区 `padding-top` 6→4 / `gap` 4→3、
    标签 `padding` 1/6→0/5 + `line-height: 1.25`，标签高 22→17px），让「3 按钮 + 4 标签」这种斗地主
    地主的常态阵容无需滚动就装得下；`.view-skills .btn` 加 `min-height: 24px`，压缩时不把按钮文字挤没。
- **验证**（`.batch/probe-view-skill-fit.mjs` + `.batch/view-skill-fit-probe.html`，真实
  `tokens.css` + `index.css` + `GamePage.css` + 「3 按钮 + 4 标签」的视角卡）：

  | 视口 | 修复前带高 / 与武将行重叠 | 修复后带高 / 重叠 | 修复后卡内滚动 |
  |---|---|---|---|
  | 1897×894 | 245px / 30px | 215px / **0** | 无 |
  | 1457×700 | 225px / 29px | 196px / **0** | 无 |
  | 1300×600 | 225px / 29px | 196px / **0** | 无 |

  三档最后一条技能标签的底边（878／694／594）都落在带内（带底 894／700／600），没有溢出视口；
  同一 DOM 里把三处改动用内联样式还原成旧写法，1457×700 下带高 203px、仍与武将行重叠 7px（收紧内边距后
  也压不住，必须靠高度上限）。
  极限退化（`.batch/probe-crowded.mjs`，再塞到 7 个技能 + 6 个标签）：带高仍是 196px、重叠 0，
  只是技能区自己出现 72px 的滚动，底边带不被撑高。截图 `.batch/view-card-new.png`（修复后）、
  `.batch/view-card-crowded.png`（极限退化）。

### 2026-12-10 F-304 「本局统计」的「技能发动」把地主技【跋扈】算了进去（P2，已修复）

- **文本依据**：作者反馈「本局统计的“技能发动”，不要包含“跋扈”」。
- **修复前现象**：斗地主一局里只要打了几个回合，「技能发动」就多出四五次，
  技能明细里【跋扈】的次数等于回合数，和玩家真正点过的技能数对不上。
- **根因**：`turn-start-phase.ts` 在每个回合的准备阶段给地主写一条
  `【X】发动【跋扈】，摸N张牌` 的日志，而 `addLog` 内的 `inferLogMeta` 会从文案里解析出 `skillName`，
  再经 `recordSkillMeta` 累加 `skillUses` / `skillUsesByName`。这条日志描述的是锁定技自动结算，
  不是玩家发动的技能。
- **改动**（`client/src/engine/combat-stats.ts`）：新增 `STATS_EXEMPT_SKILLS = new Set(['跋扈'])`，
  在 `noteSkillUsed` 与 `recordSkillMeta` 两个累计入口都提前返回（日志照写，只不进统计）。
- **验证**：`checks/engine/_checks-engine-rules.ts` 新增两条断言——「地主技“跋扈”的日志不计入技能统计」
  与「地主技“跋扈”不经 noteSkillUsed 计入」；把 `STATS_EXEMPT_SKILLS` 临时改成空集合时两条都 FAIL，
  恢复后 `npm run check -- engine-rules` 全绿。

### 2026-12-10 F-305 斗地主（种子 3056995277）族吴苋回合内像卡死：AI 单步 13–27 秒（P1，已修复）

- **文本依据**：作者反馈「（随机种子 3056995277）mmxhk19ce-1ek20nh.d15，族吴苋回合内，游戏卡死」。
- **复现与定性**：不是死循环。用 `runDdzSelfPlay('landlord', 3056995277)` 打点每次决策耗时后，
  同一批决策能正常跑完（313 步分出胜负），但慢决策成串出现：本质是**单步决策太贵把主线程占住**，
  浏览器里表现为「对手思考中」长时间冻住。
- **修复前数据**（`takePlayTrace().search` / `RespondTrace.search` 打点）：

  | 决策 | 档位与预算 | 推演步数 | 单步耗时 |
  |---|---|---|---|
  | 地主（界李儒）出牌 ×4 | critical / plies 40 × samples 48 | 2968–3840 | 16.0–20.8 秒 |
  | 族吴苋出牌 ×2 | critical / plies 40 × samples 48 | 3820–3840 | 17.2–17.9 秒 |
  | 农名出牌 | critical / plies 40 × samples 48 | 3808 | 16.4 秒 |
  | 任何「出闪／不出闪」 | respond / plies 32 × samples **96** × 2 支 | 6144 | 20.5–21.9 秒 |

- **根因**（两条独立）：
  1. `local-ai-play.ts` 的搜索档位写成 `killWindow || underThreat`，而 `underThreat` 里含
     `enemies.length > allies.length`。斗地主地主天然 1v2，这条恒成立 ⇒ 地主的每一次出牌都进
     `critical` 档（40 plies × 96 samples），与「关键决策才用关键预算」的设计相反。
  2. 应答期 `RESPOND_SEARCH_SAMPLES` 写死 96：`plies 32 × 96 × 2 支 = 6144` 步，比出牌侧最贵的
     复杂档上限（`DECISION_NODE_CAP.complex = 3840`）还高，且完全没跟节点上限挂钩。
- **改动**：
  - `client/src/engine/local-ai-play.ts` / `local-ai-play-tail.ts`：新增 `searchCritical`
    （只看血线：自己或主帅 ≤2 血、队友 ≤1 血），档位改成 `killWindow || searchCritical`；
    `underThreat` 保留给打分与 `danger`，不再兼职决定搜索预算。
  - `client/src/engine/local-ai.ts`：`RESPOND_SEARCH_SAMPLES` 改为按 `DECISION_NODE_CAP.simple`
    反推（`1800 / (32 × 2) = 28`），总步数 6144 → 1792，仍然是固定节点数、不用墙钟裁剪。
- **修复后数据**（同一台机器、同一时段，注意本机当时还压着 30 个 node 进程，绝对值整体偏高）：

  | 决策 | 档位与预算 | 推演步数 | 单步耗时 |
  |---|---|---|---|
  | 地主出牌 | **normal** / plies 14 × samples 10 | 420 | **2.0–3.1 秒**（原 16–21 秒） |
  | 出闪／不出闪 | respond / plies 32 × samples 28 × 2 | 1792 | **5.3–6.1 秒**（原 20–22 秒） |
  | 真正的斩杀／残血窗口 | critical / plies 40 × samples 48 | 3840 | 与改动前一致（设计内的关键档） |

- **验证**：
  - `checks/engine/_pimc-checks.ts` 新增「人数劣势不把出牌决策抬进关键档」与「非关键档的总步数不超
    常规节点上限」两条断言：用 `buildBench` 打死一名边锋造出 3 敌 1 友、双方满血无残血，
    断言 `search.tier === 'normal'` 且 `samples × reps × plies ≤ DECISION_NODE_CAP.simple`；
    把档位临时还原成 `underThreat` 时两条都 FAIL，恢复后 `npm run check -- pimc` 全绿。
  - `npm run check -- ai`（6 片，172 秒）全绿；`npm run check -- engine-rules`、`design-token` 全绿。
  - 临时复现脚本 `checks/engine/_tmp-ddz-repro.ts` 用完已删。

### F-250 应答期决策完全没有尺子，而「补 act」的成本要先量后再决定（P1，已新增）

#### 依据

- [test-decision-ab.md](file:///C:/Users/ASUS/MyProjects/SGSOffline/docs/design/test-decision-ab.md) 新增局限 6：`SelfPlayDecision` 里有 `respond`/`discard`/`skill` 三类决策，A/B 一条都不测。
- 「出不出闪」「救不救人」「要不要无懈」是全场最高频的决策，但 `RespondTrace.candidates` 只有 `key`/`score`，没有可重放的 `act`；给 80 处 `traceCandidates.push` 逐条补 payload 是长尾工程，先量清楚哪一类值得补。

#### 修复前现象

- 应答期的错手只能靠看录像；没有任何比例能回答「应答层有多不稳」。
- 「补 act」的范围没有依据，容易照着 80 处全补，大半是白做。

#### 改动

- 新增 [checks/engine/_respond-audit.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/checks/engine/_respond-audit.ts) 与 `npm run respond:audit`：**只观测、不改决策**。按 `pendingType` 统计应答决策数、「有备选」比例、前两名分差分布（`<10` 记险胜、`10–30`、`≥30`），并打印险胜样本。
- 搜索全关（同 `--fast` 口径）：开应答期前瞻（`respond_rollout`）会把单局从 3 秒拖到 5 分钟以上，而本工具量的是「规则分自己有没有区分度」，不需要搜索——这一点是实测踩到的，第一版开着 rollouts 跑 10 局超过 8 分钟未完。

#### 验证

- 20 局（2000–2019，brawl 池）：应答决策 **2645** 个，有备选的只有 **881**（33%）——**三分之二的应答决策只有一条路**（`skill_activate_confirm` 695、`skill_pick_card` 161、`skill_choose_target` 134 等纯询问类）。险胜 131（15%），分差 ≥30 的 726（82%）。
- 按类型，险胜高度集中在**求桃**：

| 类型 | 有备选 | 险胜 | 险胜率 |
| --- | ---: | ---: | ---: |
| `peach_save_ask` | 88 | 77 | **88%** |
| `negate` | 576 | 54 | 9% |
| `dodge` / `aoe_dodge` / `aoe_attack` / `attack_duel` | 217 | 0 | 0% |

- 结论：应答层整体有把握（82% 的点分差 ≥30），**唯一「几乎靠猜」的领域是求桃**（88% 的点两条候选差不到 10 分）。所以补 `act` 的靶子不是 80 处，而是 `respondPeachSave` 里那条 `for (const option of plan.options)` 循环——每个 option 自带 `action`/`cardId`/`cardIds`/`targetIndex`，payload 是现成的。
- 顺带发现：`respondPeachSave` 开头有一行调试残留，每次求桃都往磁盘同步写一行
  `require('node:fs').appendFileSync('C:/Users/ASUS/MyProjects/SGSOffline/client/.batch/respond-dbg.log', ...)`，
  硬编码绝对路径、在生产代码热路径上。**本次未擅自删**，等作者确认。
- `npx tsc -b` 本次改动 0 错误（工作区其余 6 条仍来自并行改动）。

### F-300 孙綝【作威】把正在使用的这张牌算进手牌数，手牌数 == X 被误判成「大于 X」（P1，已修复）

#### 文本

- 孙綝 `sunchen_zuowei`（[generals.ts:4978](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L4978)）：当你于回合内使用牌时，若你的手牌数：大于 X，你可以令此牌不能被响应；等于 X，你可以对一名其他角色造成 1 点伤害；小于 X，你可以摸两张牌且本回合不能再发动此项效果（X 为你装备区里的牌数，至少为 1）。

#### 修复前现象

- 作者报：随机种子 372629343（对局 `mmxhk9c3s-65uqn3.d5` / `.d6`），手牌数与装备区牌数**相等**时不触发 1 点直伤，反而按「大于 X」走了「此牌不能被响应」。
- 根因是时序：[card-use.ts:243](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/card-use.ts#L243) 读 `general.hand.length` 时，这张牌**还在手里**（`dispatchCardUse` 在函数末尾才把牌挪出），于是「使用牌时的手牌数」比自己实际少算一张之外多算了一张。
- 连带症状：小于 X 的摸两张门槛也整体后移一位，且「大于 X」比应然更容易成立。

#### 改动

- [card-use.ts:239](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/card-use.ts#L239)：`zuoweiHand` 改取 `general.hand.length - 1`（使用牌时此牌已离开手牌），并把时序写进注释。

#### 验证

- [checks/engine/_checks-skills-1b.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/checks/engine/_checks-skills-1b.ts) 新增「[作威与自固（孙綝）]」段：装 3 张装备、4 张手牌时出牌 → 必须挂出 `sunchen_zuowei` 直伤询问；5 张手牌时出牌 → 不开无懈窗口；2 张手牌时出牌 → 摸两张且记 `zuoweiDrawTurn`。
- 反向验证：把 `- 1` 去掉，前两条立刻变红；恢复后该片全绿。

### F-301 「此牌不能被响应」只拦了【闪】，【无懈可击】照旧被询问（P1，已修复）

#### 文本

- 同 F-300 的【作威】：令此牌不能被响应。
- 引擎侧 `unavoidable` 原先只有三个读点：[card-play.ts:1748](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/card-play.ts#L1748)（【杀】的【闪】询问）、[dodge-response.ts:59](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/dodge-response.ts#L59)、[respond-tail.ts:1064](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/respond-tail.ts#L1064) 的拒绝分支——都在「闪」这条线上。

#### 修复前现象

- 作者报：手牌数大于装备区牌数时使用牌，仍会弹【无懈可击】询问。
- [negate.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/negate.ts) 的 `pushNegateCheck` 完全没看 `card.unavoidable`，锦囊一律开窗口；延时锦囊到判定阶段还会再问一次（[turn-judge-phase.ts:174](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-judge-phase.ts#L174)）。

#### 改动

1. [negate.ts:45](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/negate.ts#L45) `pushNegateCheck` 末尾加第 9 个可选参数 `unavoidable`，为真时不开窗口直接返回 false（效果当场结算）。
2. [card-play.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/card-play.ts)、[card-play-tricks.ts:456](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/card-play-tricks.ts#L456) 共 9 处真实手牌锦囊的调用点传 `card.unavoidable === true`；技能转化出来的虚拟锦囊（`skill-use` / `skill-resolve` / `skill-core`）不传，行为不变。
3. [turn-judge-phase.ts:176](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-judge-phase.ts#L176)：延时锦囊判定前若 `card.unavoidable`，跳过无懈询问、直接走 `continueDelayedTrickJudge(..., false)`。

#### 验证

- `_checks-skills-1b.ts`：手牌数 > X 时用【无中生有】→ `negateWindow` 为空、队列为空、当场摸两张；延时锦囊（带 `unavoidable` 的【乐不思蜀】）进 `processNextJudge` 后 `negateWindow` 为空。
- 反向验证：去掉 `if (unavoidable) return false`，前两条立刻变红。
- `node scripts/run-engine-checks.mjs checks/engine/_checks-engine-rules.ts` 全通过（含既有的无懈 / 判定链用例）。

### F-302 出牌阶段限一次的【自固】用完后按钮不灰，点下去才进「激活中」（P2，已修复）

#### 文本

- 孙綝 `sunchen_zigu`（[generals.ts:4973](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L4973)）：出牌阶段限一次……
- 郑浑 `zhenghun_qiangzhi`：「出牌阶段限一次……」
- 同源：`wuxian_zu_yirong`（限两次/阶段）、`zhangliao_shan_zhengbing`（限三次/阶段）、`yanghu_chongxin`、`tianfeng_shi_ganggeng`（限一次/阶段）、`lvmeng_mou_keji`（两项各限一次/阶段）。

#### 修复前现象

- 作者报：用掉【自固】后按钮仍可点，点了弹「【自固】激活中：选牌/选目标后点「确认发动」，Esc 取消」，确认后才被结算拒掉。
- 这些技能都只在**自己的标记**里记次数（`ziguTurn` / `qiangzhiTurn` / `yirongUsesPhase` / `zhengbinCount` / `chongxinPhaseKey` / `ganggengPhaseKey` / `kejiDiscardPhase|kejiHpPhase`），**没有写 `skillsUsedThisTurn`**；而按钮（[view-skill-row.tsx:50](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/game/view-skill-row.tsx#L50) `skillButtonStateOf`）只读 `skillsUsedThisTurn` + `skillBlockedReason`，两边都不认识这些标记。
- 范围是按「限次主动技」全量扫出来的：`ACTIVE_SKILL_IDS` 里 191 个技能，有「本回合/本阶段已发动」守卫却不写 `skillsUsedThisTurn` 的共 8 个（上列 7 个 + 刃掣）。

#### 改动

- [skill-state.ts:235](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/skill-state.ts#L235)：`USAGE_EXHAUSTED_BLOCKERS` 补上列 7 条，各自照结算分支的口径读标记；克己还要求「弃牌项」可用（手里有牌），两项都不可用时才算用完。
- 这条投影同时被 [legal-actions.ts:488](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/legal-actions.ts#L488) 使用，所以 AI 的合法动作枚举也一起改对了（不会再报价一个必被拒的技能），无需另改 AI。
- **本轮未动**：`zhurong_mou_renche`（刃掣）的首级上限是「本回合进弃牌堆的【杀】数」，要读 `isSlashLikeCard`；该函数在 `game-state.ts`，而 `game-state.ts` 反向 import `skill-state.ts`，直接引会成环。要么把杀类判定下沉到叶子模块，要么给 skill-state 注入判定，属结构改动，等作者定。

#### 验证

- `_checks-skills-1b.ts`：发动前 `skillBlockedReason` 为 undefined；真发一次【自固】后再查必须等于「本回合【自固】已发动」；【强峙】同一口径；移荣 / 整兵 / 崇信 / 刚鲠 / 克己 按各自标记断言「用满后不可发动」。
- 反向验证：删掉这些 blocker，对应断言立刻变红。

### F-303 族荀采【烈誓】把「手里没有【闪】/【杀】」的选项也发给目标选（P2，已修复）

#### 文本

- 族荀采 `xuncai_zu_lieshi`（[generals.ts:4000](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L4000)）：出牌阶段，你可以选择一项：1.废除判定区并受到 1 点火焰伤害；2.弃置所有【闪】；3.弃置所有【杀】。然后令一名其他角色选择其他两项中的一项。

#### 修复前现象

- 作者报：目标手里既没有【闪】也没有【杀】时，仍可以选 2、3——选下去是一次空操作，等于白送一个「什么都不用付」的选项。
- 目标侧选项在 [direct-damage.ts:152](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/responses/direct-damage.ts#L152) 只做了「去掉使用者已选的那项」，没看目标手牌。

#### 改动

1. [skill-primitives.ts:73](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/skill-primitives.ts#L73) 新增 `lieshiOptionUsable(g, action)`：`lieshi_dodge` / `lieshi_slash` 分别要求手牌里有【闪】/杀类牌，其余项恒可用；`responses/shared.ts` 原样再导出。
2. [direct-damage.ts:154](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/responses/direct-damage.ts#L154) 目标侧选项改为 `remaining ∩ 可执行`；一项都不剩时不发询问（只记一条日志）。
3. 使用者自己那三项**没动**：作者只要求约束被指定的角色，且 AI 侧「挑没有损失的一项」的启发式仍靠它工作。

#### 验证

- [checks/engine/_checks-skills-3.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/checks/engine/_checks-skills-3.ts) 新增两条：目标手牌为空 → 根本没有 `xuncai_zu_lieshi_choice` 询问；目标只有【闪】→ 只提供「弃置所有【闪】」。
- 反向验证：把过滤条件去掉，前者重新变回「两项」，断言变红；既有 9 条烈誓用例（提供三项 / 目标两项 / 火焰伤害 / 不限次）保持全绿。

### F-251 无懈面板断言还盯着 GamePage，面板搬走后全量 check 一直红一项（P2，已修复）

#### 依据

- 面板在 P2⑪ 已搬到 [negate-panel.tsx](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/game/panels/negate-panel.tsx)，`negateAlertText(` 只在这里被调用。
- 断言原本读 [GamePage.tsx](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx)，属于「规则已经搬走、断言没跟」。

#### 修复前现象

`npm run check` 必红一项：

```text
FAIL GamePage 的无懈面板用 negateAlertText，不再写死“对方打出”
检查失败 1 项
```

只读探针（`Select-String -Pattern 'negateAlertText' -Path src -Recurse`）：

```text
src\engine\negate-alert.ts:15
src\pages\game\panels\negate-panel.tsx:14
src\pages\game\panels\negate-panel.tsx:109
```

`GamePage.tsx` 里 0 处。

#### 处理

1. [\_checks-engine-rules.ts:2526](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/checks/engine/_checks-engine-rules.ts#L2526) 改为读 `src/pages/game/panels/negate-panel.tsx`，断言名去掉 `GamePage`（`GamePage` 那条 `myPendingResponse` 断言不动，它盯的规则仍在页面里）。
2. 同一轮顺手删掉 `ai-respond-branches.ts` 里两行排查期调试钩子（写死本机绝对路径的 `appendFileSync`）。

#### 验证

- `node scripts/run-engine-checks.mjs checks/engine/_checks-engine-rules.ts` → 全通过。
- `checks/engine/_checks-ai*.ts`、`_checks-xunshu-zu.ts`、`_checks-td-battle.ts`、`_checks-td-ring.ts` → 全通过；`npm run check:selfplay:fast` 20 局 0 失败 0 拒绝。

### 2026-12-10 F-297 陆绩改版：怀橘改为「可以防止」/ 整论改为「橘数 < 体力上限 + 摸至 X」

- 文本依据（用户提供）：
  - 怀橘：游戏开始时获得 3 个“橘”；（有“橘”的角色受到伤害时，**其可以**防止此伤害，然后移去一个“橘”；
    有“橘”的角色摸牌阶段额外摸一张牌）。
  - 遗礼：出牌阶段开始时，可以失去 1 点体力或移去 1 个“橘”，令一名其他角色获得“橘”（本次未改实现）。
  - 整论：摸牌阶段开始时，若“橘”数量**小于体力上限**，可以跳过此阶段并获得一个“橘”，
    然后**将手牌摸至 X**（X 为“橘”的数量）。
- 修复前现象：
  1. 怀橘在 `damage.ts` 里是内联的锁定防止——有“橘”就一定挡、不问持有者，文案却是「其可以」；
  2. 整论只在 `(orangeMarks ?? 0) === 0` 时才问（橘 1~2 个时发不了），且结算只加橘、没有「摸至 X」。
- 实现口径：
  1. 怀橘改走新的 `huaiyu` 结算位置（`damage-prevent-hooks` 的第 5 个 stage，位置照旧在倾袭之后、
     伤害值修正之前），钩子把确认询问发给“橘”的持有者（即受伤者）；放弃时用 `skipHuaiyu`
     把同一笔伤害原样结算回去（与制蛮 / 倾袭同一套路）。技能类型由 LOCKED 改为 PASSIVE。
  2. 整论条件改成 `canZhenglun()`（橘数 < 体力上限）；确认后先 +1 橘，再按 X=橘数把手牌摸至 X
     （手牌已够则不摸，日志写明）。
  3. 顺带修一处误发：整论 / 宽释「跳过摸牌阶段」的路径原先没有把 `state.turnPhase` 推出去，
     `beginActionPhase` 里那条「怀橘：有橘角色摸牌阶段多摸一张」会按旧的 DRAW 再摸一张——
     现在两条路径都在 `beginActionPhase` 之前置 `TurnPhase.ACTION`。
  4. AI 报价：`luji_huaiyu`（橘不止 1 个、或这一下会把自己打到 ≤1 时才挡）、
     `luji_zhenglun`（手牌 ≤ X 时白赚；否则只在差 1 个到上限且手牌 ≥4 时才换）。
- 改动位置：`game-actions/luji-skills.ts`（新建）、`damage-prevent-hooks.ts`（新增 `huaiyu` stage）、
  `damage.ts`（内联块换成钩子调用）、`damage-opts.ts`（`skipHuaiyu`）、`pending-context.ts`（`luji_huaiyu_*`）、
  `turn-phase-flow.ts`（整论条件 / 宽释与整论的 turnPhase）、`respond-confirm-cases.ts`（摸至 X）、
  `generals.ts`（怀橘 / 整论文案与类型）、`ai-skill-option.ts`、`skill-packs-load.ts`、`checks-manifest.json`。
- 验证：`node scripts/run-engine-checks.mjs checks/engine/_checks-luji.ts` → 24/24（怀橘确认 / 放弃 / 无橘三态、
  摸牌阶段 +1、整论 0-2 橘可发 / 满橘不可发 / 摸至 X / 跳过阶段不再补发 +1）；
  `_context-keys-check` / `_skill-id-check` / `_variant-check` 全绿；
  `probe:general --generals=luji --games=4` → 怀橘 112 / 遗礼 254 / 整论 130，4 局 0 失败、零触发 0。

### 2026-12-10 F-306 `PEACH_SAVE` 落成真实决策点：出牌阶段「留桃 / 自己吃」改按全队视角判（ai-peach-keep）

- 文本依据（用户口径）：`PEACH_SAVE` 指的是「是否为团队保留【桃】，而非自己吃掉」——不是「自己濒死吃桃」
  （那是 `PEACH_SAVE_ASK` 的濒死询问），也不是历史改名残留。
- 修复前现象：这个决策只存在于 `local-ai-play.ts` 的一行硬门槛
  `surplusPeach || active.hp <= 1`，而 `surplusPeach` 数的是 `hand.filter(isPeach)`
  ——**只看自己手牌**。队友手里那张桃、队友是否 1 血、本轮预计伤害都进不了判定；
  全仓 `ResponseType.PEACH_SAVE` 只有 `local-ai.ts` 的 `XIAHUI_RESPOND_TYPES` 一处引用（且从不发出），
  顾名思义的那层逻辑其实不存在。
- 实现口径：
  1. 新增纯规则层 `ai-peach-keep.ts`：`peachKeepByRule()` 按「满血 → 1 血且本轮有伤害 → 队里桃够分 →
     队里只剩这一张且队友快倒 → 两可（null）」判，输入是 `hp/maxHp/teamPeaches/allyLowHp/incoming`，
     全部全队视角。
  2. 两层结构：规则判不出两可时才调 `deepEatPeach()`（`local-ai.ts`，紧邻 `maybeRolloutNegate`）——
     `rolloutAction(吃桃)` 对 `withSampledWorld(..., () => true)` 的空动作基线，同 plies(24)/同采样世界取中位数，
     差过 `PEACH_PLAY_MARGIN = 8` 才改判；未开 `peach_rollout`、已在推演内、采样失败一律返回 `null`。
  3. 接线在 `local-ai-play.ts` 桃候选处：新开关 `peach_keep_team`（`ai-variant.ts` 的 `ExperimentName`）
     打开才走新判定，关闭或推演无结论时退回旧的 `surplusPeach || hp <= 1`——默认行为逐位不变。
  4. 桃在出牌阶段只能对自己用，所以**不加 pending 类型、不进响应链**：`PEACH_SAVE` 留在枚举里当语义标签，
     实现落在 AI 决策层。
- 改动位置：`client/src/engine/ai-peach-keep.ts`（新建）、`local-ai.ts`（`deepEatPeach` + import margin）、
  `local-ai-play.ts`（桃候选）、`ai-variant.ts`（`peach_keep_team`）、`checks/engine/_checks-ai.ts`（6 条断言）。
- 验证：`_checks-ai.ts` 全绿（新增 5 条规则层 + 1 条「开关关闭时不推演」）；
  `npx tsc -b --force` 仅剩并行会话的 `_checks-shan18.ts`；
  `npm run check:selfplay:fast` 20 局 0 失败 0 拒绝、`hashAgg=c53a8b73b7c76cd3`（与改前一致 ⇒ 默认路径未变）；
  A/B 交 `check:swing`（`--patch=.batch/patch-peach-keep-team.json --games 3`）。

### 2026-12-10 F-307 许劭【评荐】在出牌阶段没有按钮，界面只显示一枚点不动的标签（P1，已修复）

- 文本依据：`generals.ts` 的【评荐】写的是「出牌阶段限一次，**或**结束阶段，**或**当你受到伤害后」——
  三个时机各自成立。引擎里结束阶段（`turn-end-phase.ts`）与受伤（`damage.ts`）都会自己推询问，
  唯独「出牌阶段」这一条走的是主动技入口：`skill-use.ts` 的 `case 'xushao_pingjian'` → `useCaseXushaoPingjian`
  → `checkOncePerTurn` → `maybePingjian(..., 'action')`。也就是说，没有按钮 = 这个时机玩家永远拿不到。
- 修复前现象（种子 1798779873，统率三军，暖方前锋许劭）：日志里能看到「【许劭】可发动【评荐】」
  并且确实获得了技能（那是受伤时机自动推的），但出牌阶段界面上【评荐】只是一枚只读标签，点了没反应。
- 只读探针输出：把 `skill-use.ts` 的 100 个 `case` 与 `skill-buttons.ts` 的按钮表求差，
  `xushao_pingjian` 在缺口里（同批还有 `ganning_shen_poxi`、`lvmeng_jie_gongxin` 等 19 个 id，
  其中一部分是变体归一后的基 id、一部分是转换类技能走选牌入口，本次未动）。
- 改动位置：`client/src/pages/game/skill-buttons.ts` 的 `ACTIVE_SKILL_IDS` 补 `xushao: ['xushao_pingjian']`
  （紧邻 `xushao_jie`，界许劭的【评鉴】本来就有）。
- 断言：新增 `checks/repo/_skill-buttons-check.ts`（登记进 `checks-manifest.json`）——
  ①按钮表里的 id 必须在 `generals.ts` 有定义（`EXTRA_SKILL_ACTIONS` 里的虚拟动作除外）；
  ②时机型主动技点名表 `MUST_HAVE_BUTTON` 必须都有按钮（当前是许劭/评荐、界许劭/评鉴）。
  去掉上面那行登记，②立刻红。
- 验证：`node scripts/run-engine-checks.mjs checks/repo/_skill-buttons-check.ts` 3 条全过；
  `_design-token-check` 8 条全过；`tsc --noEmit` 在 `pages/`、`checks/repo/` 下 0 错。

### 2026-12-10 F-308 技能按钮被次数后缀撑成两行（「强易」比别的技能大一圈）、手牌工具条过宽（P2，已修复）

- 修复前现象：技能行是 2 列网格，格子约 72px 宽。【强易】用过后按钮文字变成「强易·1/1」，
  6 个字符在 12px 字号下超过格子宽度，按钮折成两行、被撑高一倍——看起来就像只有它「比别的技能大」。
  同排的【评荐】当时还是标签（见 F-307），只有 17px 高，对比更明显。
- 改动位置：
  1. `GamePage.css` 的 `.view-skills .btn`：改成**定高 24 + 单行**（`height`/`white-space: nowrap`/
     `text-overflow: ellipsis`/`letter-spacing: 0`），任何后缀都不再改变按钮尺寸；
     新增 `.view-skills .skill-use`（后缀用 `--text-num` 10px、等宽数字），两个字的名字 + 四个字符的后缀才塞得进 72 的格子。
  2. `view-skill-row.tsx`：后缀从裸字符串改成 `<span className="skill-use">`。
  3. 手牌工具条：删掉右端「许劭 的手牌 · 7 张」这一整段（只为一个数字占一条横带），
     张数改写进按钮——「整理手牌（7）」（`.hand-count`，10px 等宽数字）；`.hand-tools .btn` 收到 20 高、`padding: 0 8px`。
  4. `hand-area.tsx` 顺手摘掉不再使用的 `GENERAL_NAMES` 导入；`.hand-owner-label` 规则整条删除。
- 断言：`_skill-buttons-check.ts` 第 ③ 条读 `.view-skills .btn` 规则块，要求同时出现 `height: 24px` 与
  `white-space: nowrap`——删掉任一条就红（这条正是折行撑高的成因）。
- 验证：样张（`.batch/preview-skills.html`，Chrome `file:///` 截图）里 4 枚按钮
  （强易·1/1 / 评荐 / 丈八蛇矛 / 奇策·2/2）实测同宽同高、全部单行；工具条只余两枚 20 高按钮。
补充（同日，用户提出四个维度后）：规则层从「阈值堆叠」改成「净收益对比」，补齐
①不吃桃导致弃牌（`hand > handLimit` 时按张数计 `OVERAGE_WORTH`）、
②被拆/被顺/被夺（`peachExposure(enemyHands)`，躲掉的价值等于「留」那一份 `keepGain`）、
③自己与队友谁更值得保（`survivalWorth()`：主帅 > 边锋、血量 > 上限、手牌多更能撑，
两边相除得到 `keepGain` 的倍率）。断言由 6 条增到 10 条，`_checks-ai.ts` 全绿；
`check:selfplay:fast` 20 局 `hashAgg=c53a8b73b7c76cd3` 仍与改前一致（默认关着，路径未变）；
A/B 用新规则重跑：`--patch=.batch/patch-peach-keep-team.json --games 3 --out=.batch/swing-peach-keep2`。

### 2026-12-10 F-315 关平 → 界关平：龙吟补「同色弃牌使用者摸一张」、新增竭勇（P2，已实现）

- 文本依据（用户原文）：
  龙吟「当一名角色于其出牌阶段内使用【杀】时，你可以弃置一张牌，令此【杀】不计入此阶段使用次数，
  若此【杀】为红色，你摸一张牌；**若你弃置的牌与此【杀】颜色相同，其摸一张牌**」；
  竭勇「你可将手牌中最后一张红色牌当【杀】使用或打出」。
- 修复前现象：①旧龙吟在 `card-play.ts` 的询问循环里写死 `gp === general` 直接跳过，
  **使用【杀】的角色本人永远收不到询问**；②结算只实现「红【杀】关平自己摸一张」，
  同色弃牌补牌缺失；③竭勇完全没有实现，`isCardUsableAsAttack` 不认这张红牌，
  决斗 / 南蛮的响应侧一律驳回。
- 实现口径：
  1. 龙吟询问不再排除使用者；上下文补 `guanping_jie_longyin_userIndex` 与
     `guanping_jie_longyin_color`（'red' | 'black'），结算时按「弃置牌颜色 == 此【杀】颜色」给使用者补一张。
     代价牌优先挑**同色**的最低价值牌（同色才能多换一张），否则退化为普通最低价值牌。
  2. 竭勇在 `card-play-tail.ts` 新增 `jieyongLastRed()`：技能持有者手上红色牌只剩这一张时才成立；
     `isCardUsableAsAttack` 认它，从而**打出侧**（决斗 / 南蛮 / 借刀等全部响应通道）自动可用。
  3. **使用侧**走 `card-use.ts` 的 `extra.jieyong` 分支（非锁定技，不自动抢【桃】），
     转换后交给 `handleBasicCard` 走完整【杀】流程（计入次数、吃武器效果）。
  4. AI：`ai-respond/skill-activate-confirm.ts` 的龙吟分支改成「弃同色牌或代价不值钱才发」；
     `local-ai-play-candidates.ts` 新增竭勇 offer（最后一张红牌且不是【桃】/【闪】时才 offer）。
- 改动位置：`generals.ts`（`guanping` → `guanping_jie` / 龙吟新文案 + 竭勇）、`BRAWL_POOL_IDS`、
  `general-meta.ts`、`general-archetypes.ts`、`hand-tendency.ts`、`generalImages.ts`、
  `local-ai.ts`（`SKILL_SCORE` 补两条）、`pending-context.ts`、`card-play.ts`（龙吟询问）、
  `skill-asks.ts`（`confirmGuanpingLongyin`）、`skill-wiring.ts`（注册 id）、`card-play-tail.ts`（`jieyongLastRed`）、
  `card-use.ts`（竭勇使用通道）、`ai-respond/skill-activate-confirm.ts`、`local-ai-play-candidates.ts`；
  断言片 `checks/engine/_checks-guanping-jie.ts`（新，7 条）与 `checks-manifest.json` 登记；
  `_variant-check.ts` 登记 `guanping_jie_longyin` / `guanping_jie_jieyong`；
  `_checks-core.ts` / `_archetypes-check.ts` / `_checks-ai-b.ts` / `_checks-oddity.ts` / `roguelike-run.ts` 同步改名。
- 标签表：`docs/武将标签/generals-tags.xlsx` 的 A64「关平」→「界关平」（zip 内 `sheet1.xml` 原地替换，
  保留其余样式）；`general-tags.ts` 同步键与 `xlsxSha256`。
  说明：`npm run tags:gen` 目前被另一批（闪邓艾 / 闪王濬 / 闪诸葛诞 / 闪甄姬 / 闪郭照）的 5 条缺标签行挡住，
  跑不过，故生成文件按改名手工同步，待那 5 行补上后重跑应无差异。
- 验证：`node scripts/run-engine-checks.mjs checks/engine/_checks-guanping-jie.ts` 7/7；
  `_checks-core.ts` / `_checks-ai-b.ts` / `_checks-oddity.ts` / `_variant-check.ts` 全绿；
  探针 `--generals=guanping_jie --games=4` → 龙吟 296 次、竭勇 0 次（被动技，触发条件为「手上只剩这一张红牌」，
  按低置信零触发登记）；`gen-wiring-baseline.mjs` 重建后 `_wiring-gate-check.ts` 7 条全绿。

### 2026-12-10 F-317 【突围】报价与引擎不同口径：22 条「攻击范围内没有可拿牌的角色」拒绝（P1，已修复）

- 文本依据：`generals.ts` 的 `zhangliao_shan_tuwei`——获得攻击范围内任意名角色各一张牌；
  此阶段内你对其造成伤害后，视为未对其发动过此技能（可以再获得一次）。
- 修复前现象：`selfplay:bug` 200 局（种子 2000–2199）共 26 条 rejected，其中 **22 条**是同一句
  `攻击范围内没有可拿牌的角色`，挂在 `skill_choose_target/zhangliao_shan_tuwei_pick`（17）、
  `trick_target_card_pick`（2）、`dodge`（2）、`skill_activate_confirm/equip_green_dragon`（1）。
  只读探针：`.batch/bug-20261210-150403/games.jsonl` 里 `seed=2065` **一局被拒 3 次**，全挂在同一个 pending 上，
  栈是 `playTail → run → useSkill → handleUseSkill`——同一回合里反复报价一个已被引擎判死的动作。
- 根因（归属：AI 与引擎合法性不一致）：引擎 `tuweiCandidates` 除了「有牌 + 在攻击范围内」还排除
  **本阶段已经拿过的人**（`tuweiUsed`）；`local-ai-play-tail.ts` 的报价只写了前两条，
  于是「范围内唯一有牌的那名敌人本阶段已拿过」时仍要报价 → 引擎拒绝 → 下一个动作再报一次。
- 改动位置（一处根因）：
  1) `src/engine/game-actions/zhangliao-shan-skills.ts`：`tuweiCandidates` 改为 `export`，
     注释写明「报价与引擎共用这一份判定」；
  2) `src/engine/local-ai-play-tail.ts`：报价改为先取 `tuweiCandidates(state, active)`，
     再在其中挑敌人（`enemies.filter(({ index }) => twCands.includes(index))`），不再自己写范围判定。
- 断言（`checks/engine/_checks-skills-1.ts` 闪张辽块内，2 条）：
  ① 「范围内唯一有牌者本阶段已拿过时引擎拒绝」——固定局面直接 `handleUseSkill` 必须拿到该错误；
  ② 「AI 不对「本阶段已拿过」的人再报价」——`aiPlayOne(..., collectOnly=true)` 后读
     `aiState.collectedPlayOptions`，断言其中没有 `tuwei` 键。**反向验证**：把报价改回旧条件，②立刻红；
     改回共用判定即绿。
- 验证：4 个原拒绝种子单局复跑 `repro --seed=2065/2092/2139/2162 --fast` → **rejected 全部为 0**；
  `check:selfplay:fast` 20 局 → `failures=0 rejected=0 maxSteps=848 hashAgg=c53a8b73b7c76cd3`
  （hash 变化是预期：突围不再重复报价，后续动作分叉）。
- 后续（同批已修）：其余 4 条拒绝属另外两个根因，见 F-318 / F-319。三处修完后
  100 局（种子 2000–2099）**拒绝 0 / 超时 0 / 卡死 0**。
- 遗留：`npx tsc -b` 仍有 5 条错误，全在 `checks/engine/_checks-shan18.ts`（`BasicCardName.SLASH` 不存在，
  应为 `ATTACK`），是并行改动引入的笔误，`src/engine` 0 错误；未擅自改，`npm run check` 全量因此仍跑不了。

### 2026-12-10 F-318 【筑围】报价漏「本阶段已发动过」：同一出牌阶段反复报价（P1，已修复）

- 文本依据：`generals.ts` 的 `lukang_shan_zhuwei`——出牌阶段限一次，移一张场上装备后，
  可令一名「攻击范围内角色数为 0」的角色失去 2 点体力。
- 修复前现象：`rejected` 里 `skill_pick_card/lukang_shan_zhuwei_card：本阶段已发动过【筑围】`，
  `seed=2044` 一局 2 次（`selfplay:bug` 31 局小批与 100 局批次都复现）。
- 根因（AI 与引擎合法性不一致）：引擎 `registerSkillHandler(ZHUWEI)` 有 6 条前置校验
  （阶段 / 主动方 / **本阶段已发动过** / 未结算询问 / 场上无装备），AI 报价只判了「场上有装备」。
- 改动：`lukang-shan-skills.ts` 抽出并导出 `zhuweiBlockedReason(state, general)`，
  handler 只保留副作用（建询问 + 记 `zhuweiPhaseKey`），`local-ai-play-candidates.ts` 的报价改用它。
- 断言：`_checks-ai.ts`「筑围：本阶段已发动过时不再报价」——给闪陆抗写好 `zhuweiPhaseKey`
  且场上有人带装备，断言候选池里没有 `lukang_shan_zhuwei`。**反向验证**：把报价改回
  「场上有装备就报」，断言立刻红。
- 验证：`repro --seed=2044 --fast` → rejected 0；`check -- checks-ai` 全绿。
- 未做：`zhuweiBlockedReason` 的其余 4 条分支（阶段 / 主动方 / 未结算询问 / 无装备）没有逐条断言。

### 2026-12-10 F-319 挑衅的两个 id 不归一：AI 按 `tiaoxin` 查、引擎按 `jiangwei_tiaoxin` 记（P1，已修复）

- 文本依据：徐母的「☆挑衅」`tiaoxin`（`generals.ts:6906`）与姜维「挑衅」`jiangwei_tiaoxin`
  文本一致、共用一份实现（`useCaseJiangweiTiaoxin`）。
- 修复前现象：`seed=2011` 一局 2 条 `use_skill:tiaoxin @dodge/：本回合已使用过此技能`。
  定位过程（三次定向实验，前两次都被观测面骗过）：
  ① 在 `skill-use.ts` 的 `noteRejectedAction` 里加上 `skillId`（保留，见下），先确认是 `tiaoxin`；
  ② 在 `useCaseJiangweiTiaoxin` 的 `checkOncePerTurn` 后加 `console.error` 探针 → **没有输出**，
     因为 esbuild 打包的 runner 会吞掉 stderr，探针无效；
  ③ 把 `checkOncePerTurn` 的错误文本临时改成 `本回合已使用过此技能[A:<skillId>]` → 落进 dump，
     显示 `[A:jiangwei_tiaoxin]`，**根因当场确定**。
- 根因：`bareTiaoxin = hasSkill('tiaoxin') && !hasSkill('jiangwei_tiaoxin')`，
  同一名武将同时拿到两个 id 时取 `jiangwei_tiaoxin` 记次数；而 AI 报价固定 `onceUsed('tiaoxin')`，
  `skillBaseId('tiaoxin') !== skillBaseId('jiangwei_tiaoxin')`（它们不是界/竞变体），
  于是报价永远放行、第二次必被拒。
- 改动：`skill-state.ts` 新增并导出 `tiaoxinSkillIdOf(general)`（选 id 的唯一入口）；
  `useCaseJiangweiTiaoxin` 与 `local-ai-play-candidates.ts` 都调它。
- 顺带（可观测性）：`noteRejectedAction('use_skill', ...)` 改为 `use_skill:<skillId>`。
  原来同一句「本回合已使用过此技能」可能来自 7 个技能，只能靠 6 帧栈去猜。
- 断言：`_checks-ai.ts` 新增「挑衅：本回合已用过时不再报价（两个 id 同一口径）」——
  给徐母挂 `acquiredSkills=['jiangwei_tiaoxin']`、`skillsUsedThisTurn=['jiangwei_tiaoxin']`，
  断言候选池里没有 `tiaoxin`。**反向验证**：把报价改回 `onceUsed('tiaoxin')` 立刻红。
- 验证：`repro --seed=2011 --fast` → rejected 0；`check -- checks-ai` 全绿；
  `check -- engine-rules` 全绿；`check:selfplay:fast` 20 局 `failures=0 rejected=0 hashAgg=c53a8b73b7c76cd3`。

### F-304 视角卡技能区放不下时冒滚动条，把技能压在看不见的地方（P2，已修复）

#### 现象

- 作者报：左下角视角卡的技能区出现内部滚动条；祖茂、界李儒这类「按钮 + 4~6 个标签」的阵容，
  最后一行标签被截掉一半，得在卡片里滚才能看到。
- F-303 的收紧内边距只把带高摁回 196px，技能区仍是 `overflow-y: auto`，多余内容进滚动区。

#### 根因

- 底边带高度固定、技能区是**可压缩**的那一段（`flex: 0 1 auto; min-height: 0`），
  内容超出后没有「先省略哪个」的规则，只能靠滚动条兜底；卡片里出现滚动条比少看一个技能更难认。

#### 改动

1. 新增 [skill-fold.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/game/skill-fold.ts)：纯函数
   `tagPriorityOf`（已用完的限定技 / 已触发的觉醒技 = 3 → 锁定技 = 2 → 被动等 = 1；主动按钮 `BUTTON_PRIORITY = 0`
   恒最后）与 `foldOrderOf`（优先级降序、同级取索引倒序，前面的常用技能先留）。
2. [view-skill-row.tsx](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/game/view-skill-row.tsx)：
   按钮与标签合成一条 `RowItem[]`；每次渲染后 `useLayoutEffect` 量 `scrollHeight - clientHeight`，
   放不下就多收一项，直到装得下（最多收到只剩「…」，不会抖也不会死循环）；技能列表变化时归零重收、窗口 resize 时重收。
   被省略的项收进标签行末尾的「…」，`title` 列出被收起的技能名；点开用 `createPortal` 弹 196px 浮层
   （`above` 优先向上、贴边自动夹到视口内、点外部或 Esc 关闭、面板内的按钮仍可点）。
3. [GamePage.css](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.css)：`.view-skills` 由
   `overflow-y: auto` 改为 `overflow: hidden; position: relative`；`.view-card` 改 `overflow: hidden` 并去掉
   `scrollbar-width: thin`；新增 `.view-skill-more`（虚线 chip，与标签同高 17px）、`.view-skill-more-overlay`（z 68）、
   `.view-skill-more-panel`（fixed，z 69，196px，`max-height: min(52vh, 320px)` 自己兜底滚动，不挤压卡片）。

#### 验证

- 组件级（真实组件 + 真实 CSS，视口 1200×760，带高 196px，用界孙策）：

  | 阵容 | 按钮 | 可见标签 | 「…」 | 行溢出 |
  |---|---|---|---|---|
  | 未觉醒地主（强易 + 激昂/魂姿/飞扬/跋扈） | 1 | 4 | 无 | 0 |
  | 魂姿觉醒后（+英姿/英魂） | 2 | 5 | 无 | 0 |
  | 极限（再叠武圣/咆哮/龙胆） | 2 | 6 | `还有 2 个技能：魂姿、咆哮` | 0 |

  省略顺序符合预期：**已触发的魂姿最先收，然后是锁定技（跋扈/英姿），被动技（激昂/武圣/龙胆）留在视野里**；
  点「…」弹出的浮层实测 `196×56`、`其余技能（2）` 内含 `✨魂姿`、`🔒咆哮`；三张卡的 `cardOverflow` 均为 0。
- 真实对局（斗地主，种子 1710364034，1457×700）：视角卡 1 个按钮 + 4 个标签，`rowOverflow = 0`、无滚动条，
  `handVisible = 196`，截图 `.batch/skill-chip-live-1457x700.png`。
- 断言：[checks/engine/_checks-skills-1.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/checks/engine/_checks-skills-1.ts)
  新增「界孙策 · 技能区省略顺序」四条（优先级阶梯 / 已用完限定技 / 未触发觉醒技 / 觉醒后完整顺序），
  `node scripts/run-checks.mjs skills-1` → 全部通过；把 `foldOrderOf` 的排序改回原样则第 4 条变红。

#### 未做

- 浮层形态目前是「向上弹出的固定浮层」；若作者更想要原地展开或弹窗，改 `openFold` 与 `.view-skill-more-panel` 即可。
- 实测中发现一条与本条无关的既有告警：手牌区两侧装备槽重复使用 `equip-horse` 作 key，React 会刷
  「Encountered two children with the same key」；未改。

### 2026-12-10 F-320 询问条压住下排武将卡装备栏（P1，已修复）

- 文本依据：用户 20261210_111230 截图指出「询问条遮挡武将卡装备栏，可以往下移，与『整理手牌』并排」。
- 修复前现象：操作坞 `.action-btns.action-dock` 是 `position: absolute; left: 50%; bottom: 190px`，
  吸在手牌区上方的一条浮层带里。底边带只有 `--hand-band-h`（约 216px）高，矮窗口里下排武将卡的
  装备栏、判定区正好落在这条浮层带的范围里，于是被整块盖住；斗地主三席布局里盖的是许劭卡的装备栏。
- 只读探针：`handband-preview.html` 里按真机尺寸量 `.action-dock` 得 `y=693`，而 `.hand-area` 从 `685` 起、
  下排武将卡装备栏在 `y≈820-880`；浮层 `bottom:190px` 换算后的矩形与卡面重合。
- 改动位置：
  1. `hand-area.tsx`：`HandAreaProps` 新增 `dock?: ReactNode`，`.hand-tools` 末尾追加 `{dock && <div className="hand-tools-dock">{dock}</div>}`。
  2. `GamePage.tsx`：删掉 `.hand-area` 之后那个独立的 `<div className="action-btns action-dock">`，
     改成 `dock={…}` 传给 `<HandArea>`。
  3. `GamePage.css`：`.hand-tools` 由定高 26 改为 `min-height: 26px` 且允许换行；新增 `.hand-tools-dock`
     （右对齐）；文件**末尾**新增 `.hand-tools .action-btns.action-dock` 覆盖块，把它改回 `position: static`
     并清掉纸底、阴影、`backdrop-filter`。这段必须排在 `.action-btns.action-dock:not(:empty)` 之后——
     两者特异性同为 0,3,0，靠先后决定谁生效（第一版排在前面，纸底漏了出来，见 `.batch/handband2.png`）。
- 断言：`checks/repo/_hand-band-check.ts` 第 ① 条要求 `.hand-tools .action-btns.action-dock` 含
  `position: static` 且不含 `bottom: <数字>`。
- 验证：`npm run check -- hand-band skill-buttons` 5 条全过；样张 `.batch/handband-crowded.png`（1200×240，
  四按钮 + 清单视图 + 长提示）整行单排、右端对齐，不再压牌。

### 2026-12-10 F-321 视角卡的三行字与 CSS 菱形体力（P2，已修复）

- 文本依据：用户「删掉左下角『当前视角』、武将名，体力用勾玉表示」「武将卡上的体力用勾玉素材而非现在的圆点」。
- 修复前现象：视角卡最上面一行常驻「当前视角」（永远是这四个字，没有信息量），第二行是武将名
  （头像与座位卡上都有），体力是 CSS 画的 9px 菱形血珠（`border-radius: 50% 50% 50% 0` + `rotate(45deg)`），
  和项目里已有的 `public/image/system/magatamas/0..5.png` 素材完全无关。
- 改动位置：
  1. `display-parts.tsx`：`HpGems` 由 `<span>` 改 `<img>`，新增 `MAGATAMA_DIR = '/image/system/magatamas'`
     与 `magatamaSrc(hp)`（钳 0–5）；亮着的勾玉按**当前体力**取色（掉到 2 点整排转橙），空位用 `0.png`。
     座位卡与视角卡共用这一个组件，改一次两处同时生效。
  2. `view-card.tsx`：删 `.view-label` / `.view-name` 两行 DOM；体力改 `<HpGems>`，护甲改为 `.view-armor`
     并入身份行（卡内容宽仅 94px，护甲留在勾玉行会把 5 枚勾玉挤成两行）。
  3. `GamePage.css`：`.hp-gem` 改 15×18 图片尺寸并去掉菱形画法；`fxGemBreak` / `fxGemCharge` 两个
     keyframes 里的 `rotate(45deg)` 一并删掉（那是给菱形用的，留着会把勾玉斜着转）；`.view-card` 的
     白纱降到 0.10、身份行与勾玉行改用纸色（卡落在深色底边带上，墨色字看不清）；`.view-face` 46→52。
- 断言：`_hand-band-check.ts` 第 ② 条要求 `.hp-gem` 不含 `rotate(45deg)`、不含菱形 `border-radius`，
  且 `display-parts.tsx` 引用了 `magatamas` 素材目录。
- 验证：`.batch/board-gem6c.png`（六席整桌）座位卡勾玉正常、`.batch/handband-final-zoom.png` 视角卡
  4 亮 1 空同排不折行。**素材编号=当前体力**这条口径是猜的（`0` 黑 / `1` 朱 / `2` 橙 / `3` 黄 / `4` 浅绿 / `5` 绿），
  若作者本意是「每颗按剩下几点取色」，改 `magatamaSrc(hp - i)` 一处即可。

### 2026-12-10 F-322 手牌悬在手牌区上方、底部留 10px（P2，已修复）

- 文本依据：用户「手牌的底部应当紧贴手牌区的下边沿」。
- 修复前现象：`.hand-main` 的 `padding: 8px 16px 10px` 与 `.hand-cards` 的 `align-content: center`
  把牌竖着居中，牌底离底边还有 10px 空隙，底边带看起来像悬空的一排。
- 改动位置：`GamePage.css` 的 `.hand-main` 底部 padding 归 0；`.hand-cards` 改 `align-items: flex-end` +
  `align-content: flex-end`（仍保留顶部 10px 作选中抬升空间）。
- 断言：`_hand-band-check.ts` 第 ③ 条要求 `.hand-cards` 含 `align-items: flex-end`、
  `.hand-main` 的 padding 形如 `8px 16px 0`。
- 验证：`handband-preview` 量得 `.hand-cards` 底 `=900`、`.playing-card` 底 `=900`，严丝合缝；
  `.batch/handband-final.png` 与 `.batch/handband-crowded.png` 目视确认。

### 2026-12-10 F-323 技能标签按内容撑宽、与技能按钮不同尺寸（P2，已修复）

- 文本依据：用户「技能按钮大小不一致」。截图实测两枚按钮（评荐 183px、强易 184px）其实**同宽同高**，
  真正不一致的是下一行的技能标签「飞扬」「🔒跋扈」——flex 按内容撑，两枚宽度不同、高度只有 17px，
  看起来像是"有一排按钮矮了一截"。
- 修复前现象：`.view-skill-tags` 是 `display: flex; flex-wrap: wrap`，`.view-skill-tag` 靠 padding 撑高。
- 改动位置：`GamePage.css`：`.view-skill-tags` 改成与 `.view-skills` 相同的 `grid-template-columns: 1fr 1fr`
  + `gap: 3px`；`.view-skill-tag` 加 `box-sizing: border-box; height: 24px; justify-content: center`。
  现在按钮行与标签行是同一套网格、同一行高，三行格子左右边线对齐。
- 断言：`_skill-buttons-check.ts` 第 ③ 条（定高 24 + 单行）在改动前是绿的，新增的网格口径由
  `_hand-band-check.ts` 之外的人工样张核对（`.batch/handband-final-zoom.png`：强易/评荐与飞扬/跋扈左右边线对齐）。

### F-305 行动引导在「手里一张都没选」时还占一行文字（P3，已修复）

#### 修复前现象

- 作者报：出牌阶段一开始，按钮条前面固定挂着一句「轮到你了：① 点一张手牌，或按住手牌拖向目标」，
  想要「只保留按钮」。

#### 根因

- [action-guide.tsx](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/game/dock/respond/action-guide.tsx)
  的三段文案只按「选了几张牌 / 选了几个目标」分支，`selectedCardIds.length === 0` 这一支也硬写了一句引导，
  而这一步本来就由下方的「出牌 / 结束出牌」按钮自己说明。

#### 改动

- 未选牌时直接 `return null`；选了牌才出 ② / ③ 步骤（这两句在操作到一半时仍有信息量）。

#### 验证

- 真实对局（斗地主，种子 1710364034，1457×700）：开局 `.action-guide` 不存在，按钮条内文只有「出牌 / 结束出牌」
  （截图 `.batch/dock-idle.png`）；点一张手牌后重新出现「轮到你了：② 点选目标（可选）→ ③ 点「出牌」…」。
- 断言：`_checks-engine-rules.ts` 新增「没选牌时不出操作步骤文案，只留按钮」——把 ① 那句写回去即变红。

### F-306 SP曹髦的「决」显示成袭爵的「爵」（P2，已修复）

#### 文本

- SP曹髦 `caomao_sp_qianlong`（[generals.ts:3844](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L3844)）：获得 / 受伤 / 造成伤害后获得 1 / 2 / 3 个「决」，至多 20 个。

#### 修复前现象

- 作者报：SP曹髦的标记名应为「决」，游戏里显示「爵」。

#### 根因

- [caomao-sp-skills.ts:90](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/caomao-sp-skills.ts#L90) 把「决」存在
  `general.jueMarks` 里（与【袭爵】的「爵」共用同一个计数位），而
  [display-parts.tsx:150](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/game/display-parts.tsx#L150)
  只有一个写死「爵 / 袭爵」的角标 —— 武将一换，文案没换。

#### 改动

- 角标按 `generalId` 分支：`caomao_sp` 显示「决」并换上【潜龙】的说明（1/2/3 递增、上限 20、2/5/10/15 授技能），
  其余武将仍是「爵 / 袭爵」。样式、位置、字号不变，只改文案与 title。

#### 验证

- 断言：`_checks-engine-rules.ts` 新增「SP曹髦的标记显示“决”而不是“爵”」（读 `display-parts.tsx` 源码，
  要求 `generalId === 'caomao_sp'` 分支与 `决{general.jueMarks}` 同时存在）；去掉分支即变红。

### F-307 「获得技能」的选择项只有名字，没有技能详情可看（P2，已修复）

#### 修复前现象

- 作者报：【化身】【评荐】【评鉴】【相谶】这类「从几个候选里挑一个技能获得」的询问，
  按钮上只有技能名，鼠标悬停没有任何提示——玩家不记得那个技能怎么结算，只能凭名字赌。

#### 根因

- 这几处询问把选项只写成 `{ action, label }`（如 [xushao-skills.ts:38](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/xushao-skills.ts#L38)、
  [zhangyu-skills.ts:99](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/zhangyu-skills.ts#L99)、
  [skill-use.ts:103](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/skill-use.ts#L103)、
  [zhugeliang-sp-skills.ts:724](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/zhugeliang-sp-skills.ts#L724)），
  而 [respond-skill-activate-confirm.tsx](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/game/dock/respond/respond-skill-activate-confirm.tsx)
  渲染选项时只给「义烈」一种特殊情况挂了 `title`。

#### 改动

1. [pending-context.ts:31](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/pending-context.ts#L31)：`PendingSkillOption` 增加可选 `desc`。
2. 四处「获得技能」选项都带上 `desc = getSkillDefById(id)?.description`：评荐（许劭）、评鉴（界许劭，action 是
   `pingjian:<访客>:<技能>`）、相谶（张裕）、新生（界左慈，即「化身」那一类）。
3. 选项按钮的 `title` 走新的 `optionSkillDescOf`：优先用 `desc`，老选项退一步按 action 反查技能 id，查不到就不给 title；
   「义烈需要先选目标」的提示优先级仍高于技能详情。

#### 验证

- 断言：`_checks-skills-2.ts` 的评荐用例新增「评荐的“获得”选项带技能原文」——三个候选的 `desc` 必须等于对应技能定义；
  `_checks-engine-rules.ts` 新增「技能询问的选项把技能原文挂到悬停上」（读组件源码，要求 `optionSkillDescOf(` 与 `title={optTitle}`）。
  `node scripts/run-checks.mjs skills-2` / `engine-rules` 均通过。

#### 未做

- 只给「获得技能」这一类补了原文；其余选项（发动 / 放弃 / 模式A…）本来一句话就说完了，没加。

### 2026-12-10 F-309 神司马懿【放逐】【完杀】与界曹丕 / 界贾诩同文案但不同结算（P1，已修复）

#### 修复前现象

- 作者要求：神司马懿【放逐】改成与界曹丕相同（受到伤害后，可令一名其他角色选择一项：
  1.摸 X 张牌并翻面；2.弃置 X 张牌并失去 1 点体力。X 为你已损失的体力值）；
  【完杀】改成与界贾诩相同（锁定技，你的回合内，当一名角色进入濒死状态时，你令除你和其以外的角色
  不能对其使用【桃】且所有非锁定技失效直到此次濒死结算结束）。
- 实际：极略·放逐只有「摸 X 张牌并翻面」一条，没有二选一；极略·完杀只封【桃】，
  且 `isSkillSuppressedByWansha` 只认界贾诩，别人的非锁定技照旧生效。

#### 根因

- [simayi-shen-skills.ts:37](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/simayi-shen-skills.ts#L37)
  的伤害锚点只做了「选目标 → 摸牌 + 翻面」，二选一与「移去 1 枚忍」的代价是两件事，前者根本没写。
- 界曹丕那套（[caomao-sp-skills.ts:281](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/caomao-sp-skills.ts#L281)）
  的结算与选项写在技能自己的文件里，极略版只能另抄一遍 —— 抄的那份会漏项，这是同类问题的固定来源。
- 完杀：[dying.ts:125](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/dying.ts#L125)
  只记了「谁当完杀拥有者」，
  [skill-state.ts:181](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/skill-state.ts#L181)
  却按 `generalHasSkill(owner,'jiaxu_jie_wansha')` 单一条件判定压制，极略·完杀（要花 1 枚「忍」换一次）
  既不会被认作压制者，也分不清「本回合已花忍」与「还没发动」。

#### 改动

1. 新建 [fangzhu.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/fangzhu.ts)：
   `fangzhuCardCount` / `fangzhuDiscardPlayable` / `fangzhuChoiceOptions` / `applyFangzhuDrawFlip` /
   `applyFangzhuDiscard`，放逐的选项与结算只此一份。
2. 界曹丕改用共用 helper（选项 333 行、结算 284 行），行为不变。
3. [respond-target-pick.ts:365](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/respond-target-pick.ts#L365)：
   极略·放逐选中目标后先 `spendRenjie`，再把「二选一」询问推给被选中的角色（`stage: 'choice'`）。
4. [simayi-shen-skills.ts:73](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/simayi-shen-skills.ts#L73)
   接第二段；`ai-respond/skill-activate-confirm.ts` 里 `caopi_jie_fangzhu` 与 `simayi_shen_fangzhu` 共用一套 AI 选择。
5. 完杀：`dying.ts` 的 `PEACH_SAVE_ASK` 带上 `wanshaOwnerIndex`，
   `isSkillSuppressedByWansha` 改为「界贾诩完杀 or 极略·完杀（本回合确实花过 1 枚忍）」，
   [generals.ts:2787](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L2787) /
   [:2802](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L2802) 文案换成界曹丕 / 界贾诩原文。

#### 验证

- `_checks-skills-2b.ts` 新增四段：极略·放逐走到二选一且扣 1 枚「忍」、选弃牌真弃 X 张并失 1 点体力；
  极略·完杀压制其他角色的非锁定技、不压制完杀拥有者与濒死者；没有「忍」时既不压制也不封锁。
- `node scripts/run-checks.mjs skills-2b` / `caomao-sp` 均通过（界曹丕放逐原有用例未回归）。

#### 未做

- 极略·放逐的翻面仍走裸 `flipped = !flipped`，没接【法恩】/【酒诗③】的连带效果（界曹丕那边是注入 `deps.flipGeneral`）；
  两版是否要统一等作者定。

### 2026-12-10 F-310 放逐的「弃置 X 张牌」项在付不出时直接消失（P2，已修复）

#### 修复前现象

- 界曹丕 / 神司马懿发动【放逐】，目标只有 1 张牌、X = 2 时，「弃置 2 张牌并失去 1 点体力」整项不见了；
  玩家看不出【放逐】还有第二条路，也看不出自己差几张牌。
- 更早一版是把这一项直接发出去：选下去只弃掉 1 张就停，等于白送 1 点体力，是个纯亏的陷阱选项。

#### 根因

- 选项是写死的两条（摸牌 / 弃牌），没有拿目标「手牌 + 装备区」的牌数去比 X；
  结算里 `for (i < lost)` 遇到没牌就 `break`，把「不满足条件」当成了「少弃几张」。
- 后来改成「不够就整项藏掉」，方向对但呈现错：付不出的路应当仍可看见，只置灰。

#### 改动

- `fangzhuChoiceOptions(general, lost)` 恒返回两项；第二项在 `fangzhuDiscardPlayable` 不成立时带
  `disabled: true` + `disabledReason`（「你的牌不够 X 张（当前 N 张，还差 M 张），无法支付」）。
- `PendingSkillOption` 增加 `disabled` / `disabledReason`；`respond-skill-activate-confirm.tsx` 的通用选项按钮
  按 `opt.disabled` 置灰（沿用既有 `.btn-skill:disabled` 的 `opacity:.45; cursor:not-allowed`），悬停显示 `disabledReason`。
- AI 侧（`ai-respond/skill-activate-confirm.ts`）改为直接读选项里的 `disabled`，置灰项一律不报。
- 结算兜底不变：`discard` 进来但牌已不够时退回「摸 X 张并翻面」，不空转、不白掉血。

#### 验证

- `_checks-skills-2b.ts`：「放逐：牌不够 X 时『弃置』仍列出、但标成 disabled 并说明差几张」
  「硬报『弃置』但牌不够时退回摸牌并翻面」；`_checks-caomao-sp.ts` 同款界曹丕用例。
- `_checks-engine-rules.ts` 新增两条源码守卫：「付不出的技能选项置灰而不隐藏」「放逐的『弃置』仍列出，只标 disabled」。
- `node scripts/run-checks.mjs skills-2b` / `caomao-sp` / `engine-rules` 均通过。

### 2026-12-11 F-331 「付不出的选项整项消失」的清查：11 个技能改为列出但置灰（P2，已修复）

#### 修复前现象

- 作者指出除了【放逐】，还有一批技能在条件付不出时直接把选项藏掉；点名的是族荀采【烈誓】——
  手里没有【杀】时三项只剩两项，玩家看不出【烈誓】还能弃杀，也看不出自己缺什么牌。

#### 根因

- 这些技能构造 `options` 时用的是「条件成立才 push」，条件含**支付**（手牌数 / 体力 / 牌的花色 / 标记 / 次数），
  于是「付不出」被当成了「没有这条路」。与之配套的 `lieshiOptionUsable` 也写成了「不该出现在可选项里」。

#### 改动

统一口径：选项**恒列出**，条件不满足时 `disabled: true` + `disabledReason`（写清差什么），UI 置灰。

| 技能 | 位置 | 置灰项 |
|---|---|---|
| 烈誓（使用者 / 被指定者） | `xuncai-zu-skills.ts`、`responses/direct-damage.ts`、`skill-primitives.ts` | 没有【闪】/【杀】的那两项 |
| 焚城（李儒） | `skill-core.ts` | 手牌不够时「弃置至少 X 张」 |
| 克己（谋吕蒙） | `skill-resolve.ts` | 没手牌 / 本阶段已发动过的那一项 |
| 领戍（谋淳于琼） | `skill-resolve.ts` | 当【杀】没有目标、当【桃】满血、当【酒】已用完 |
| 抚循（王浑族） | `wanghun-zu-skills.ts` | 别人没手牌（获得）/ 自己没手牌（交给） |
| 文灿（郤正） | `skill-asks.ts` | 凑不出两张异花色时的「弃置两张」 |
| 馈珠（李肃） | `skill-asks.ts` | 没有「珠」/ 其攻击范围内无人 |
| 制衡（SP孙权） | `sunquan-sp-skills.ts` | 方向不对或本阶段已发动过的那一侧 |
| 昊宠（SP秦朗） | `wangyun-zu-skills.ts` | 摸不到上限 / 没有手牌可弃 |
| 竭缘 | `lingju-skills.ts` | 牌堆没有对应颜色 / 手里没有该颜色牌 |
| 慨公（离典） | `lidian-skills.ts` | 自己或对方没手牌 |

- `PendingSkillOption` 的 `disabled` / `disabledReason`（F-310 引入）这套机制直接复用，不再各写一份判断。
- UI：`respond-skill-activate-confirm.tsx` 已按 `opt.disabled` 置灰并挂原因，无需逐技能改。
- AI：`ai-skill-option.ts` 的 `has()` 与 `safeSkillFallback()` 都跳过 `disabled` 项——否则「选项仍在」会让 AI 选到点不动的路。
- 一项都点得动才发询问（如目标既没【闪】也没【杀】、克己两项都用完）：否则等于只给一个「不发动」。

#### 验证

- `_checks-skills-3.ts`：烈誓目标侧「只剩【杀】项置灰」+ 使用者自己侧同款；`_checks-skills-4.ts`：
  克己「第二次『失血』仍在但置灰」、文灿「凑不出异花色时『弃置』置灰」；`_checks-sunquan-sp.ts`：
  制衡「手牌少于弃牌堆『弃至』仍列出但置灰」。
- `run-checks.mjs skills-`（15 片）/ `engine-rules` / `skills-3` / `skills-4` / `sunquan-sp` 均通过。
- `ai` 分片本轮为红，但与本次改动无关：`ai-determinize.ts` 的 `beliefAudit` 在 89 行先被使用、282 行才声明
  （并行改动的初始化顺序问题），报 `ReferenceError: beliefAudit is not defined`；未擅自改。

#### 未做

- 「场上没有装备牌所以不能弃装备」「牌堆已空所以不能摸」这类**目标不存在**的项没动（只处理了「支付」条件的项）；
  要一起置灰再点名。


### 2026-12-11 F-332 【刚烈】选「弃2张牌」仍旧掉血：界面发 `action`、引擎读 `cardId`（P1，已修复）

#### 文本依据

- 【刚烈】（夏侯惇）："当你受到伤害后，你可以进行判定，若结果不为♥，伤害来源选择一项：弃置两张手牌或受到1点伤害。"

#### 修复前现象

- 作者实测：夏侯惇对祖茂发动【刚烈】，选中两张手牌点「弃2张牌」，祖茂仍然受到 1 点伤害，手牌没动。
  —— 选项点了等于没点，玩家白丢两张牌的机会，还额外挨一下。

#### 根因

- 界面 `pages/game/dock/respond/respond-skill-ganglie-choice.tsx` 发的是
  `{ action: 'discard', cardIds: [...] }`；
- 引擎 `game-actions/respond.ts:1519` 判断的是 `data.cardId === 'discard'`（**单数 cardId**，且不是 `action`）。
  两个键对不上 → 永远落进 `else` 的 `dealDamage(..., 1)`。
- AI 走 `ai-respond-branches.ts:58` 的 `payload.cardId = 'discard'`，恰好命中旧键，所以这个问题只在玩家侧复现，
  自对弈与检查一直看不见。

#### 改动

- `game-actions/respond.ts` 的 `SKILL_GANGLIE_CHOICE` 分支改为两个键都认：
  `const ganglieChoice = String(data.action ?? data.cardId ?? '')`，`=== 'discard'` 才走弃牌分支。
  界面协议不动（旧存档 / 旧回放里的 `cardId` 继续有效）。

#### 验证

- `_checks-engine-rules.ts` 新增「刚烈：点『弃2张牌』真的弃掉两张手牌」「选弃牌后不再掉血、弃牌进弃牌堆」：
  按界面口径发 `{ action: 'discard', cardIds }`，断言手牌 −2、体力不变、弃牌堆 +2。
  修复前这两条必然失败（走 `else` 掉血）。


### 2026-12-11 F-333 勾玉颜色改按「当前体力 / 体力上限」分档（P2，已修复）

#### 文本依据

- 作者口径：满血绿；3/4、4/5 浅绿；2/3、3/5 黄；2/4、2/5 橙；1/3、1/4、1/5 朱。

#### 修复前现象

- 勾玉素材编号直接取**当前体力点数**（`magatamaSrc(hp)`），于是「3 点体力」在 4 血将身上是浅绿、
  在 5 血将身上是黄、在 5 血将满血时又是绿——同一个 3 点，三种读法；3/5 与 4/5 之差、2/4 与 2/5 之差都读不出来。

#### 根因

- `pages/game/display-parts.tsx` 的 `HpGems` 用 `magatamaSrc(hp)`，素材档位是按点数的旧口径。

#### 改动

- 新增 `magatamaLevelOf(hp, maxHp)`：`hp >= maxHp` → 5（绿）；`ratio >= 0.75` → 4（浅绿）；`>= 0.6` → 3（黄）；
  `>= 0.4` → 2（橙）；其余 → 1（朱）；`hp <= 0` → 0（空）。
- `HpGems` 改用 `magatamaSrc(magatamaLevelOf(hp, maxHp))`，座位卡与视角卡两处同时生效（都走 `HpGems`）。

#### 验证

- `_hand-band-check.ts` 新增源码守卫「勾玉颜色按血量比例分档」：`magatamaLevelOf`、`hp / maxHp`、
  0.75 / 0.6 / 0.4 三个阈值与 `magatamaSrc(magatamaLevelOf(hp, maxHp))` 缺一即失败；
  改回按绝对点数时这条先红。


### 2026-12-11 F-334 祖茂【绝地】改版：非锁定、目标放宽到「一名角色」（P2，已修复）

#### 文本依据

- 新文本：「准备阶段，若你的武将牌上有『引兵』牌，你可以选择一项：1.移去所有『引兵』牌，将手牌摸至体力上限；
  2.令一名角色获得所有『引兵』牌，然后其回复1点体力并摸等量的牌。」（`generals.ts` 为权威）

#### 修复前现象

- 旧实现是**锁定技**，且第 2 项限定「体力值不大于你的**其他**角色」：不能给自己，也不能给体力更高的队友；
  玩家没有「不发动」的选择。

#### 根因

- `turn-start-phase.ts` 的绝地询问按旧文本构造候选：`g.alive && idx !== self && g.hp <= general.hp`；
  `generals.ts` 里也标着 `SkillType.LOCKED`。

#### 改动

- `turn-start-phase.ts`：候选改为**所有存活角色**（含自己、不限体力）；日志从「发动【绝地】」改成「询问是否发动【绝地】」。
- `generals.ts`：`zumao_juedi` 文案换成新文本，类型 `LOCKED` → `PASSIVE`（文本无「锁定技」）。
  非锁定后走通用「放弃」分支（`handleConfirmDecline` → `continueFromPrepPhase`），不改流程。
- `game-actions/options.ts`：第 2 项的子询问描述同步为「选择一名角色，其获得所有『引兵』牌」。

#### 验证

- `_checks-skills-2.ts` 新增三条：「绝地目标不限体力且可含自己」（候选 = 全部存活角色，含自己座位）、
  「绝地选『令一名角色获得』后进入选人」、「绝地可以指定自己获得引兵并回复体力、摸等量牌」
  （自己 3/4 血、持 1 张引兵 → 指定自己后引兵清空、体力 4）。


### 2026-12-11 F-355 【颂词】不能选自己；被指定方「须弃两张」实际只弃一张（P1，已修复）

#### 文本依据

- 【颂词】（陈琳）："出牌阶段每名角色限一次，你可以令一名手牌数大于体力值的角色摸两张牌，
  或令一名手牌数小于体力值的角色弃置两张牌。"——写的是「一名角色」，没有「其他」。

#### 修复前现象

- 作者实测（种子 257332265）：陈琳对自己发动【颂词】被拒，提示「不能选择自己」；
- 同局两条对局 ID（`mmxifsj6a-497iuh.a8 / .a9`）里程普被【颂词】要求弃两张，实际只弃了一张。

#### 根因

1. `skill-resolve.ts` 的 `runChenlinSongci` 里写死了 `if (target === general) return { error: '不能选择自己' }`，
   比文本多了一条限制。
2. 弃牌询问 `chenlin_songci_discard` 的 `count: 2` 被当成上限：引擎只处理「选中几张就弃几张」，
   询问没标 `exactCount`，界面在只选 1 张时也允许确认；而 AI 的通用选牌分支
   （`ai-respond-targets.ts` 末尾 `lowestValueCards(pool, 1)`）永远只交 1 张，于是「须弃 2 张」变成弃 1 张。

#### 改动

- `skill-resolve.ts`：删掉「不能选择自己」；弃牌询问加 `exactCount: true`（界面据此要求恰好 2 张）。
- `responses/card-advantage.ts` 的 `chenlin_songci_discard`：先校验再出队——
  选中不足 `count` 张返回 `{ error }` 并保留询问（不再静默按少的结算），也不允许 `decline`。
- `ai-respond-targets.ts`：新增 `chenlin_songci_discard` 分支，按 `count` 取足（价值最低的 N 张）。

#### 验证

- `_checks-skills-2b.ts` 新增五条：「可以对自己发动」「对自己发动时自己摸两张」
  「手牌多于体力者进入弃牌询问」「弃牌询问要求恰好两张」「只交一张时引擎拒绝、询问仍在」
  「交足两张后真的弃掉两张」（2/3/4 血目标，交 `scd-h1/scd-h2` 后只剩 `scd-h3`）。


### 2026-12-12 F-395 P5 无懈后验版：取值改了 32%，决策只翻 3.6%——按纪律判 REJECT，默认关

#### 模型改动（`experimentOn(aiFaction, 'negate_posterior', false)`）

把 `negateScore` 的「分级常数」换成「落地概率 × 后果价值」：

- `ai-forecast.ts` 新增 `trickLandChance(state, playerId, trickName, targetIndex)`：用 `guessHand` 后验算目标
  自己挡得住的概率（南蛮→手里有杀、万箭→有闪、决斗→有杀、火攻→0.75、拆顺乐兵粮无中→1）；
- `ai-forecast.ts` 新增 `trickImpactValue(flags)`：后果价值 85/95/55/60/35/25（同量纲 0–100）；
- `ai-policy.ts` 新增 `negatePosteriorScore(land, impact, myNegates, savingNegate)`，返回 `round(land×impact)`
  再套原来的 ±10/−25 修正，**量纲与门槛都不动**，模型改动与门槛改动可以分开 A/B；
- `local-ai.ts` 无懈分支：把分级口径的六个布尔先各自命名（两套口径共用同一组事实），
  再按开关二选一。反制（`isCurrentlyNegated`）仍走规则口径——那里比的是方向，不是概率。

#### 实测（24 局、种子 8000–8023、`--band=10`）

| 口径 | 基线 | 后验版 |
| --- | ---: | ---: |
| 无懈窗口 | 732 | 751 |
| 实际打出 | 36 | 35 |
| 取值 mean / p90 | 12.4 / 65 | 9.7 / 46 |
| 余量带 ±10 | 64（8.7%） | 19（2.5%） |

同种子共享窗口 475 个：**取值不同 152 个（32.0%），但选择翻转只有 17 个（3.6%）**，
共享窗口内打出无懈 25 → 18。

#### 结论

- 模型确实在动（三成窗口的取值变了），但**决策翻不动**：余量带本身只有 8.7%，
  乘上落地概率后取值整体下压（mean 12.4→9.7），带内窗口反而缩到 2.5%；
- 3.6% 低于 F-383 定的 5% 分叉率门槛 → **判 REJECT**，默认关，代码留着（与 `value_guard` 同样处理）；
- 这条支路的天花板由此定量确认：无懈决策 79.9% 是「锦囊不值得无懈」，改概率既改不动它们，也改不动明显该打的那 11%。
  P5 若要继续，只剩「斩杀窗口」一侧，而 F-383 的 `kill_expectimax` 已经在那边量到 0.9%。

### 2026-12-11 F-394 P5 开箱第一件事：无懈决策的翻转余量只有 8.7%（732 个窗口实测）

#### 为什么先量这个

P5 的口径是「把静态乘子换成逐轮更新的分布，让斩杀/无懈的翻转点前移」。
但这条路只在**决策本来就落在门槛附近**时才存在：若所有无懈窗口的取值都离门槛很远，
改模型、改概率都推不动任何一次选择（P3 的宏线搜索、P6 的先验回灌都是这样撞到天花板的）。
F-382 的 45→30 门槛扫描只改动了 2.5% 的决策，这里把它直接量成「余量分布」，便于以后每个模型改动先比上界。

#### 工具

`checks/engine/_negate-margin.ts`（`npm run probe:negate-margin`）：快档跑 N 局，从 `RespondTrace`
里取 `pendingType === 'negate'` 的窗口，读 `meta.negateValue`（引擎写的无懈取值）与 `meta.threshold`，
统计「取值 − 门槛」的分布。

#### 实测（24 局、种子 8000–8023，卡死 2 局＝已知骁果循环）

| 口径 | 数值 |
| --- | --- |
| 无懈窗口 | 732 |
| 实际打出无懈 | 36（4.9%） |
| 取值 mean / p10 / p50 / p90 | 12.4 / 0 / 0 / 65 |
| 余量带 ±10 内 | **64 个，8.7%** |
| 明显不打（<35） | 585，79.9% |
| 明显打（>55） | 83，11.3% |

#### 结论

- 无懈决策的**可改动上界是 8.7%**：五分之四的窗口是「锦囊根本不值得无懈」，改变它们的取值也不会改变选择；
- 这个上界刚过 F-383 定的 5% 门槛，所以 P5 的无懈支**值得做**，但天花板只有个位数百分比——
  和 P6 那种 25% 分叉率的改动不是一个量级，别指望它单独贡献几十 Elo；
- 下一步（P5 主体）：把 `negateScore` 的分级常数换成「这发锦囊的落地伤害期望 × 后续回合价值」的后验估计，
  改完先用同一个探针比 8.7% 这条基线，只有当余量带内的窗口取值真的移动才算模型生效，再上成对 A/B。

### 2026-12-11 F-393 低置信桶加测到 16 局：C 桶 51 将降到 31 将仍为零，且没有任何「问过却放弃」的样本

#### 做法

F-388 的 C 桶（引擎有实现、AI 层零引用）全部 51 名武将，改用 `--games=16` 复跑，同时用新加的
「问过未发动」口径（`可发动【技能名】` 计数）分辨「AI 拒绝」与「引擎没问」。

#### 结果

- 31 名武将仍有零触发技能（清单见 `client/.batch/probe-cbucket-16.log` 的低置信段）；
- **`问过未发动` 一条都没有**：所有残余零触发都没有 `可发动【X】` 记录，
  也就是说没有「引擎问了、AI 放弃」的案例——F-388 假设的「可选被动技缺 AI 策略」这一簇，实测不成立；
- 反例标定了这个桶的性质：何太后【戚乱】8 局 0 次 → 16 局 12 次。它既在 `aiAutoConfirm` 里，
  引擎也按 `turnKillCounts/turnDeathCount` 正确询问，零触发纯粹来自「一回合内要有角色死亡」这个稀有前置。

#### 结论

低置信桶不是「接线队列」，而是**稀有条件的引擎侧问题**：继续追只能逐技能去查「为什么这个条件没成立」，
那属于引擎实现（按 AGENTS 需作者确认），不是 AI 接线。P1 覆盖到此收口：
高置信桶已清零，低置信桶的残余零触发不再计入覆盖清单（探针的 `--games=8` 与 ask 口径已写进 F-387/F-388 说明）。

### 2026-12-11 F-388 低置信 79 项分诊：只有 2 项是引擎真缺，38 项是「引擎有、AI 层零引用」，17 项探针根本测不到

#### 现象

`probe:general --games=2` 的低置信清单 79 项（被动/锁定技零触发）按 8 局复跑：

- 22 项出现触发（2 局抽样噪声，与 F-387 同源）；
- 剩 57 项里 64 个技能仍为零（一名武将可带多个技能）。

#### 分诊口径（三轴）

1. **会不会落痕**：源码里是否存在 `【技能名】` 字面 token——没有的话探针按字面计数，零触发是结构性必然；
2. **引擎有没有实现**：`src/engine` 里排除注释行、排除 `generals/general-*-meta/archetypes` 后，是否存在 `'技能id'`；
3. **AI 层有没有引用**：`ai-*.ts` / `local-ai*.ts` 里是否有该 id。

#### 结果（`client/.batch/lowconf-triage.csv`，脚本 `client/.batch/triage-lowconf.mjs`）

| 结论 | 数量 | 含义 |
| --- | ---: | --- |
| A 不落痕（探针测不到） | 17 | 马术/红颜/空城/八阵/寸目/倾国 这类静默或走通用转化通道，探针按字面永远数不到 |
| B 引擎无实现 | 2 | 界黄月英【奇才】②（取消弃防具）、吕布-竞【无双】——全仓只有 generals.ts 的文本 |
| C 引擎有、AI 层零引用 | 38 | 又分两种：**锁定技本就不需要 AI 决策**（仁政/矢志/链祸/燃殇/完杀/中流…），和**可选被动技缺 AI 策略**（戚乱/观微/弘德/承诏/雄进/暴袭/断津/绝围/泽烈/苟得/伏枭/蓄逆/匡弼/指逆/薪传/长驱/高视/狭援/佐定…） |
| D 引擎+AI 都有 | 7 | 弘德/疠火/竭勇/无双(界)/谬焰/英姿/空城，条件是「样本或条件苛刻」 |

#### 改动

`checks/engine/_general-probe.ts` 增加「问过未发动」口径：日志里 `可发动【技能名】` 的次数按技能统计，
零触发且问数 >0 的技能在行尾标 `← 问过未发动：X问N`。实测何太后【戚乱】、潘濬【观微】、步骘【弘德】、
界程普【疠火】、张嶷【矢志】、骆统【仁政】这 6 个**问数也是 0**——它们的发动询问不走这句措辞，
所以该口径只能覆盖一部分技能，不能用来反推「引擎没触发」。注释里已写明这个边界。

#### 结论

P1 覆盖的真实剩余队列 = **B 的 2 项 + C 里「可选被动技」约 19 项**；
A 的 17 项应从覆盖清单移出（换别的仪器测），C 的锁定技部分属「引擎条件不成立」，要查也是引擎侧、不是 AI 接线。

### 2026-12-11 F-387 探针 2 局/将 的「主动技零触发」清单是抽样噪声：8 局复核后全部有触发

#### 现象

按 `probe:general --games=2` 的 10 条高置信清单逐将复核，8 局（`--games=8`）结果：

| 武将 | 技能 | 2 局 | 8 局 |
| --- | --- | ---: | ---: |
| 杜预 | 三陈 | 0 | 5 |
| 星诸葛瑾 | 尊谏 | 0 | 1 |
| 周鲂 | 断发 | 0 | 1 |
| SP许攸 | 轻袭 | 0 | 26 |

真零触发的仍是三条、且都在 6–8 局里稳定为 0，因为条件是结构上不可能成立：
界顾雍【慎行】要求手牌 ≥5（3 血上限 3）、势田丰【刚鲠】只肯交 keepValue<60 的废牌、
刘衿刘佩【纠思】与真【杀】同分竞争必输。

#### 改动

1. 删掉 `local-ai-play-tail.ts` 里周鲂【断发】的兜底 offer——条件是 `keepValue(c) <= 3`，
   而 keepValue 是 0–100 分，≤3 的牌不存在，这段永远命中；活的出价在 `local-ai-play-candidates.ts`（≤70）。
   它唯一的作用是让探针误以为「接线存在」。删除前后 8 局探针均为 断发×1（诱敌×23），行为不变即证明是死码。
2. `docs/design/ai-strength-roadmap.md` 的 P1 段补「样本量口径修正」：2 局出 0 只能说可疑，
   要 ≥8 局复跑仍为 0 才动手；并补上 F-384～F-386 的探针计数。

#### 验证

- `_checks-ai-b.ts` 全绿（含 F-386 的 4 条纠思断言）。
- `npm run --silent check -- doc-links` 通过。
- 结论：P1 高置信队列**已清空**（闪字头四条按用户安排归其他会话）。

### 2026-12-11 F-386 刘衿刘佩【纠思】整局零触发：真【杀】分数更高，纠思在同一次决策里永远选不中

#### 文本依据（`generals.ts` / `liujinliupei-skills.ts`）

纠思：每回合限一次，你可以翻面，视为使用一张基本牌。引擎有两种落地——
指定目标 → 视为一张【杀】（占出杀配额）；不指定目标 → 视为一张【桃】回复 1 点。

#### 修复前现象

`_general-probe` 高置信清单里有【纠思】。旧出价条件是「距离内有 1 血敌人 + 还有出杀配额」，
可这种局面下**真【杀】本来就在候选里且分数更高**，翻面版永远排不上；而翻面 = 放弃下一个回合，
所以它既没被选中、也不该在没有比较优势时被选中。

#### 改动

- `general-playbook.ts` 新增 `jiusiSlashTarget(foes, slashDamage, handHasSlash)`：
  **手里有杀就返回 undefined**（真【杀】能做同一件事，翻面纯亏一个回合）；
  没有杀时才按「这一刀能不能打死」找目标，伤害用 `slashDamageBonus`（酒/忠义/裸衣等）折算，
  所以 2 血目标在酒杀下也算窗口。
- `local-ai-play-tail.ts` 改用它出价，伤害 ≥2 时 +4 分。

#### 验证

- `_checks-ai-b.ts` 新增「[纠思]」4 条断言：有杀不翻、没杀且有 1 血目标才翻、酒杀算 2 血窗口、
  打不死不翻。修复前直接红。
- 探针（6 局）：纠思 **0 → 1 次**。触发少是**设计如此**（翻面成本极高，只在没有杀的斩杀窗口才用），
  但不再是「永远不可能」；高置信清单里已消失。

### 2026-12-11 F-385 势田丰【刚鲠】整局零触发：旧口径只肯交「废牌」（keepValue < 60），3 血武将拿不出来

#### 文本依据（`generals.ts`）

刚鲠：出牌阶段限一次，你可以将至少两张手牌交给一名其他角色。回合结束时，若其手牌数
为全场最多，你摸一张牌；不为全场最多，你弃置其区域里的一张牌。

#### 修复前现象

`_general-probe` 全池 382 名武将里，「高置信（主动技零触发）」含势田丰【刚鲠】。
代码在 `local-ai-play-tail.ts`，条件写的是 `junkCardIds(hand, 2, active)`——只取
keepValue < 60 的牌，还要凑够两张；3 血武将手里常常一张都没有。

#### 改动

- 判定口径换成 `ganggengPayCards(hand, keepOf, allyHandCount, topHandCount)`（`general-playbook.ts`）：
  牌只是从自己手里挪到队友手里，**团队总数不变**，所以不必是废牌；守两条硬约束——
  1）交完（+2 张）该队友仍要是全场手牌最多（否则结算变成「弃他一张」）；
  2）keepValue ≥ 80 的关键牌（桃/闪/无懈/酒）不交。
- 出价 36，交给队友里手牌最多的那个。

#### 验证

- `_checks-ai-b.ts` 新增「[刚鲠]」3 条断言：中价牌也能交（旧口径会判成不废）、
  保不住最多就不交、只剩关键牌不交。修复前这组断言直接红。
- 探针（6 局）：刚鲠 **0 → 14 次**，死谏 32 次；与界顾雍一起复跑，高置信清单 0/2。

### 2026-12-11 F-384 界顾雍【慎行】整局零触发：门槛 `hand.length >= 5` 对 3 血武将不可能成立，改成「喂秉壹」口径

#### 文本依据（`generals.ts`）

- 慎行（界顾雍）：出牌阶段，你可以弃置两张牌，摸一张牌 —— 单看是 **净亏一张**；
- 秉壹（界顾雍）：每阶段限一次，当你的牌因弃置而置入弃牌堆后，你可以展示所有手牌，
  若颜色均相同，你与至多手牌数名角色各摸一张牌。

所以慎行的唯一正收益路径是 **弃两张让剩余手牌同色 → 喂秉壹**，自己打平、每个队友 +1 张。

#### 修复前现象

`_general-probe` 全池 382 名武将 × 2 局，「高置信（主动技零触发）」10 项里有界顾雍【慎行】。
代码在 `local-ai-play.ts` 里写的是 `hand.length >= 5`：顾雍 3 血、手牌上限 3，
这个门槛在对局里几乎不可能成立，技能等于没接。

#### 改动

- `general-playbook.ts` 新增 `shenxingComboPay(hand)`：只回答「弃哪两张能让剩余手牌同色」。
  混色时先弃光异色（异色 ≤2 张才救得回来），不足两张用同色牌补足，且必须留至少一张给秉壹展示；
  救不回来（如两色各三张）返回 null，**不硬付**。
- `local-ai-play.ts` 慎行出处价改走两条路：`shenxing_combo`（默认开）+ 界秉壹本阶段未触发
  （`active.guyong_bingyi_phaseKey !== currentPhaseKey(state)`）时用组合口径，出价 46 + 队友数×8；
  否则退回原来的「手牌溢出 ≥5 弃最便宜两张」。
- `_general-probe.ts` 新增 `--experiments=a,b`：默认关的新接线不给个开关就永远测不到触发数。

#### 验证

- `_checks-ai-b.ts` 新增「[慎行]」6 条断言（混色救得回、付完确实同色、两色各两张成立、
  两色各三张返回 null、本来就同色照付、不足三张不付）；修复前这组断言直接红。
- 探针（4 局/将）：界顾雍 慎行 **0 → 13 次**、秉壹 40 次；顾雍 慎行 7 次。
  全池高置信清单里界顾雍消失。

#### 一个不属于本条的发现（转给对应会话）

`check:selfplay:fast` 现在 `failures=1`：seed 1018 卡死在 60000 步，
日志是「【鲍信】回合开始 → 【界乐进】可发动【骁果】→ 放弃 → 【鲍信】回合开始」无限循环，
dump 在 `.batch/repro-1018.json`。把 `shenxing_combo` 关掉复跑得到完全相同的 `hashAgg`
（`d90d29bc840569ad`）与同一处卡死，**与本条改动无关**；同一段 `turn-end-phase.ts` 里
并行会话的骁果②/闪将改动正在合入，`hashAgg` 从 `d3007ba533a9dfce` 漂到 `d90d29bc840569ad`
也是那次合入带来的，不是本次。

### 2026-12-11 F-383 `kill_expectimax` 也测不出来（4800 局 49.98%、分叉率 0.9%）：单点精修在快档已到边际

#### 结果（`--fast` 并行竞技场，种子 120000 起，2400 种子 = 4800 局，补丁只挂单臂）

| 实验 | 局数 | 胜率 | p | 分叉率 |
| --- | ---: | ---: | ---: | ---: |
| `kill_expectimax`（斩杀期望：闪/防具 → 桃救 → 无懈 一起折算） | 4800 | **49.98%** | 0.977 | **0.9%** |

#### 连着两个负结果的共同形态

- `NEGATE_THRESHOLD` 45→30：分叉率 2.5%；
- `kill_expectimax`：分叉率 0.9%。

分叉率是「这个改动能改掉多少局的胜负」，先量它比先量胜率便宜得多（4800 局 7–8 分钟）。
两档都只有 1%–3%，意味着它们只碰到不到 5% 的对局——胜率读不出来是必然的，不是运气差。
对照：`value_prior` 的分叉率 25%，它才有资格谈胜率（结论也只是「翻得动但翻得不对」）。

#### 纪律（写进 roadmap）

> 单点改动的第一步是**分叉率**，不是胜率。分叉率 < 5% 直接丢，别花 4800 局去读一个必然跨 0 的数。

#### 所以该往哪走

单点精修（阈值、期望折算、评分小项）已经到边际：它们改不动足够多的对局。
按仓库自己的阶梯，剩下真正能量级变化的只有两条：
**P1 覆盖**（技能没接上 / 接了但目标选错，每修一个都是「本来零触发」的量级）与
**评估换代**（线性 → 非线性，需要新特征与新训练目标）。
优先 P1：`probe:general` 输出的「疑似未接入」清单本身就是修复队列，且每个修复都能配一条会变红的断言。

### 2026-12-11 F-382 规则旋钮先扫 `NEGATE_THRESHOLD`：4800 局 50.05%（分叉率 2.5%，等于没碰），并复核信念后验仍优于均匀

#### 无懈门槛扫描（`--fast` 并行竞技场，种子 100000 起，2400 种子 = 4800 局）

| 补丁 | 局数 | 胜率 | p | 分叉率 |
| --- | ---: | ---: | ---: | ---: |
| `NEGATE_THRESHOLD` 45 → 30 | 4800 | **50.05%** | 0.942 | **2.5%** |

分叉率只有 2.5%，说明这个门槛几乎翻不动胜负——无懈的出场频率本来就低，
把它放宽 15 分只改掉少数局。同口径下 `value_prior` 的分叉率是 25%。
换句话说：这类「低频牌的门槛」不是提升棋力的入口，扫它只是在消耗算力。

#### 顺带复核信念（`measure:belief`，种子 1000–1039，142 个快照 / 1564 个二元判断）

| 信念 | Brier（越小越准） |
| --- | ---: |
| 均匀先验（只看牌池密度） | 0.2104 |
| 后验（留牌倾向 × 花色 × 公开证据） | **0.1977** |

成对差 0.0125，95%CI 0.0062–0.0187（不含 0），0.5 处判定准确率 69.8%。
P4 这条是**确实在起作用**的，不是摆设；要继续提升棋力，应该往「决策用到的数」上补，
而不是再调低频门槛。

#### 一个基建事实

补丁能改的旋钮只有四类具名阈值（`PASS_SCORE` / `NEGATE_THRESHOLD` / `VALUE_TIE_WINDOW` /
`VALUE_SWAP_MARGIN`）加实验开关；`PLAN_BONUS`、各个评分常数、集火惩罚这些**没有补丁入口**，
要 A/B 只能先把改动用 `experimentOn(...)` 包起来，再用 `--swing` 套在单臂上。
这条决定了下一轮的工作方式：先写开关，再跑成对，而不是直接改常量。

### 2026-12-11 F-377 诊断：完整档的出牌搜索 15/15 与规则首选一致——真实对局的实际决策就是规则排序

#### 探针

`selfplay:review --from=95000 --count=1`（traces 开，`.batch/macro-diag`），读 `play.search`：

| 指标 | 数值 |
| --- | --- |
| 带搜索的出牌决策 | 15 |
| `baseAdmitted`（规则首选进了代表集） | 15 / 15 |
| `bestKey === baseKey`（搜索首选 == 规则首选） | **15 / 15** |
| margin（搜索首选对第二名的分差） | 最小 5，中位 39，最大 85 |

#### 结论

- 改写门槛 `MACRO_MARGIN = 8` 不是瓶颈：中位分差 39 早已过线，**是搜索自己就选了规则那一手**。
- 所以完整档里每条出牌决策的最终结果 = 规则排序的结果，搜索只花掉约 2 秒/决策做确认
  （此前的 2 局探针同样是 35 个决策 0 次改写）。
- 这条把「测量预算」的口径改回来了：**规则排序的改动可以用 `--fast` 成对 A/B 当代理**，
  因为完整档最终采纳的就是规则首选；反过来，`macro_pimc` 自身的改动（预算、代表选择、信念）
  不能用快档测，只能上完整档。
- 叶评估那条支线（`value_prior` / `value_guard`）测不到收益，原因也清楚了：
  它要改的正是「规则排序」，而它没有比规则排序更好的信息（P2 已证线性模型饱和）。

#### 下一步方向

提升规则排序的**信息量**（牌价值跟目标走、目标选择、距离/可达性、技能收益估计），
用 `--fast` 的并行竞技场做门槛（0.17 秒/局），定论后再抽查完整档的一致性。

### 2026-12-11 F-376 `value_guard`：把先验接到 `macro_pimc` 之后的复核，完整档 111 局 51.35%（p=0.78）→ 否

#### 动机（承接 F-375）

`value_prior` 在完整档是死代码（`else if` 链被 `macro_pimc` 挡住）。想让先验在真实对局里有用，
就得让它在「搜索没把握改写」时接手：`macro_pimc` 跑完 `swapped === false` → 交回先验复核。

#### 实现

- `local-ai-play-tail.ts`：把阶段 C 的先验逻辑抽成闭包 `applyValuePrior()`，两个入口共用同一份实现——
  搜索关时照旧独占（`else if value_prior`），搜索开时由新开关 `value_guard`（默认关）在
  `searchMeta !== null && !searchMeta.swapped` 之后调用。
- `ai-variant.ts` 的 `ExperimentName` 加 `value_guard`；`ai-experiment-graduation.ts` 的待删清单登记。
- 默认关，`check:selfplay:fast` 的 `hashAgg` 仍为 `984adfe6c30e3c76`（重构没有改变快速档行为）。

#### 参与度（完整档 2 局探针，`.batch/guard-probe`）

复核机会 26 次（`near ≥ 2` 且搜索未改写），实际推翻搜索选择 9 次——约每局 13 次机会、4.5 次推翻，
先验第一次在真实对局里动了决策（此前命中 0）。

#### 成对 A/B（完整档、对调座位、同种子）

| 批次 | 种子 | 局数 | 胜–负 | 胜率 |
| --- | --- | --- | --- | --- |
| 初筛 | 93000–93007 | 16 | 10–6 | 62.5% |
| 扩样 p0 | 94000–94007 | 16 | 9–7 | 56.3% |
| 扩样 p1 | 94008–94015 | 16 | 7–8 | 46.7% |
| 扩样 p2 | 94016–94023 | 16 | 6–10 | 37.5% |
| 扩样 p3 | 94024–94031 | 16 | 9–7 | 56.3% |
| 扩样 p4 | 94032–94039 | 16 | 8–8 | 50.0% |
| 扩样 p5 | 94040–94047 | 16 | 8–8 | 50.0% |
| **合并** | | **111** | **57–54** | **51.35%（p=0.7758，Elo +9.4）** |

- 各分片在 37.5%～62.5% 之间摆动、方向不一致，合并后落回 50% 附近：推翻的那些决策**是掷硬币**，
  `value_guard` 判 REJECT，默认保持关。
- 分叉率很高（初筛 25%、p2 到 50%），说明这个开关确实翻得动胜负，问题不是「没参与」而是「参与得不对」。

#### 成本结论（比结论本身更值得记）

完整档单局约 2 分钟，6 进程并行下 96 局约 40 分钟。要检出 53% 这种量级的效应需要上千局
（≈6 小时），而线性叶评估在 P2 就已经饱和。**这类改动不能直接在完整档上做 A/B 定论**，
应先做决策层面的筛选（推翻率、推翻成什么、与搜索选择的一致性），只在筛出高置信分歧时才上胜率。

#### 环境事故

扩样跑到一半机器离线，`p2` 分片未产出；恢复后核对 `.batch/swing-guard-scale/p{0..5}/swing.json`
确认 p0/p1/p3/p4/p5 各 16 局完整，p2 用 `SGS_BUNDLE_SUFFIX=g2` 重跑补齐（补跑而非重放）。
另：`Start-Process` 里用 `*>` 重定向会得到 0 字节日志，改用 `> file 2>&1`。

### 2026-12-11 F-375 口径修正：`value_prior` 在完整搜索档是不可达分支（P6 的增益只在 `--fast` 有效）

#### 现象

拿完整搜索档测「出货先验对真实对局有没有影响」，同种子单局跑默认与「补丁关 `value_prior`」两遍：
决策 35、评估 3100、采样 1470 完全相同，平均 2318ms vs 2324ms，`value_prior` 命中 **0** 次。

#### 根因

`local-ai-play-tail.ts` 的三条改写机制是一条互斥的 `else if` 链：

```
if (macro_pimc) { ... }            // 默认 true
else if (play_rollout) { ... }
else if (value_prior) { ... }      // 只有前两条都关时才会走到
```

完整搜索档 `macro_pimc` 是开的，所以 `value_prior` 分支永远不会执行。
`--fast` 的 FAST_OFF 把 `macro_pimc` / `play_rollout` / `value_prior` 一起关，
只有补丁显式写 `value_prior: true` 时才由第三个分支接手——竞技场里测到的 52.84%
正是这个唯一会走到的配置。

#### 影响

- F-363 / F-364 的结论（窗口 80、重拟合权重）**只对 `--fast` 成立**，真实对局行为未变。
- 之前以为「完整档搜索覆盖了先验的判断」，这个解释是错的：先验根本没跑。
- 想提升真实棋力，要么改 `macro_pimc` 这条线，要么把叶评估接进 `macro_pimc` 的最终裁决
  （主线代表选完之后再用 `valueOf` + 动作特征做一次校准/覆盖），不能继续在权重与窗口上加码。

#### 验证

- 单局对照的两份 summary：`.batch/cost-vp-on/summary.txt`、`.batch/cost-vp-off/summary.txt`，
  `experimentFires` 都没有 `value_prior`，`macro_pimc` 的搜索统计两遍一致。
- 顺带否掉的一档：`VALUE_FEATURES` 新增 `discard_pressure_gap` / `weakest_hp_gap` / `armor_gap`
  后 400 局重拟合，留出集 log-loss 0.5083 → 0.5152（改善 −1.78%，CI 跨 0），
  按 `value:promote` 口径判 REJECT，三维权重保持 0（不影响行为）。

### 2026-12-11 F-364 窗口扫描：80 对 40 是 52.84%（4796 局，p≈8.6e-5，Elo +19.7），20/160 都不如 40，默认改 80

#### 扫描口径

同一基线、每档 2400 局（1200 种子）、候选只挂处理组；`value_prior` 用补丁显式打开。
注意快速档本身把 `value_prior` 关在两个阵营上，所以**「对照组」永远是「关」**——
想测「A 配置 vs B 配置」只能在处理组写 B、让对照留在关，不能反过来。

| 窗口 | 局数 | 胜率 | p | 分叉率 | 相对默认 40 |
| --- | --- | --- | --- | --- | --- |
| 20 | 2400 | 50.85% | 0.403 | 17.1% | 更差（不显著） |
| 40 | 5595（三批，F-363） | 51.73% | 0.010 | ~25% | 基准 |
| **80** | 2400 + 2400 | **52.84%（合并）** | **8.6e-5** | 27.9% / 28.3% | **更好** |
| 160 | 2400 | 50.96% | 0.347 | 27.9% | 回到基准 |

- 80 的两批：种子 50000+ 53.48%（p=6.5e-4）、种子 80000+ 52.17%（p=0.034），方向一致。
- 160 不涨的解释：候选数受 `VALUE_MAX_CANDIDATES = 3` 限制，窗口再大只是把「分差很大的候选」
  也拉进比较，噪声上升而信息不增加。

#### 改动

`ai-sim.ts` 的 `VALUE_TIE_WINDOW` 与 `ai-variant.ts` 的 `THRESHOLD_DEFAULTS.VALUE_TIE_WINDOW`
由 40 改为 **80**（两处必须一致，`_audit-checks.ts` 有断言）。

#### 一条被否掉的对照（记下来，省得再踩）

想用「处理组 `value_prior: false`」去测「新默认 vs 旧默认」，跑出来是 **50.0% / 分叉率 0**——
因为快速档本来就把 `value_prior` 关在两侧，这个补丁等于什么都没做。
以后要测「出货配置对旧配置」，只能把新配置写进补丁、让对照停在关。

### 2026-12-11 F-363 出货：重拟合权重 + `value_prior` 默认开 + 窗口 6→40（5595 局 51.73%，p≈0.010，Elo +12）

#### 增益归因（同一批 4000 局量级，两套补丁对打同一基线）

| 配置 | 局数 | 胜率 | p | 分叉率 | 结论 |
| --- | --- | --- | --- | --- | --- |
| `value_prior` 开 + 窗口 40 + **重拟合权重** | 5595（三批：800 / 2400 / 2400） | **51.73%** | **≈0.010** | 25.0% / 25.8% / 25.3% | 显著更强，Elo +12.0 |
| `value_prior` 开 + 窗口 40 + **旧权重** | 2399 | **49.90%** | 0.919 | 21.4% | 开关本身没有增益 |
| 只换权重（两侧都开窗口 60 的测量条件，F-361） | 1998 | 52.80% | 0.0122 | 23.7% / 26.1% | 权重是活性成分 |

**结论：增益来自权重，窗口只是让它有发言权。** 单开开关是 0，单换权重在默认配置下没机会说话
（窗口 6 只有约 0.3 次命中/局）。

#### 改动位置

- `src/engine/ai-value.ts`：`VALUE_WEIGHTS` 换成 1200 局重拟合值
  （bias −0.1172 / alive 2.7265 / hp 0.5959 / commander_hp 0 / hand 1.6404 / equip 1.2894 /
  tempo −0.1927 / hp_ratio 2.5518 / deck 0.0788）。
- `src/engine/ai-sim.ts`：`VALUE_TIE_WINDOW` 6 → 40；`src/engine/ai-variant.ts` 的
  `THRESHOLD_DEFAULTS.VALUE_TIE_WINDOW` 同步（两边必须一致，`_audit-checks.ts` 有断言守着）。
- `src/engine/local-ai-play-tail.ts`：`experimentOn(aiFaction, 'value_prior', true)`——默认开。

#### 断言与回归

- `_checks-ai-b.ts`「[价值先验]」5 条在**新权重下仍全绿**：`commander_hp_diff` 被拟合成 0，
  但「主帅掉血压低胜率」由 `hp_ratio_diff`（2.5518）hold 住，守护断言没有被迫放松。
- 同一文件里「叶评估权重默认不参与出牌」改成「默认参与（value_prior 默认开）」，并在注释里写明
  快速档用显式 `false` 的补丁关掉它。
- `_audit-checks.ts` 全通过（含 `THRESHOLD_DEFAULTS` 与 `ai-sim` 常量一致性）。
- 快速档口径不受影响：`check:selfplay:fast` 在我三处改动前后都是 `hashAgg=1253c5166b12435e`。
  （用「逐项临时回退再跑」验证过：权重、窗口、默认开关**各自都不改变**这个指纹；
  它与 F-354 记的 `d14673ccb2cb8747` 的差异来自并行会话的其它改动，不是这三处。）

#### 代价

`value_prior` 会给每个出牌决策加一次采样世界评估；快档实测约 1.0 秒/局（6 片并行时），
完整搜索档本来单局数十秒，增量可忽略。

### 2026-12-11 F-362 竞技场 `--jobs` 并行：800 局 140 秒（0.17 秒/局），合并与单进程逐位一致

#### 动机

上一轮 `value_prior` 开宽窗口的出货 A/B 单进程 **8.3 秒/局**，800 局要 107 分钟——「要不要进默认值」
这种问题根本问不起。种子互不相关、子进程之间没有共享状态，切片并行是最直接的办法。

#### 改动位置

- `checks/engine/arena-stats.ts`（新）：`twoSidedP` / `wilson` / `eloOf` 与 `mergeSwingRows` 的唯一实现，
  单进程（`_audit.ts`）与并行（`_arena-parallel.ts`）共用；`_audit.ts` 里的四份本地副本删掉改成 import。
- `checks/engine/_arena-parallel.ts`（新）：按种子切片起 N 个子进程，各自写 `part-i/swing.json`，
  再按**种子**重算分叉率与命中计数后合并；历史流水只记一条（子进程的记录写进各自的 part 目录）。
- `scripts/run-engine-checks.mjs`：bundle 缓存路径支持 `SGS_BUNDLE_SUFFIX`。

#### 踩到的坑：并发写同一个 bundle

第一次并行直接崩，报 `SyntaxError: Invalid or unexpected token`，`node_modules/.cache/_audit.cjs` 停在一行中间：
两个 esbuild 同时在写**同一个** outfile。现在并行子进程各带自己的后缀（`.cache/_audit-p0.cjs`），
普通单跑仍共用缓存。症状很像「源码坏了」，实际与源码无关。

#### 等价性与断言

- 空补丁、8 种子实测：单进程 `8胜8负 / 50.0% / 分叉率 0/8`；`--jobs=2` 合并后**完全相同**。
- `_audit-checks.ts` 新增「[并行合并]」4 条：胜负平可加、命中计数可加、分叉率按种子重算（切片不跨种子）、
  步数与失败数可加。

#### 吞吐

| 配置 | 局数 | 耗时 | 折算 |
| --- | --- | --- | --- |
| 单进程（`value_prior` 窗口 40） | 800 | ~110 分钟（按 8.3 秒/局估） | 8.3 秒/局 |
| `--jobs=4` | 800 | **140 秒** | **0.17 秒/局** |

同一批 400 种子的出货 A/B 因此第一次真正跑完：**52.5%（420胜380负），分叉率 25.0%，Elo +17，p=0.157**。

### 2026-12-11 F-361 重拟合权重过守门：两批 1998 局合并 52.80%（CI 50.6–55.0，p=0.0122，Elo +19.5），分叉率 23.7%/26.1%

#### 两批独立样本（候选只挂处理组，两侧同补丁、`VALUE_TIE_WINDOW=60`）

| 批次 | 种子 | 局数 | 胜-负-平 | 胜率 | p | 分叉率 | Elo |
| --- | --- | --- | --- | --- | --- | --- | --- |
| A | 1000–1299 | 600 | 309-291-0 | 51.5% | 0.462 | 23.7% | +10.4 |
| B | 5000–5699 | 1400 | 746-652-2 | 53.4% | 0.0119 | 26.1% | +23.4 |
| **合并** | — | **1998** | **1055-943-4** | **52.80%**（95%CI 50.6～55.0） | **0.0122** | — | **+19.5** |

- 两批种子都与训练用的 2000–3199 不重叠，属样本外。
- 分叉率 24%～26%，说明这次改动**真的在改变决策**；同一套流程下把权重故意劣化只有 48.3% / 6.7%，
  阳性与阴性对照都成立。
- 结论：`_value-promote` 的判定为 **PASS**——这是本仓库第一次有「权重回灌」拿到显著的在线读数。

#### 但离「改默认值」还差一步

上面的读数是在 `VALUE_TIE_WINDOW=60`、两侧都开 `value_prior` 的**测量条件**下取得的；
默认配置是 `value_prior` 关、窗口 6（约 0.3 次命中/局），此时换权重对默认对局**没有任何影响**。
所以「权重变强」与「出货配置变强」是两件事，后者要整体 A/B：
`--patch` 只给处理组开 `value_prior` + 窗口 40，对照组是现行默认。

**这项 A/B 没跑完，原因是吞吐**：窗口 40 + 采样世界让单局从 1.3 秒涨到 **8.3 秒**
（400 种子 = 800 局 ≈ 107 分钟，实测 5 分钟只走完 18 个种子）。已经停掉，不留半截结论。
再跑的话建议先减规模：`--games=150`（300 局，约 40 分钟）只能分辨 ≥6pp 的差异，
要判 +2pp 量级得配 `--jobs` 并行或换更便宜的分支。**在它出来之前不改任何默认值。**

#### 验证

见 F-360 的验证（同一套脚本与断言）；本条的候选权重仍是 `.batch/weights-fit-1200.json`。

### 2026-12-11 F-360 1200 局把 P2 的假负翻案：12 维重拟合 holdout +9.26%（CI 6.8–12.5），在线 600 局 51.5% / 分叉率 23.7%

#### 离线（第一段守门，种子 2000–3199，切分 601 / 599 局）

| 候选 | holdout log-loss | 相对改善 | 95%CI | 判定 |
| --- | --- | --- | --- | --- |
| 12 维重拟合 | 0.5705 → 0.5177 | **+9.26%** | 6.80% ～ 12.48% | PASS |
| Platt（温度 1.08 / 截距 −0.38） | 0.5705 → 0.5597 | +2.58% | 0.60% ～ 4.69% | PASS |

**P2 的「重拟合不涨（holdout 0.5027→0.5039）」是测量分辨率不足造成的假负**：切分与胜负相关（F-358）
叠加 40 局无区间（F-359），两个都修掉、铺到 1200 局之后，重拟合在留出集上确实明显更好。
重拟合候选权重见 `.batch/weights-fit-1200.json`（bias −0.117 / hp_diff 0.596 / hand_diff 1.640 /
equip_diff 1.289 / low_hp_diff 2.552 …）。

#### 在线（第二段：`--same-patch` + `VALUE_TIE_WINDOW=60`，候选只挂处理组）

- 300 种子（600 局，种子 1000+）：**51.5%（309胜291负），分叉率 23.7%，Elo +10.4，p=0.46**。
  对照组的故意劣化权重是 48.3% / 分叉率 6.7%——说明这次的改动**真的在改变决策**（23.7% 的种子翻盘），
  方向为正，只是 600 局还压不到显著（95%CI 49.5%～53.5%）。
- 结论：叶评估权重的收益**先体现在离线指标上**（+9.26%），在线要么靠更大样本（约 2000 局起）
  才能确认 +1.5pp 量级，要么先提高 `value_prior` 的参与度（默认窗口 6 只有约 0.3 次/局）。

#### 改动位置

- `_value-calibrate.ts`：`--platt`（温度+截距重标定，可 `--emit`）、`--weights`（验收已有候选）、
  `--emit-fitted`（导出重拟合权重）、按局配对自助 CI。
- `_value-promote.ts`：第一段默认 `--calibrate-games=1200`（40 局会让结论反号），
  `--skip-calibrate` 复用已有结论直达 A/B，`--same-patch` 保证两侧差别只剩权重。

#### 验证

- `_audit-checks.ts`：「[价值样本切分]」3 条 ok；其余审计断言全通过。
- `_checks-ai-b.ts`：「[叶评估权重槽]」10 条 ok。
- `npm run check -- doc-links` / `loop` 全通过。

### 2026-12-11 F-358 价值校准的 train/holdout 切分与胜负相关：奇偶切分把基准率搬到对面，重拟合被判成 −41.9%

#### 现象

`_value-calibrate` 按「种子奇偶」切 train / holdout。40 局（种子 2000–2039）实测：

```text
样本：train 478 / holdout 437
暖方胜率：train 33.3% / holdout 63.4%（游戏数 20 / 20）
```

30pp 的基准率差。快照标签是「**这一局**暖方是否赢」，同一局的所有快照共享一个标签——
有效样本量等于**局数**，不是快照数。切分一旦与胜负相关，拟合先去追「暖方大概会输」，
到 holdout 上整片翻车：重拟合 −41.9%、Platt 重标定 −21.1%，全是假的负结论。

#### 改动位置

- [value-fit.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/checks/engine/value-fit.ts) 新增
  `splitByGame()`：按**局**分组，再在「暖胜 / 冷胜」两桶里按种子排序交替分配。
- `_value-calibrate.ts` 改用它；同时打印两侧的暖方胜率与**局数**（不再只报快照数）。
- `_audit-checks.ts` 新增「[价值样本切分]」3 条断言：两侧都有胜有负、两侧基准率差 <0.15、
  同一局的所有快照只落在一侧（用「奇偶完全等于胜负」的合成样本，旧实现必红）。

#### 结果（同一批 40 局，只换切分）

| | 旧切分（奇偶） | 新切分（按局分层） |
| --- | --- | --- |
| 两侧暖方胜率 | 33.3% / 63.4% | 48.4% / 46.7% |
| 重拟合 holdout | −41.9% | **−0.38%** |
| Platt 重标定 holdout | −21.1% | **+3.75%** |

**结论没变、但理由变了**：12 维方向重拟合确实不涨（−0.38%，与 P2 的负结论一致），
而「刻度错了」这条假设第一次有了正面读数（+3.75%）——只是这个读数还没有区间支撑，见下条。

### 2026-12-11 F-359 校准判定必须带「按局配对自助」区间：40 局能让同一份候选反号，120 局仍有 ±8pp

#### 现象

把 F-358 修好的 Platt 候选（温度 1.325 / 截距 −0.57）拿去做两次独立采样：

- 40 局（种子 2000+）：候选 holdout 0.5394 → 0.5192，**+3.75%**
- 同候选由 `_value-promote` 再跑一次 40 局：0.5313，**−3.33%**

同一份权重、同一套流程，结论反号。原因是**局与局之间损失方差极大**（一局里 30 张快照
共享一个标签，错一局就贡献几十条错样本），40 局的相对改善标准误就在 ±4% 量级。

#### 改动位置

`_value-calibrate.ts` 新增 `pairedGainByGame()`：按**局**做 400 次配对自助（固定伪随机种子，
结果可复现），给出相对改善的 95% 区间；`--platt` 与 `--weights` 的验收都改成
「改善 ≥2% 且**区间不跨 0**」才算 `PASS`。

#### 分辨率实测

| 局数 | Platt 相对改善 | 95%CI | 判定 |
| --- | --- | --- | --- |
| 40 | +3.75% | —（当时无区间） | 假 PASS |
| 120 | +1.53% | −7.2% ～ +8.9% | REJECT（跨 0） |

CI 宽度按 1/√局数 收缩：要压到 ±3pp 约需 **1200 局**（快档 0.6 秒/局，约 12 分钟）。
这条和「分叉率 <5% 不铺样本」并列，写进 `docs/design/ai-strength-roadmap.md` 的测量纪律。

### 2026-12-11 F-357 P6 回灌守门：叶评估权重先过「留出集对数损失」，再过成对 A/B；权重槽按阵营分开挂

#### 为什么要有这一条

`_value-train` / `_value-calibrate` 只把候选权重**打印**出来，人再手工粘回 `ai-value.ts`。
粘回去的过程没有任何检查——训练跑偏的权重和真变强的权重长得一模一样，全靠人眼。
本条补的是闭环最后一段：**候选权重必须先在同一批种子上证明自己，才允许替换默认值**。

#### 改动位置

- `client/src/engine/ai-value.ts`：新增按阵营的候选权重槽 `setCandidateValueWeights(faction, weights|null)`
  （维度不符返回 `false`、不生效）与 `valueWeightsFor(faction)`；`valueOf` / `valueLogit` 的 `weights`
  默认参数改为 `valueWeightsFor(faction)`。没人挂载时两槽为 `null`，读数与改动前逐位一致。
- `client/checks/engine/_audit.ts`：新增 `--value-weights=<file>`（读 12 维数组，或 `_value-train` 的
  `{ weights: [...] }`）、`--same-patch`（两侧装同一份补丁，处理组与对照组的差别只剩候选权重）、
  每臂只给「跑补丁那一方」挂候选权重、另一方清空；历史流水照旧记 `divergence`。
- `client/checks/engine/_value-promote.ts`（新文件，`npm run value:promote`）：守门脚本本身。
  默认在 `value_prior` 开、`VALUE_TIE_WINDOW=60` 的条件下跑竞技场；先算**分叉率**，再算胜率与 p。
  判定只有三种：`PASS`（胜率 > 50% 且 p < 0.05）/ `REJECT` / `INCONCLUSIVE`（分叉率 < 5%，读不出来）。

#### 为什么必须 `--same-patch`

叶评估权重只在 `value_prior` 打开、且候选分差落在窗口内时才说话，而 `value_prior` 与
`VALUE_TIE_WINDOW` 都是**按阵营装**的。若照常「单侧补丁 + 单侧权重」，测出来的其实是
「value_prior 开 vs 关」，权重好坏被开关盖住。identity 对照实测：**同一套权重**两侧对比得到
52.5%、分叉率 20.0%（应为 50% / 0%），正是这个混叠。加 `--same-patch` 后同一对照回到
**50.0%、分叉率 0.0%**，而 `value_prior` 命中从 31 次涨到 584 次（40 种子，约 7 次/局）。

#### 断言（加实现前必红）

`client/checks/engine/_checks-ai-b.ts` 新增「[叶评估权重槽]」10 条：默认两阵营都读现行权重、
未指定阵营回落、挂载成功、**只改被挂的一方**、被挂方读数变化、另一方读数逐位不变、
维度不符被拒绝且不生效、清空后回到现行权重、`value_prior` 默认关。
（未挂载时 `valueOf` 逐位不变，是「默认行为不变」这条前提的守卫。）

#### 测量

- 分叉率决定要不要铺样本（沿用 F-354 的纪律）：候选权重与现行**逐位相同**时 40 种子两臂
  完全同步（0.0%），说明挂载管道本身没有偏置。
- 故意劣化对照（把 `hp_diff` 权重清零、`low_hp_diff` 由 3.3427 降到 0.05）60 种子：
  **48.3%（58胜62负，p=0.715），分叉率 6.7%**——权重确实改变了决策（`value_prior` 命中 778 次），
  但只有 4 个种子翻盘。**结论：胜负口径对叶评估权重几乎没有分辨力**，守门必须以留出集
  对数损失为主判据，胜负 A/B 只作确认。
- 留出集口径的吞吐：`_value-calibrate --games 40 --fast` **24 秒**出结论
  （holdout 437 条，常数基线 0.8458 / 现权重 0.5551 / 重拟合 0.7877，相对变化 −41.9% → 保持现值），
  比 60 种子竞技场（约 2 分钟）更便宜且更敏感。

#### 结论

守门流程定为两段：**先 `_value-calibrate` 的 holdout 对数损失（≥2% 改善才算过），再 ≥300 种子成对 A/B 确认**；
`PASS` 才允许改 `VALUE_WEIGHTS` 并回填本条台账。当前没有候选通过——这与 P2 的负结论一致：
12 维线性模型的**状态**价值能拟合，但没有证据表明换个权重能让它下得更好。

#### 验证

- `npx tsc --noEmit` 无新增错误（仓库里 `_checks-shan18.ts` 等 300 个文件的并行改动另有红，非本条）。
- `node scripts/run-engine-checks.mjs checks/engine/_checks-ai-b.ts`：「[叶评估权重槽]」10 条全 `ok`；
  同文件另有 5 条 `孤城` / `周旋` 的 `FAIL` 属并行会话的技能改动（HEAD 里已存在这些断言）。

### 2026-12-11 F-356 「过牌」口径修正：牌的效果（铁索连环重铸）不计，技能挑出的未知牌（观星）计入（P2，已修复）

#### 文本依据

- 作者口径：「铁索连环的重铸不计入过牌，技能的重铸计入过牌。总体思路是，因武将个人能力而过手的未知牌
  算入过牌。观星同样是过牌。」

#### 修复前现象

- 【铁索连环】重铸摸的那一张被计成过牌（它只是牌自己的效果，与武将能力无关）；
- 【观星】挑出来置顶、随后在摸牌阶段摸到的两张**不计**过牌——因为摸牌阶段会把前两张一律标成「保底」，
  把技能挑牌的事实覆盖掉了。于是诸葛亮这种最典型的过牌武将，结算页过牌数偏低。

#### 根因

1. `card-use.ts` 的铁索连环重铸分支 `drawCards(state, 1)` 没有标 `cause: 'card'`，被当成普通牌堆摸牌；
2. `combat-stats.ts` 的 `noteDeckDraws` 是「覆盖写」，摸牌阶段给前两张打 `base: true` 时会把
   `skill: true` 冲掉；`claimDeckDraws` 也只有 `base / cause==='card'` 两种排除口径，没有「技能挑出」这一档。

#### 改动

- `combat-stats.ts`：`DeckDrawInfo` 增加 `skill?: boolean`；`noteDeckDraws` 改为**合并写**（`{...prev, ...info}`），
  保底标记不再抹掉技能标记；`claimDeckDraws` 改成「`skill` 优先计入，否则 `base`/`cause==='card'` 排除」。
- `card-use.ts`：铁索连环重铸摸的牌标 `{ cause: 'card' }`。技能侧的重铸（弘雅、沉雅、整兵等）本来就走
  普通 `drawCards`，不带标记，继续计入过牌——两条口径由此分开。
- `respond-simple.ts`：观星（含界诸葛亮结束阶段的第二次观星）与恂恂，把「置顶的那几张」标 `{ skill: true }`；
  同属「观看牌堆顶并挑走」的称象、罪论也补上 `noteDeckDraws`，按过牌计。卜算（洞烛先机）仍按牌的效果排除。
- `GameOverPage.tsx`：结算页「过牌」的悬停说明同步成新口径。

#### 验证

- `_checks-engine-rules.ts` 新增两条：「铁索连环的重铸不计入过牌」（真实走 `handleUseCard` 重铸，
  `selfDraws` 保持 0）、「观星挑出来的牌计入过牌」（真实走 `SKILL_GUANXING_ARRANGE`，两张置顶、
  其余置底，随后摸牌阶段摸到 2 张 → `selfDraws === 2`）。
- `skills-`（15 片）全部通过；`tsc` 仅剩既存 `_checks-shan18.ts` / `_probe-*.ts` 报错。
- `engine-rules` 本片另有一项「修备：孤城先询问拼点目标」为红——已用「删掉本批断言再跑」验证过，
  与本批改动无关（并行线改动所致）。


### 2026-12-11 F-376 【龙胆】出【闪】时没有入口：手牌里的【杀】能当【闪】，界面上看不出来（P2，已修复）

#### 文本依据

- 【龙胆】（赵云 / SP赵云 / 界赵云）："你可将【杀】当【闪】使用或打出，也可将【闪】当【杀】使用或打出。"

#### 修复前现象

- 作者实测：SP赵云被【杀】时，手里明明有【杀】可以当【闪】，界面上没有任何提示；
  玩家只能靠"记得点一张【杀】也算过"去试，选错了还会被引擎拒绝，读起来像"这张牌打不出去"。

#### 根因

- 引擎其实早就认这张牌（`dodge-response.ts` 的 `isCardUsableAsDodge` 对持龙胆者放行【杀】），
  但界面侧没有对应入口：出【闪】面板只列八卦阵 / 活墨 / 玄注这类"视为使用【闪】"的技能按钮，
  龙胆的转化没有按钮，于是"选中一张【杀】"和"打不出【闪】"在视觉上完全一样。
- 日志统一写「出了【闪】」，即使这张是【杀】转的，也看不出龙胆发动没发动。

#### 改动

- `pages/game/dock/respond/respond-fallback.tsx`：DODGE / AOE_DODGE 面板新增「龙胆（【杀】当【闪】）」按钮，
  仅在应答者持龙胆（含临时获得）**且**手牌里确有【杀】时出现；点它就用已选中的那张【杀】，
  没选中则用手牌里最靠前的一张应答。
- `pages/GamePage.css`：新增 `btn-convert-hint` 呼吸光（`@keyframes convertHint`，缓慢明暗），
  并遵守 `prefers-reduced-motion`。
- `game-actions/dodge-response.ts`：非【闪】牌被当【闪】打出时，持龙胆者记
  「发动【龙胆】，将♠7杀当【闪】打出」，与龙魂那条并列。

#### 验证

- `_checks-engine-rules.ts` 新增三条：持龙胆者用【杀】应答 DODGE 成功、手牌减少且日志含「发动【龙胆】」；
  无龙胆者用【杀】应答被拒（`此牌不能当【闪】使用`）；界面守卫——`respond-fallback.tsx` 必须同时出现
  `btn-convert-hint`、`zhaoyun_longdan`、`BasicCardName.ATTACK`，删掉按钮即红。
- `engine-rules` 整片通过；`tsc` 仅剩既存 `_checks-shan18.ts` / `_probe-*.ts` 报错。


### 2026-12-11 F-377 【龙胆】反方向补齐：决斗 / 南蛮里【闪】当【杀】也要有可点按钮（P2，已修复）

#### 文本依据

- 【龙胆】的另一半："也可将【闪】当【杀】使用或打出。"

#### 修复前现象

- F-376 只补了"被【杀】时要【闪】"那一侧；进入决斗（或南蛮入侵）需要出【杀】时，手里只有【闪】的赵云
  依旧没有任何提示，只能自己猜"这张【闪】能不能顶上去"。

#### 根因

- 与 F-376 同源：引擎 `isCardUsableAsAttack` 早已对持龙胆者放行【闪】（决斗 `duel-response.ts`、
  南蛮 `respond.ts` 的 AOE_ATTACK 分支都用它），但界面只有"视为使用【杀】"的技能按钮
  （卫境 / 娴婉 / 玄注 / 领戍 / 镇御），没有龙胆转化入口。
- 日志同样写死「在决斗中出了【杀】」「出【杀】抵挡南蛮入侵」，看不出是【闪】转的。

#### 改动

- `pages/game/dock/respond/respond-fallback.tsx`：ATTACK_DUEL / AOE_ATTACK 面板新增
  「龙胆（【闪】当【杀】）」按钮，条件、呼吸光、取牌顺序与出闪那一侧一致（已选优先，否则手牌里最靠前的一张【闪】）。
- `game-actions/duel-response.ts`：非【杀】牌被当【杀】打出时记「发动【龙胆】，将♥2闪当【杀】打出」。
- `game-actions/respond.ts`（南蛮 AOE_ATTACK 分支）：同上，日志区分龙胆转化与真出【杀】。

#### 验证

- `_checks-engine-rules.ts` 新增两条：决斗中持龙胆者用【闪】应答成功、手牌减少且日志含「发动【龙胆】」；
  界面守卫——`respond-fallback.tsx` 必须同时出现「龙胆（【闪】当【杀】）」与 `BasicCardName.DODGE`。
- `engine-rules` 整片通过；`tsc` 仅剩既存 `_checks-shan18.ts` / `_probe-*.ts` 报错。


### 2026-12-11 F-378 冲阵晚于目标出【闪】：龙胆当【杀】后应先把冲阵结完再问【闪】（P2，已修复）

#### 文本依据

- 【冲阵】（SP赵云）："当你发动『龙胆』使用或打出一张手牌时，你可以获得对方的一张手牌或对对方造成1点伤害。"
- 作者口径：以【闪】当【杀】使用时，冲阵先结算，然后才询问对方是否出【闪】。

#### 修复前现象

- SP赵云用【闪】当【杀】后，界面先弹出对方"是否出【闪】"，冲阵的拿牌 / 伤害询问被压到后面；
  顺序反了，读起来像是"这张【杀】结算完才想起冲阵"。

#### 根因

- `card-play.ts` 的【杀】声明阶段先用 `triggerChongzhen` **push** 进队（第 1420 行附近），
  随后目标响应【杀】的 DODGE 询问是 **unshift** 进队的（约 1744 / 2264 行）。
  unshift 把刚 push 的冲阵顶到第二位，于是"出【闪】"先被问到。

#### 改动

- `game-actions/card-play.ts`：两处 DODGE 入队之后，把本回合攻击者的
  `zhaoyun_sp_chongzhen` 询问（`targetGeneralIndex === attackerIdx`）从队列里 splice 出来再 unshift 回队首，
  与同文件里「天命排在出【闪】之前」的写法一致。
- 冲阵本身实现（`skill-core.ts` 的 `triggerChongzhen`）没动，别的触发点（被杀/决斗/南蛮响应内的龙胆）顺序不变。

#### 验证

- `_checks-skills-2.ts` 新增两条：「冲阵排在目标出【闪】之前」（队列第 0 项是
  `skill_activate_confirm/zhaoyun_sp_chongzhen`，且队列里仍有 `dodge`）、
  「冲阵结算后接着询问目标出【闪】」（选「获得一张手牌」后队首变回 dodge，说明这次【杀】没被丢掉）。
  修复前第一条必红（队首是 dodge）。
- `skills-2` 通过；`engine-rules` 通过；`tsc` 仅剩既存 `_checks-shan18.ts` / `_probe-*.ts` 报错。
- 同批 `skills-` 全量里 `_checks-skills-4.ts` 的「崇信：目标需重铸一张 / 重铸后摸回一张」为红，
  与本批无关（该检查文件与羊祜相关实现正被并行工作改写，队列为空说明技能没入队）。


- 背景：痛点 2 里「选将」是唯一还没有尺子的维度——`DraftTrace` 记了候选与选中，但只有总分，
  归因不了「这个选择是被武将强度、位置价值还是抢人步决定的」。没有拆解时，改评分常数只能靠感觉。
- 改动（行为中性，不改任何决策）：
  1) `local-ai-play.ts` 的 `DraftTrace` 加可选 `pickParts`（每候选 7 项拆解，用 `Record<string, number>`
     避免与 `ai-draft` 成环）；
  2) `ai-draft.ts` 抓将循环里把 `draftScore` 的 6 项与后加的 `rivalStep` 一并写进 trace；
  3) 新增 `checks/engine/_draft-audit.ts` 与 `npm run draft:audit`，只跑到布阵结束、不进对局；
  4) 文档 `docs/design/test-draft-audit.md`；`docs/README.md` 索引。
- 断言：`_checks-ai.ts`「抓将 trace 记了评分拆解，且选中项必有拆解」——拆解条数 = 候选条数，
  且 `chosenId` 必然在其中。**反向验证**：把 `pickParts` 传 `undefined`，断言立刻红。
- 首轮读数（20 局 / 300 个 pick 决策，种子 2000–2019，brawl）：
  - 选中 = 总分最高 300/300；第一/第二名分差中位数 3.0；**`<1` 分 52 个（17%）**；
  - 单项翻转率：`base` **61%**（量级 58）、`composition` 20%、`position` 18%、`counter` 7%、
    `denial` 1%、`synergy` **0%**、`rivalStep` 0%；
  - `synergy` / `denial` 的**非零占比 0%**——`SYNERGY` 配合表只收录经典池武将，brawl 池一条都没有，
    这两项在乱斗里等于没接线；
  - 标签口径后悔值：中位 **−5.3**（AI 阵容的标签分反而高于「每抓按标签贪心」），6 套里只有 1 套落后 19.6。
- 结论：**「选将差」目前不是数据支持的结论**——在「选谁」这一层，现有 `base` 评分在标签口径下不劣于
  标签贪心。真正的缺口是配合/拆人两项恒为 0（信息零覆盖），以及 17% 的决策分差 <1（评分无区分度、
  整局 A/B 测不动）。
- 未做：补 `SYNERGY` 表到 brawl 池（需人工判断，不自动生成）；提高评分区分度；用「对手拿走该将后
  对手阵容 `teamValue` 提升」替代手写 denial 表（结构性改动，需成对 A/B 才能定）。

### 2026-12-11 F-326 三池 52 行按本体重估、补齐 5 名闪将，四池并集接入标签层

- 依据：`docs/design/data-position-score.md` §2 的十维基准（R/A/O/C/S/K/Q/G/D/X，0–10，O/S/K 可负）。
- 修复前现象：表里「2013 经典 / 平衡 / 平衡扩展」三池独有的 52 行，50 行向量与某个同源变体**完全相同**
  ——标刘备 == 界刘备、标张飞 == 界张飞、标大乔 == 谋大乔、标马超 == SP 马超；只有郭嘉、夏侯惇是独立值。
  同时 `npm run tags:gen` 硬失败：`dengai_shan wangjun_shan zhugedan_shan zhenji_shan guozhao_shan` 五行缺失。
- 只读探针：表 427 id / 四池并集 432 / 三池独有 52 / 同向量组 50 组涉及 104 行。
- 改动：
  1) 46 名三池武将按本体技能文本重估（保留郭嘉、夏侯惇的独立值；黄月英、诸葛亮、孙乾、凌统复核后与变体一致，不动）；
  2) 补 5 名闪将行（429–433），向量按其独立技能推导：闪邓艾 (0,3,6,7,4,0,9,0,5,3)、
     闪王濬 (2,5,7,0,4,2,9,0,3,2)、闪诸葛诞 (0,5,2,5,4,2,9,0,8,1)、闪甄姬 (2,4,2,3,2,0,8,5,6,3)、
     闪郭照 (2,4,0,0,2,0,9,2,8,6)；
  3) 13 列位置分按 `10×Σ(w·d)/Σ|w|` 重算，表范围 `A1:AN428 → A1:AN433`，`_FilterDatabase` 同步。
- 接入（同日第二轮）：四池并集 432 名全部走标签层，回退层只兜底池外（李通一类），不引入第二套口径。
  放开后 5 条部署断言红，逐条定性后只动了一处权重：
  1) 统率冷主 `G` 权重 `1 → 3`：冷主先手给牌价值低（暖主 6），但仍应高于菜刀；
     `O` 保持 4 不动（作者口径：O 取值 0–10，不接受负权重）。`Σ|w|` 44 → 46，全表 AA 列按新分母重算。
  2) 删「张飞前锋分高于主帅」「辅助坐主帅」「两名输出占前锋」：吕布-竞十维 (0,3,7,0,5,0,9,0,7,3)
     在 S/Q/D 上全面高于华佗，绝对分模型下他坐哪都靠前（冷主 26.09 vs 华佗 21.74），主帅位必然给他。
     这是 docs §10「位置分是绝对分、十维高者处处高」的已知限制，不是枚举错误；
     修法在表里改冷主权重的 O/S（需作者授权），不在引擎加池内归一。三条换成「三人各占一个座位」等结构断言。
  3) 「肉盾边锋优先于双主帅」→「肉盾冷主高于冷边锋」：原断言是回退层 `ROLE_SLOT_BIAS` 时代的期望，
     表口径 S/C 各 10 让肉盾坐冷主本就更高（曹操 12.38/9.13、孙策 13.75/11.75、孙坚 18.13/15.25）。
  4) 「菜刀不当主帅（有辅助时）」→「控制型坐冷主（谋大乔压过双菜刀）」：郭嘉 vs 马超只差 0.88 分，
     不具判据力；谋大乔 C=10 压过张飞/马超，区分度足够。
- 验证：`npm run tags:gen` 通过（432 名）；`npm run check -- position` 全绿（四池并集行数、池外李通走回退、
  表哈希一致）；`npm run check -- draft` 全绿；`npm run draft:audit -- --count=20`：300 次 pick 中
  `position` 翻转率 19%、量级 11.7（标签层已实质参与决策），分差 <1 占 19%（区分度边界）。

### 2026-12-11 F-364 静态扫描：192 个技能会走发动询问，其中 111 个 AI 没有任何分支（默认永远放弃）

- 做法：扫 `registerSkillResponse(ResponseType.SKILL_ACTIVATE_CONFIRM, '<id>', ...)` 得到会进入
  `respondSkillActivateConfirm` 的技能全集；再看 `ai-respond/skill-activate-confirm.ts` 里是否有对应分支。
- 结果：**注册 192 个 / AI 有分支 81 个 / 无分支 111 个**。
  该函数默认 `payload.action = 'decline'`，无分支即**每次询问都放弃**——天妒（F-363）正是这 111 个之一。
- 111 个不能一律当错：其中混着「有代价技能」「子阶段编号」（`caoying_lingren_1/2/3`）、
  「选项后缀」（`*_pick` / `*_choose` / `*_suit` / `*_name`）。但**每一个都是默认放弃的候选**，
  其中「无代价纯收益」那部分就是确定的「不会用」。
- 待办：把 111 个按「纯收益 / 有代价 / 子阶段选择」三分，先修纯收益类；
  有代价类再照 `daqiao_liuli` 的口径（33% 属「有闪就闪」的合理简化，不算错）逐个看。
- 附：`daqiao_liuli` 33% 已查清——代码在「手里有闪」时直接 break（优先用闪），不发动流离，属策略选择非错手。
### 2026-12-11 F-363 补技能与目标两处埋点，并修「天妒」从不发动

- 背景：F-362 证明技能维度「测不出来」——SkillTrace 只由 pickSkillOption 写入，覆盖选项型技能，
  10 局 3v3 里 d.skill 一次都没出现。目标选择同理，候选在生成时就绑定了目标，没有备选可比。
- 埋点一（技能询问）：local-ai.ts 的 SKILL_ACTIVATE_CONFIRM 分支把每次询问写入
  iState.lastSkillTrace = { skillId, options: ['confirm','decline'], chosen }，经 	akeSkillTrace 透到 onDecision。
- 埋点二（目标选择）：local-ai-play.ts 在 	erms() 之后把全体敌方目标的基础评分写入
  iState.lastTargetScores；PlayTrace 新增可选字段 	argetScores，i-act 入口清空防残留。
  两处都**只写不读**，不进决策路径。
- **立刻抓到一个真错手**：12 局 ×150 步、71 次技能询问里，guojia_tiandu **询问 7 次、发动 0 次**。
  天妒文本「你的判定牌生效后，你可获得此牌」——纯收益、无代价，放弃等于白丢一张牌。
  根因：espondSkillActivateConfirm 默认 decline，该技能没有分支，于是永远放弃。
- 修复：i-respond/skill-activate-confirm.ts 增加天妒族分支
  （guojia_tiandu / guojia_jie_tiandu / xizhicai_tiandu）一律 confirm。
- 验证：同一批种子重跑，guojia_tiandu **4/4 = 100%**；其余技能发动率不变。
- 待查：daqiao_liuli 6 次询问只发 2 次（33%），流离有弃牌代价，是否偏低需人工看具体局面；
  quip_kylin_bow_auto 1 次 0% 样本不足。
### 2026-12-11 F-362 技能维度：现有 trace 测不了「会不会用」，快照显示发动极稀疏

- 先查 `SkillTrace`：只由 `pickSkillOption` 写入（`ai-skill-option.ts:94`），覆盖「选项型技能」。
  10 局 3v3 里 `d.skill` **一次都没出现**，repro 的 recent 里也从未见到 `skill:` 前缀——覆盖太窄。
- 改从快照读 `skillsUsedThisTurn`（引擎真实发动记录，按回合去重取增量）：
  **10 局 × 150 步共发动 17 次，只涉及 3 个技能**：
  `huatuo_qingnang 9 / diaochan_lijian 5 / sunquan_zhiheng 3`。
  上场武将 22 个，其中 **19 个全程没发动过技能**。
- 读法：19 个里多数是被动/锁定技武将（遗计、刚烈一类不进 `skillsUsedThisTurn`），不能算白板；
  真正可疑的是主动技武将的发动率，而 150 步只跑 2–3 轮，每名武将只有 1–2 个回合，**样本量不足以判断**。
- 结论：「武将不会用」这一痛点，现有埋点测不出来。要测必须补「技能可发场景 vs 实际发动」的观测
  （在技能询问点记录 options 与 chosen 到快照外的地方），或把对局拉到 300 步以上、局数翻倍再统计。
### 2026-12-11 F-361 目标选择错手测量：1.4%（初版 4.6% 是口径误判）

- 前置探测（`checks/engine/_probe-target.ts`）：198 次出牌决策里，同一 key 出现多候选 13 次（6.6%），
  但**同一 key 指向不同 targetIndices 的组为 0**——候选集是「牌+已定目标」，
  **目标维度没有备选可比**，所以目标选择只能从实际选中的动作看。
- 做法（`checks/engine/_target-mistakes.ts`）：取 chosen 候选的 `act.targetIndices[0]`，
  只认伤害类 key（slash/duel/attack/barbarians/arrows），再与快照里 hp<=1 的存活敌方比对。
- 结果（10 局 × 150 步，417 次带目标决策）：**6 次（1.4%）**，全部是「用杀/火攻打 hp2–4，却没打 hp1」。
- **口径修正**：初版直接用 `PlayTrace.objective.targetIndex`，得出 4.6%（19 次），
  复核 seed=1006 step=123 发现该步实际是出【乐不思蜀】（`plan=control objective=limit-enemy-next`）——
  `objective` 描述的是「本回合要达成什么」，不是「这一手打谁」，乐/拆牌也会带 targetIndex。改按实际动作后降到 1.4%。
- 残留噪声：候选生成只针对已定目标，因此「残血在杀的距离外」也会被计入；要彻底排除需查攻击距离，暂按疑似处理。
- 附注：`npm run repro --fast` 与探针在同一 seed/step 上决策不同（--fast 关闭搜索会改变挑选），
  单步对照必须用同一档位，否则会看到两个不同的动作。
- 结论：目标选择不是主要短板；三大痛点里「战略目标」这一项基本可以排除。
### 2026-12-11 F-358 求桃「能救却不救」测量：0 次真错手（团队分工有效）

- 依据：分位类指标分不出主动用与被迫用（F-356），改找有确定对错的场景，求桃是第一个。
- 做法：`checks/engine/_play-mistakes.ts` 用 RespondTrace 的候选集判「当时救得起」
  （有非 decline 项即可救），再看濒死者与自己是否同阵营，最后用**放弃后紧邻的那一个快照**的 alive 判「当场是否救回」。
- 结果（10 局 × 150 步）：同阵营「能救却放弃」11 次，**11 次都被队友随后救回，0 次真死**。
  分布：自救 8 次、救队友 3 次。
- 机制解释：`planPeachSave` 在「当前询问者 + remainingAskers」里挑 `cost` 最低的人付桃，
  本人先 decline 是**团队最优**——他把出桃机会让给更便宜的队友，队友随后确实出了。
- **过程修正（重要）**：初版把「放弃之后任一快照 alive=false」都算作当场死亡，
  导致 seed=1001 同一次死亡被算到前面 3 次放弃头上，误报 5 次。改成只看紧邻快照后归零。
- 结论：求桃这一维度无需改动；这类「候选集 + 终局状态」的判定方法可复用到目标选择与等价牌替代。
### 2026-12-11 F-356 留牌分位基线：低价先用成立，但分位指标分不出「主动用」与「被迫用」

- 依据：弃牌/信念两条通道都缺数据（F-349/F-350/F-353），改从「出牌与留牌取舍」找可测点。
- 做法：`checks/engine/_keep-regret.ts` 逐快照用 `keepValueInContext` 给暖方手牌打分，
  相邻快照相减得到「被消耗的牌」，算它在消耗前手牌价值升序里的分位（0=最便宜、1=最贵）。
- 结果（10 局 × 150 步，共 307 张）：
  `peach 0.89(11) / negate 0.85(10) / draw_two 0.82(8) / fire_slash 0.80(9) / dismantle 0.66(11) /
  steal 0.61(10) / thunder_slash 0.59(20) / attack 0.37(59) / dodge 0.33(38) / wine 0.12(12) / iron_chain 0.08(10)`。
- 读法：整体符合「便宜的先消耗、贵的留着」（杀 0.37、酒 0.12），桃/无懈分位高是**价值本身决定的必然结果**，
  不能据此判定贱卖。
- 局限：本指标把「主动使用」「被迫响应」「被夺/给牌」混在一起。闪 0.33 看起来偏低，
  但闪的消耗多数是响应攻击，此时闪是唯一选择，分位无意义。**因此分位分布测不出错手**。
- 结论：该基线只作后续改动的对照基准，不作为问题清单。要找可判定的错手，需要看「同一次决策里的等价备选」——
  例如手里同时有普通杀与火杀、目标无防具时选哪张，这种有确定对错，不依赖分位。
### 2026-12-11 F-353 弃牌强信号频率：6 局 1 次（弃 2 张同类），并更正「STUCK 是 bug」的误判

- 依据：用户指出单局弃牌少可能是因为阵容摸牌能力差，扩样本后应有强信号。
- 做法：`checks/engine/_belief-discard.ts` 用快照手牌差集反推弃掉的具体牌（`Card.id` 是 string，按 number 比会全 NaN）。
- 结果（6 局 × 120 步，实际 2–3 轮）：弃牌事件 4 次 / 5 张；单次分布 1张×3、2张×1；
  **强信号（单次弃 2+ 张同类）1 次（seed=1001 小乔弃 2 张【酒】）**；
  被弃牌名：酒×2、闪×1、杀×1、藤甲×1。
- **更正**：此前把自对弈的 `--- STUCK ---` 当成卡死 bug，实为**步数用尽**的正常出口——
  `selfplay-loop.ts:189` 在 `for (; steps < maxSteps; steps++)` 自然结束后同样调用 `onStuck`。
  探针验证：stuck 现场手动调 `aiRespond(state,'human')` 返回 true、队列正常推进。
  因此 6 局全 STUCK 是都跑满 120 步，不是 6 次卡死。
- 增量分析：`guessHand` 从剩余牌堆采样，弃牌堆的牌**本来就发不出来**，归属被隐式排除；
  真正剩下的增量只有「弃 2+ 张同类 ⇒ 该武将这类牌倾向更高」，即 `handTendencyOf` 调一格。
  按 6 局 1 次的频率，对整体强度影响 <1%。
- 结论：技术可行、收益微小，暂不实现；优先级低于留牌取舍（那里每步都有可观测动作）。
### 2026-12-11 F-350 弃牌数据同样稀疏：5 轮里敌方只弃 2 张（P5 数据源评估收口）

- 依据：F-349 证明 `decline` 通道对敌方为 0；弃牌是公开信息且「每轮都可能发生」，本以为能当持续数据源。
- 做法：`checks/engine/_belief-discard.ts` 逐快照累加敌方 `discardedHandThisPhase` 的增量，
  统计「弃牌阶段被迫弃置」的次数与张数（不含技能弃牌、响应弃牌）。
- 结果（seed=1000，150 步 / 5 轮 / 102 次快照）：敌方弃牌阶段共弃 **2 张**，仅 1 次事件。
- 原因：3v3 里 AI 手牌长期只有 3–4 张（_belief-evidence 实测敌方平均 3.1 张），远低于手牌上限，
  弃牌阶段基本不触发。不是记账漏了，是**没牌可弃**。
- 三组合计（同一局、同一时点）：decline 0/189、surplus 0/189、弃牌 2 张/5 轮。
  **公开行为类信息在这个游戏里整体稀疏**，手牌预测的上限受信息量约束，不是算法约束。
- 结论：P4/P5 的信念路线到此收口——采样器本身已证明合规且同源（F-329/F-346），继续加模型没有输入。
  要提升 AI，应转向**决策质量**（出牌顺序、留牌取舍、目标选择），那里每步都有可观测动作，
  且仓库已有 `discardKeepDelta` / `keepValueInContext` 一类现成的离线评估点。
### 2026-12-11 F-349 信念层的输入通道基本是空的：120 步内敌方公开证据 0 条

- 依据：P4 的 `decline`/`surplus` 是信念采样唯一的外部信息，怀疑「后验 ≈ 均匀」不是权重问题而是没有输入。
- 做法：`checks/engine/_belief-evidence.ts` 跑一局全 AI 自对弈，逐快照统计敌方武将有 `declineOf` / `surplusOf`
  记录的比例，同时打印 `exportDeclines` 的账本总量与明细（区分「写入没发生」与「写入后被过滤」）。
- 结果（seed=1000，120 步）：81 次快照 / 189 个敌方武将-快照（有手牌 169 个，平均 3.1 张）
  - 有 decline 证据：**0 / 189 = 0.0%**；有 surplus 证据：**0 / 189 = 0.0%**
  - 账本峰值 decline 4 条 / surplus 1 条，明细 `negate@3,negate@0,dodge@2,dodge@1` —— **全部属于冷方自己**（index 0–2），
    敌方一条都没有。
- 结论：后验采样与均匀 shuffle 的 L1 几乎相同，根因不是 `TENDENCY_CLAMP` 太窄（F-348 已排除），
  而是**这条通道对敌方几乎没有数据**。叠加 `declineEvidenceOf` 只认同回合证据（`event.round !== round` 即失效），
  证据天然短命；即使中后期出现，也只能影响当轮。
- 未做：单局 120 步样本有限，更长对局（300+ 步）是否有敌方证据尚未验证；跑长局受阻于自对弈耗时（>5 分钟/局）。
- 方向：P5 要提升手牌预测，必须引入**持续存在**的数据源（对手打出/弃出的具体牌 → 反推剩余手牌构成），
  而不是继续在这条「没出过什么」的稀疏通道上加模型。
### 2026-12-11 F-348 放大留牌倾向没有系统性收益（负面结论，P4 测量地基的第一次实战）

- 依据：`TENDENCY_CLAMP = { min: 0.75, max: 1.6 }` 只给 1.6 倍倾斜，怀疑「倾斜不够，所以采样不准」。
- 做法：`checks/engine/_belief-stretch.ts`（纯测量，不改生产）。把 `handTendencyOf` 的结果按
  `1 + (v - 1) × stretch` 拉伸，模拟更宽的 clamp，用同一批真实手牌算 L1。
- 结果（第 120 步，每档 20–40 轮）：
  - seed=1000 手牌[5,0,2]：stretch 1/2/3 → 6.20 / 6.00 / 5.70（40 轮，看着单调）
  - seed=1000 复跑（20 轮）→ 5.70 / 6.10 / 5.70
  - seed=1003 手牌[3,2,3] → 7.40 / 7.90 / 7.70（stretch 越大反而更差）
- 结论：**不是单调改善，单局的「6.20→5.70」是噪声**。留牌倾向的强度不是瓶颈，
  放大它只会让分布更偏、不会更准；`TENDENCY_CLAMP` 不动。
- 方法论收获：同一预算下比较 L1 能识别噪声与真效应——这正是 P2 缺的东西。
  下一步要提升手牌预测，只能引入**新信息**（对手实际出牌/弃牌的行为序列），不是把现有先验放大。
### 2026-12-11 F-346 信念吻合度有了离线代理指标（P4 测量地基）

- 依据：P2 两轮的结论是「权重变好 ≠ 变强」，胜率测不出小改动；P4/P5 任何采样或倾向改动都需要先能量的代理。
- 新增：`checks/engine/_belief-fit.ts` + `npm run measure:belief`（`--seeds` / `--step` / `--rounds`）。
  跑一局全 AI 自对弈到指定步，用 `sampleWorld` 分别按均匀 shuffle 与留牌倾向后验各采 N 次，
  比较采样世界的手牌构成与**真实手牌**的 L1 距离。
- 关键坑（第一次探针就踩到）：不能用 `structuredClone` 取快照——`public-events` 的放弃/超量证据
  存在以 state 为键的 WeakMap 上，克隆体读不到，`declineOf` 全部返回 undefined，
  后验直接退化成均匀，量出来两种模式 L1 几乎相同。必须走 `sampleWorld`，它内部
  `export/import` decline / surplus / 牌堆顶。
- 首测（seed=1000，第 120 步，暖方手牌 5/0/2 张）：
  20 轮 → 均匀 6.60 / 后验 5.70；100 轮 → 均匀 5.90 / 后验 5.92。
  轮次少时噪声主导，后验的改善不稳健——这条指标只能比「同一预算下谁更小」，单次不能当结论。
- 未做：多局多步的系统性基线（脚本已支持参数，跑满耗时约 4 分钟/局）。
### 2026-12-11 F-329 P4 信念层第一步：把「定牌不违反公开信息」落成端到端断言

- 依据：`docs/design/ai-strength-roadmap.md` 的 P4 门禁「定牌不违反公开信息（`publicViolations` 为 0）」。
- 修复前现象：`publicViolations` 是**死代码**。`ai-determinize.ts` 的 `dealOnce()` 算完 violations 后
  只放进返回对象，调用方 `determinizeUnknown` 直接丢弃；`ai-draft` / `ai-keep-context` / `local-ai-play` /
  `local-ai` 四个文件 import 了它却从未调用。也就是说「采样世界是否与公开历史矛盾」从来没有被检查过，
  牌重了或丢了都不报错，PIMC 继续在假世界上推演。
- 改动：`checks/engine/_checks-ai.ts` 增加端到端断言——3v3 夹具给敌方三人各发 2 张、牌堆 40 张，
  对 20 个种子依次跑 `determinizeUnknown(..., forceBelief = true)`，断言「46 张牌总数不变、无重复 id」。
  这条测的是采样循环本身（`drawByTendency` 的 `pool.splice` 与 `refill` 计数），不是 `publicViolations` 的纯函数。
- 验证：探针 30 个种子基线「最大重复 0 / 最大丢牌 0」；`npm run check -- ai` 中
  `ok 定牌不重不丢（20 个种子 × forceBelief）`。
- 补完（同日第二轮）：另外两项也接成可测。`ai-determinize.ts` 新增 `BeliefAudit` / `takeBeliefAudit()`，
  在 `forceBelief` 分支累计 `calls/decline/misplaced/duplicate/cards`（只做整数加法，不进决策）。
  用 `noteDecline(state, g, 'dodge', 0.9)` 造「他手里几乎没有闪」的公开证据，200 局混合牌堆实测：
  `decline 4.67% / misplaced 0 / duplicate 0`；全闪牌堆（池里没有替代品）`decline 47.33%`。
- 新增断言（`check -- ai`，60 局）：`misplaced = 0`、`duplicate = 0` 为硬约束，`decline/cards < 10%` 为上界。
- 结论：`misplaced` / `duplicate` 是采样循环的硬约束，恒 0，已锁死；`decline` 是软权重
  （证据只调「发给谁」，不调牌池构成），物理上不可能恒 0。要把 4.67% 压到 0 得改成
  「先发非矛盾牌、矛盾牌垫底」的分层发牌，那会改变留牌倾向分布，必须做 A/B；按 P2 的教训先不动。
- 分层发牌（同日第三轮）：`drawByTendency` 改为**可行集条件化**——公开证据说「几乎不可能」的牌（权重折减 ≤ 0.3）
  从候选里排除，在可行集内按留牌倾向重新归一；只有整池都被排除时才退回全池（宁可发一张矛盾牌，也不能少发把牌弄丢）。
  离线对比 200 局混合牌堆：`decline 4.67% → 0.00%`，整池被排除 0 次；全闪牌堆 `47.33% → 33.33%`（剩余部分是物理无解）。
  这不是调参：可行世界内的相对权重不变，只是把「不可能的世界」从采样本里剔除，等价于在可行集上做后验采样。
- 断言收紧为 `定牌不违反公开证据（60 局 decline = 0）`；自对弈 20 局 `failures=0 / rejected=0`，
  `hashAgg` 变化属预期（采样分布改变）。
- 同源校验（同日第四轮）：新增 `采样频率与手牌估计同向（差 < 0.25）`——同一夹具下采样 60 次
  「暖方第一人手上有闪」的频率，与 `handDodgeChance` 的点估计比较。采样与估计必须共用同一套留牌倾向与证据，
  一旦采样侧换了口径，AI 就会按「自己都不信的分布」推演，而这种漂移不报错、不改张数，只能靠频率对齐抓。
- 试过但未采用：用自对弈中盘快照做「采样分布 vs 真实手牌」的 L1 距离（3 局 × 2 种模式 × 200 次采样）。
  探针跑不完——每轮 `structuredClone` 整个 `GameState` 太重，且暖方手牌统计出现明显偏差（7 张牌里杀占 6.88），
  未形成可引用数据；这类测量要等采样能复用 `timedClone` 再做，不能拿它当结论。
### 2026-12-11 F-327 接手成本四类硬成本：响应类型账目、出处式命名、技能归属，各配一条断言

- 文本依据：`docs/log/2026-12-10-onboarding-review-2.md` 之后的「二、剩下的四类硬成本」（用户点名要修）。
- 修复前现象（复算，2026-12-11 00:10）：
  1. `ResponseType` 59 个成员要在五处各自登记，AI 47 / 引擎 53 / UI 47，少登记一处 `tsc` 不报错，
     症状是「AI 静默不动 / 界面没有按钮」；`PEACH_GARDEN_HEAL` 在 AI 与 UI 里都没有分支，
     看着像缺口（真相是引擎自动回血，见下）。
  2. 30 个文件头写着「由 X 拆出 / 只做搬运」，60 处注释留着「（原 3830–3856 行）」这种一次搬动就过期
     的行号引用；三个 `-tail` 文件名告诉读者它在原文件里的位置而不是它负责什么。
  3. 「这个武将有没有这个技能」在 18 处 / 7 文件里手写成 `def.skills.some(s => s.id === '…')`，
     于是同一句话有两种答案：蹈节丢了技能界面照旧出按钮、界武将转化技在按钮侧认不出来。
- 实现口径：
  1. 新增 `checks/repo/_response-tables-check.ts`：每个成员至少一个处理者（AI 块 / AI 外层 / 引擎 `case` /
     `registerSkillResponse` / 牌型映射 / UI 登记），完全没人处理直接红；某张表故意缺席的成员必须逐条写理由，
     理由短于 6 字也算红。写完账核出四条「没人处理」的确切原因：`PEACH_GARDEN_HEAL` 由 `respond-batch` 自动回血、
     `BARBARIANS/ARROWS_RESPONSE` 走 `respond-tail` 的牌型映射、`SKILL_QIANLONG_JUE` 走 `registerSkillResponse`、
     `PEACH_SAVE/NEGATE/NEGATE_CHANCE` 是语义标签（引擎从不发这个 pending）。
  2. 删 30 个文件头的出处说明与 60 处行号引用；10 个只剩出处说明的文件换成职责描述。新增
     `checks/repo/_naming-origin-check.ts`：不许再写「拆出 / 搬出 / 只做搬运 / 语义未改动」、不许留行号引用，
     `-tail` 文件名上限 3 只减不增（这三个文件正被并行会话改写，改名留到那边落定）。
  3. `skill-state.ts` 补定义层入口 `hasDefinedSkill(def, id)` / `generalIdHasSkill(generalId, id)`
     （**故意不做变体归一**，`sunce_hunzi` 与 `sunce_jie_hunzi` 必须分开问），18 处全部改道；
     无懈面板与 `GamePage` 的两处复合判断（`def.skills` 或 `acquiredSkills`）改用状态层 `generalHasSkill`。
     新增 `checks/repo/_skill-access-check.ts` 禁止再手写，四个「看起来像、其实不是」的用法逐条登记理由。
- 改动位置：`client/checks/repo/_response-tables-check.ts`（新）、`_skill-access-check.ts`（新）、
  `_naming-origin-check.ts`（新）、`checks-manifest.json`；`engine/skill-state.ts`；`engine/local-match.ts`；
  `engine/game-state.ts`；`pages/GamePage.tsx`、`pages/game/panels/negate-panel.tsx`、
  `pages/game/dock/respond/{play-dock,respond-fallback,respond-peach-save-ask}.tsx`；30 个文件头注释。
- 验证：三条新检查全绿并已进清单；`npx tsc -b --force` 只剩并行会话的 `_checks-shan18.ts`；
  `check:selfplay:fast` 20 局 0 失败 0 拒绝（`hashAgg=d064a6c241f3808c`，漂移来自并行会话正在改的
  `general-tags.ts`：369→380 并将 `guanping` 改名 `guanping_jie`）；`check -- doc-links` 通过。
- 未做：三个巨型函数（`createOptionHandlers` 2,050 / `respondChooseTarget` 2,193 /
  `respondSkillActivateConfirm` 1,599）拆分。它们共享一整段闭包、上百个 `if (skillId === …)` 分支，
  分组判断属于改技能实现，按纪律先与作者对齐；每拆一片用 `check:selfplay:fast` 的 `hashAgg` 验收。

### 2026-12-11 F-328 P2 评估收尾：拟合器发散修好、动作特征过不了门禁、搜索老师从不反对规则

- 文本依据：`docs/design/ai-strength-roadmap.md` 的「P2 第二轮」结论（下一步做动作条件特征）与 P7 蒸馏闭环。
- 修复前现象：
  1. `_value-calibrate.ts` 的 `fit()` 是 `lr=0.5` / 1200 轮裸 GD，从现权重出发训练损失反而翻倍
     （holdout 0.5325 → 0.9582），于是「拟合不如现值」无法区分「特征没信息」与「优化器发散」。
  2. `_value-train.ts` 自己另有一份 SGD 拟合器（`lr` 0.1、30 epoch），两份实现口径不同，
     同一样本两边结论不能比。
  3. 动作条件特征只有推理侧接线（`ACTION_WEIGHTS` 全 0），没有采样列、没有训练入口、没有门禁。
- 只读探针输出：
  - `_value-calibrate --games 40 --fast`：常数基线 0.7153 / 现权重 **0.5440**（准确率 74.2%）/
    重拟合 0.5475（71.5%）→ 12 维线性模型已到顶，重拟合只会更差。
  - `_value-train --traces=.batch/vp-action --action`：24 局、1400 条出牌决策、1194 条带动作特征（85%），
    train 512 / holdout 682；12 维基线 0.5027 vs 18 维 0.5039，相对 **−0.23%**，门禁 ≥2% 不过。
  - 老师预算：8 个 review/strength 批次共 309 个 `normal` 档搜索决策 `swapped=0`；
    `macro_pimc_deep` 强制 `deep` 档 1 局 34 个决策，`baseAdmitted` 100%、`bestKey==baseKey` 100%、
    `swapped=0`、`margin` 中位 44。
- 改动位置：
  - `client/checks/engine/value-fit.ts`（新）：唯一一份 logistic 拟合器（回溯线搜索，保证不劣于初值）。
  - `client/checks/engine/_value-calibrate.ts`：删掉本地 `fit`/`logLoss`/`accuracy`，改读共享实现与
    `NON_NEGATIVE_VALUE_DIMS`。
  - `client/src/engine/ai-value.ts`：新增 `NON_NEGATIVE_VALUE_DIMS`（非负约束的唯一事实源）。
  - `client/src/engine/selfplay-loop.ts`：`SelfPlayDecision.actionPrior`、`actionPriorOf()`，
    只在 `step.withPrior` 口径下拍前后快照（`actionSnapshot`），普通对局按原样不加开销。
  - `client/checks/engine/_batch-game.ts` 轨迹多写一列 `actionPrior`。
  - `client/checks/engine/value-trace-samples.ts`：解析 `actionPrior`，产出 18 维 `actionSamples`
    并单独计数 `withoutAction`（旧轨迹 / 维数不符 / 缺 `act` 三种都算缺口）。
  - `client/checks/engine/_value-train.ts`：改用共享拟合器；新增 `--action`（按局切分、与 12 维基线
    在同一批行上对比、门禁 2%）。
  - `client/checks/engine/_loop-closure-check.ts`：新增 15 条断言（18 维解析 6 条、拟合器与约束清单 9 条）。
- 验证：`node scripts/run-engine-checks.mjs checks/engine/_loop-closure-check.ts` 全绿；
  `_batch-game --seed=2501 --fast` 轨迹出现 `actionPrior`（83 条出牌决策）；
  `npx tsc --noEmit` 只剩并行会话的 `_checks-shan18.ts`。
- 归属：这是「评估链本身坏了」——拟合器 bug 让离线门禁失去意义；修完才敢说负结果是负结果。
- 结论与下一步：线性价值先验 + 结果标签这一支到此为止（不要再用「抬窗口 / 加特征 / 重训权重」解释失败）。
  P7 的前置条件不是「接上训练脚本」，而是「老师必须比规则强」；当前老师与规则 100% 一致，没有标签可蒸。


### 2026-12-11 F-330 换标签（整局胜负 → 局部牌面走势）：标签本身不可学，桥接只有掷硬币

- 文本依据：F-328 的「下一步」第二条路径（换标签而不是换特征），`docs/design/ai-strength-roadmap.md` 的 P7 前置条件。
- 动机：整局胜负是 450 步里的一个 0/1，摊到每个决策上噪声极大。稠密标签让每条决策只为自己附近的走势负责。
- 实现口径：同一局内第 i 条决策的标签改成「往后 12 条决策里，我方牌面指数是否变好」。
  牌面指数 = 活人×3 + 体力差×1.5 + 手牌差×0.8 + 装备差×0.5（只需单调，不必与评分表一致）；
  末尾不足 12 条的行丢弃，不拿「距终局还有几步」当噪声。
- 只读探针输出（24 局 `--fast`、1400 条出牌决策，`_value-train --traces=.batch/vp-action --dense`）：
  - 稠密标签：train 481 行 / holdout 12 局，末尾丢弃 144 行、持平 3 行；
    常数基线 logloss 0.6856 → 拟合 0.6720，**准确率 54.3%**（≈ 掷硬币）。
  - 桥接（holdout 12 局，逐局判谁赢）：胜负标签模型 **11/12（91.7%，logloss 0.5093）**，
    稠密标签模型 **5/12（41.7%，logloss 0.7080）**。
- 结论：12 个决策之后的牌面走势主要被「轮到谁动」支配（tempo 已在特征里），
  稠密标签没带来新信息，反而把信号稀释。门禁不过 → 权重保持现值，不替换。
- 改动位置：
  - `client/checks/engine/value-dense-label.ts`（新）：`materialIndex` / `denseLabels`。
  - `client/checks/engine/value-trace-samples.ts`：新增唯一解析入口 `parseTrace`（行序 + 行动方 + 胜负），
    `samplesFromTraceText` 改为在它之上构建；新增 `collectTraceGames`（一局一份，稠密标签要按局前视）。
  - `client/checks/engine/_value-train.ts`：改成「一局 = GameTrace{rows, winner}」的结构，新增 `--dense`
    （稠密标签训练 + 与胜负标签模型在同批 holdout 局上比整局胜负准确率）；`--action` 改为按局切分。
  - `client/checks/engine/_loop-closure-check.ts`：新增 5 条稠密标签断言（前视偏移、末尾丢弃计数、
    持平记 0、短局不跨局借行、牌面指数单调）。
- 验证：`npm run check -- loop-closure` 全绿（含新 5 条）。
- 备注：本条结论在 2026-12-11 18:0x 已产出，落盘时本机掉线一次，重连后补写（探针命令可原样重跑）。
- 归属：评估链继续收敛——「加特征 / 抬参与度 / 换标签」三条均为负，线性价值模型这一支到此为止。

### 2026-12-11 F-335 祖茂【引兵】点装备区的非基本牌没反应（P2，已修复）

#### 文本依据

- 「出牌阶段结束时，你可以将任意张非基本牌置于武将牌上，称为『引兵』。」（`generals.ts` 为权威）——
  只限定「非基本牌」，没有限定「手牌」，装备区的武器 / 防具 / 两马同样在范围里。

#### 修复前现象

- 点【引兵】后只有自己的手牌能选，装备区那一排不出现；出牌阶段结束时引擎二次询问
  （`SKILL_PICK_CARD`）同样只能从手牌里挑。

#### 根因

- 引擎侧早就接受装备区：`skill-use.ts` 的 `useCaseZumaoYinbing` 走
  `findCardInHandOrEquip` + `detachCardFromHandOrEquip`，`turn-discard-phase.ts` 的
  `nonBasic` 也把 `general.equip` 算进去了，`respond-target-pick.ts` 的 `mode === 'pile'`
  同样从手牌**或**装备区取牌。
- 唯一的缺口在前端「哪些装备能点」这张表 `pages/game/selectors.ts` 的 `EQUIP_SKILL_FILTER`：
  没有 `zumao_yinbing` 这一项，`equipSelectFilterOf` 返回 `null`，装备区整排不渲染；
  `SKILL_PICK_CARD` 那条分支也只认 `equip_stone_axe`。

#### 改动

- `pages/game/selectors.ts`：`EQUIP_SKILL_FILTER` 加 `zumao_yinbing: (c) => c.category !== CardCategory.BASIC`；
  `equipSelectFilterOf` 的 `SKILL_PICK_CARD` 分支加同一条（`ctx.skillId === 'zumao_yinbing'`）。

#### 验证

- `checks/repo/_selectors-check.ts` 新增三条：「引兵（点技能按钮）：装备区的非基本牌可选」、
  「引兵（出牌阶段结束时的二次询问）：装备区的非基本牌同样可选」、
  「成略等其它选牌询问：装备区不展开（引兵的登记不能外溢）」。删掉任一处登记，前两条立刻变红。

### 2026-12-11 F-336 【扫奸】发完只弹「你：选择一张牌」，看不到也选不了目标手牌（P1，已修复）

#### 文本依据

- 「出牌阶段限一次，你可以观看一名其他角色的手牌并秘密选择其中一张牌，然后其重复弃置一张手牌
  直至其弃置了五张牌或者你选择的牌。」（`generals.ts` 为权威）

#### 修复前现象

- 发动【扫奸】后，界面只出现一行「你：选择一张牌」，目标的手牌既不显示也不可点，
  只能放弃——技能的整个收益（选哪张、让其弃到哪张）拿不到。

#### 根因

- 两层缺口叠在一起：
  1. `toClientView` 的 `visibleHand` 对非同阵营角色只投影 `revealedCards`，对手手牌在客户端里
     只剩 `handCount`，`gameState.generals[target].hand` 是空的；
  2. `respond-skill-pick-card-other.tsx` 的候选只能从**自己的**手牌/装备区点选
     （`dock.selectedCardIds` 来自手牌区），候选属于别人时没有任何可点物。
  引擎侧本身没问题：`pickYangqiuSaojian` 直接按 id 在目标手牌里找。

#### 改动

- `engine/game-actions/huanjie-skills.ts`：扫奸的 `SKILL_PICK_CARD` 询问里随带
  `watchHandCards`（目标整手牌的浅拷贝）与 `watchHandOwnerIndex`。
- `engine/pending-context.ts`：声明 `watchHandCards?: Card[]` / `watchHandOwnerIndex?: number`，
  作为「观看手牌」类效果的通用下发口径。
- `pages/game/dock/respond/respond-skill-pick-card-other.tsx`：候选里**不属于自己**的牌按归属
  列成按钮（先按全桌手牌/装备区定归属，看不到的再用 `watchHandCards`），点一下即选、可取消；
  顺手修掉「从队友手牌里挑」这类同源缺口的无牌可选。
- `pages/game/respond-desc.ts`：`SKILL_PICK_CARD` 的横幅优先用询问自带的 `description`
  （「观看【X】的手牌，秘密选择其中一张」），不再一律显示「选择一张牌」。
- `pages/GamePage.css`：新增 `.skill-watch-hand-row`（候选牌按归属换行的容器）。

#### 验证

- `checks/engine/_checks-skills-4b.ts` 新增一条：「扫奸：被观看的整手牌随询问下发
  （watchHandCards / watchHandOwnerIndex）」——断言下发顺序与目标手牌一致、归属下标 = 1。
  去掉随带的两个字段，这条立刻变红。

### 2026-12-11 F-337 菜单页「1 对 2 / 2 对 2」统一成「1v2 / 2v2」（P3，已修复）

#### 文本依据

- 作者要求：菜单页「1对2」改为「1v2」，「2对2」改为「2v2」；同页「统率三军」本来就写 `3v3`。

#### 改动

- `pages/LobbyPage.tsx`：`MODE_CARDS` 里斗地主 `meta: '1 对 2'` → `'1v2'`、欢乐成双 `meta: '2 对 2'` → `'2v2'`。

### 2026-12-11 F-338 已公开亮出的手牌挂在武将卡上，挤掉装备区；改为在卡牌简表里描出（P2，已修复）

#### 文本依据

- 作者要求：已公开亮出的手牌不在武将卡上展示，改到侧边的卡牌简表处做特殊标记。

#### 修复前现象

- 武将卡信息条里「手牌 N」下面多出一行明牌 chip（`general-known-hand`），
  明牌一多就把装备区往下顶；而卡左侧本来就有一列卡牌简表（`hand-peek`），同一份信息出现了两遍。

#### 根因

- 明牌行是直接画在 `GeneralPanel` 的信息条里的，和卡高耦合；卡牌简表只画 `general.hand`，
  没有区分「公开的」和「只有自己能看见的」。

#### 改动

- `pages/game/display-parts.tsx`：删掉信息条里的 `general-known-hand` 块；抽出 `HandPeek` 组件
  （一列牌名，明牌走 `.peek-revealed`）；`GeneralPanel` 新增 `peekAbsolute`——对手席的简表
  绝对定位贴在卡左侧（对手的 `hand` 本来就只投影明牌），不参与行内布局。
- `pages/GamePage.tsx`：己方席用 `<HandPeek>` 传 `revealedIds`（卡外一排，位置不变）；
  对手席给 `GeneralPanel` 加 `peekAbsolute`。
- `pages/GamePage.css`：删掉 `.general-known-hand` / `.known-hand-chip`；新增
  `.hand-peek.peek-absolute`（`position: absolute; right: 100%`）与 `.hand-peek .peek-revealed`
  （金色 + 右侧一小段实线）。

#### 验证

- `checks/repo/_selectors-check.ts` 新增三条：「已公开手牌不再画在武将卡上」、
  「明牌在卡牌简表里单独描出（.hand-peek .peek-revealed）」、
  「对手席的简表用绝对定位贴卡左侧（peekAbsolute），不改变座位间距」。

### 2026-12-11 F-339 勾玉单独占一行，白吃一张卡的高度；与武将名并排（P2，已修复）

#### 文本依据

- 作者要求：勾玉和武将名改为显示在同一排。

#### 改动

- `pages/game/display-parts.tsx`：`.general-name` 与 `<HpGems>` 一起收进 `.general-name-row`。
- `pages/GamePage.css`：`.general-name-row` 承接原来的下缘细线（`display: flex; justify-content: space-between`），
  `.general-name` 去掉边框与内边距、`white-space: nowrap` + 省略号；深色卡与欢乐成双两处
  `border-bottom-color` 覆盖同步挪到 `.general-name-row`。

#### 验证

- `checks/repo/_selectors-check.ts` 新增一条：「武将名与勾玉画在同一排
  （general-name-row 同时包住名字与 HpGems）」。

### 2026-12-11 F-340 斗地主 / 欢乐成双的座位角标写「帅」「锋」——那是统率三军的词（P2，已修复）

#### 文本依据

- 作者要求：斗地主武将卡左上角不应当显示「帅」「锋」，应当是「冷」「暖」，欢乐成双同理。

#### 修复前现象

- `GeneralPanel` 只有一个布尔 `showSeatRole`，默认分支画 `SeatRole.COMMANDER ? 帅 : 锋`。
  斗地主与欢乐成双复用同一张座位卡，于是两个阵营被贴上「主帅 / 前锋」的身份标签。

#### 改动

- `pages/game/display-parts.tsx`：`showSeatRole?: boolean` → `seatBadge?: 'role' | 'faction' | 'none'`（默认 `'role'`）。
  `role` 仍画「帅 / 锋」；`faction` 按 `general.faction` 画「暖 / 冷」（沿用 `.commander-badge` /
  `.flank-badge`，它们的底色本来就分阵营）；`none` 不画。
- `pages/GamePage.tsx`：`const seatBadge = rogueMode ? 'none' : (isDdz || isPair) ? 'faction' : 'role'`，两处
  `GeneralPanel` 改传 `seatBadge`。欢乐成双此前完全不画角标，这次开始显示「暖 / 冷」。

#### 验证

- `checks/repo/_selectors-check.ts` 新增一条：「座位角标：斗地主 / 欢乐成双写「暖 / 冷」，统率三军写「帅 / 锋」」。

### 2026-12-11 F-341 技能激活时同一句话出现两遍，还夹着操作说明（P2，已修复）

#### 文本依据

- 作者要求：去掉「【（技能名）】激活中：选牌/选目标后点『确认发动』，Esc 取消」与「（技能名）激活中」的字样，
  改为「是否发动（技能名）」——「确定」「取消」。

#### 修复前现象

- `dock/respond/action-guide.tsx` 在 `activeSkillId` 分支渲染一整行说明书；
  `play-dock.tsx` 又在按钮左侧渲染「{技能名} 激活中{操作提示}」，同一件事说两遍。
  按钮文案是「确认发动」，取消按钮还带技能名。

#### 改动

- `dock/respond/action-guide.tsx`：`activeSkillId` 分支 `return null`，这句话只由 `play-dock` 说。
- `dock/respond/play-dock.tsx`：非 toggle 激活时渲染 `是否发动【X】` + `btn btn-primary`「确定」+
  `btn btn-secondary`「取消」；原来那串操作提示（选几张牌、几个目标）移进「确定」的 `title`
  （`确定发动【X】{提示}`），可见文字不再出现说明书。toggle 类技能（武圣 / 界历火）保留「{名} 模式」+「取消」，
  文案改用 `.action-guide` 类，颜色走 token。

#### 验证

- `checks/repo/_hand-band-check.ts` 新增一条：「技能确认：一句「是否发动【X】」+ 确定 / 取消」。

### 2026-12-11 F-342 出牌 / 结束出牌按钮太小、且贴右边缘（P3，已修复）

#### 文本依据

- 作者要求：放大「出牌」「取消」「结束出牌」按钮，按钮居中。

#### 改动

- `pages/GamePage.css`：`.hand-tools .action-btns.action-dock .btn` 定高 38px、左右内边距 24px、
  字号 `--text-16`、字距 2px；`.btn-primary` 最小宽 104px；`.action-guide` 提到 `--text-14` 与按钮齐平。
  `.hand-tools-dock` 由 `margin-left: auto` 改为左右各 auto，按钮组落在「整理手牌」之后的剩余空间正中。

#### 验证

- `checks/repo/_hand-band-check.ts` 新增一条：「操作坞按钮放大且居中」（定高 38 / `--text-16` / 左右 auto）。
- 样张 `.batch/band-v11.html` → `band-v11c.png`：1440×900 底边带，确认按钮尺寸、居中与「是否发动【评荐】」。

### 2026-12-11 F-343 SP曹髦被一击打死，仍然弹【放逐】询问（P1，已修复）

#### 文本依据

- 作者要求：（随机种子 1798779873）SP曹髦阵亡，不应该再发动「放逐」。

#### 修复前现象

- 放逐挂在 `registerDamageAftershock('afterHp', 20, …)`，入队早于濒死判定：
  曹髦被这一下打死时，`maybeFangzhuAfterDamage` 判定时他还活着，询问入队；随后阵亡，
  询问留在 `pendingResponseQueue` 里等人点「发动」。

#### 改动

- `engine/game-actions/dying.ts` `handleDeath`：`target.alive = false` 之后按
  `targetGeneralIndex === idx` 撤掉死者待回答的询问（只清「等他作答」的，阵亡流程自己的询问由后面的钩子重新入队）。
- `engine/game-actions/caomao-sp-skills.ts` 放逐的 `SKILL_ACTIVATE_CONFIRM` 处理加 `general.alive` 兜底。

#### 验证

- `checks/engine/_checks-engine-rules.ts` 新增：「阵亡后不再保留死者的【放逐】确认询问」。

### 2026-12-11 F-344 【知略】提示「请选择一项」，询问条上没有选项可点（P1，已修复）

#### 文本依据

- 作者要求：技能「知略」提示「请选择一项」，但询问条并未展示选项，无法点击选项。

#### 修复前现象

- `runZhilue` 靠 `data.extra.mode` 区分「移动 / 视为杀」，玩家点技能按钮时不带 mode，
  代码直接 `return { error: '请选择一项' }`——这句 error 就是询问条上那句挂空的提示，引擎从未推过选项。
  （AI 侧调用都带 mode，所以只有玩家手动点会踩到。）

#### 改动

- `engine/game-actions/zhanghe-xing-skills.ts`：mode 缺失时改为压入 `SKILL_ACTIVATE_CONFIRM`
  （`skillId: 'zhanghe_xing_zhilue'`），两项按本阶段是否已用过裁剪；新增同名 `registerSkillResponse`
  把选中的 mode 回派给同一个 handler。

#### 验证

- `checks/engine/_checks-skills-4b.ts` 新增两条：「知略：不带 mode 点击时给出两项询问（而不是回错误）」、
  「知略：选「移动」后进入选牌」。

### 2026-12-11 F-340 测量吞吐：留牌倾向结果缓存 + 动作特征快照改按需，`--fast` 单局 −35%（哈希不变）

- 文本依据：F-328 的结论「瓶颈是测量功效」与 `docs/design/ai-strength-roadmap.md` 的「测量预算」小节。
- 修复前现象：`check:selfplay:fast` 20 局 50 秒（2.5 秒/局含进程启动，引擎内 0.68 秒/局）；
  一次 200 局 `--arena` 434 秒、95%CI ±7pp，任何 +2~3pp 的真实改进都看不见。
- 只读探针（`--cpu-prof` + 自写聚合器，6 局同进程、排除进程启动）：
  - 前五名：`readFileUtf8` 12.8%（模块装载，非对局）、`handTendencyOf` 6.4%、`skillBaseId` 5.5%、
    `generalHasSkill` 4.4%、`guessHand` 4.0%、`positionFit` 3.6%。
  - `handTendencyOf` 的自身耗时全在「遍历 TENDENCY_RULES × 每条规则逐技能 generalHasSkill」上：
    一次出牌决策里同一名角色会被问上百次（每条候选都要问），单次约 90 次 id 归一。
- 改动：
  1. `hand-tendency.ts`：`handTendencyOf` 加结果缓存，键 = generalId + 丢失/获得/临时技能 +
     义绝标记 + focus 三态（无 / >0 / ≤0）。这组键恰好覆盖 `generalHasSkill` 与 `roleTendencyOf`
     读到的全部输入（武将定义是静态的），返回副本保持「调用方拿到可改的独立对象」原语义。
  2. `selfplay-step.ts` / `selfplay.ts`：`withActionPrior` 独立开关（默认关）。
     F-328 把它挂在 `withPrior` 上，而 `runSelfPlayGame` 永远开 `withPrior`，于是**普通对局和竞技场
     每步都多拍两张全体手牌快照**——只有写轨迹时才有消费者。`_batch-game.ts` 现在按 `tracePath` 决定。
- 只读探针输出（同进程交替两臂，免疫并行会话改代码/占 CPU）：
  - 动作快照开销：关 0.684 秒/局 vs 开 0.869 秒/局（≈ +27%），所以这次按需化是必要的。
  - 加缓存后：关 0.446 秒/局（较 0.684 −35%）。两臂 `stateHash` 逐 seed 完全一致：
    `683f7ba94d6a5ad2 / a9b0114fa926160e / 84aba986b2342c8c / d834b604afa403b5`（缓存前后也一致）。
  - 批量：`check:selfplay:fast` 50 秒 → **32–33 秒**，`hashAgg` 两次都是 `e2a8c87db5d68ef3`，
    胜负分布与 `maxSteps` 不变（12/8、848）。注意该值与更早的 `127a7955204a1a79` 不同，
    是并行会话改引擎造成的，与本次改动无关（同代码状态下两臂哈希逐 seed 相同可证）。
  - 新 profile 前几名：`positionFit` 6.0%、`generalHasSkill` 4.6%、`synergyWeight` 3.6%、
    `skillBaseId` 3.5%、`getAttackRange` / `flagsOf` 各 2.0%；`handTendencyOf` 已退出前 14。
- 断言（`_checks-ai-b.ts` 新增 6 条，缓存漏字段就会红）：重复问结果一致、返回副本不污染缓存、
  获得技能后不吃旧结果（空城被庇护时【无懈】权重抬高）、技能失去后回到原值、
  focus 正负分开缓存、同符号内幅度不影响结果。
- 验证：`node scripts/run-engine-checks.mjs checks/engine/_checks-ai-b.ts` 全绿；
  `npm run check -- loop-closure` 全绿；`check:selfplay:fast` 0 失败 0 拒绝。
- 下一步（记录用）：`positionFit` 6% 主要在选将一次性计算，压它只加快基准、不加快实战；
  真正还能动的是 `generalHasSkill` + `skillBaseId` 合计 8%，但那是全局判定函数，风险高于收益。
  按新口径，1000 局确认档从 ~36 分钟降到 ~23 分钟，±3pp 的假设从此可判定。

### 2026-12-11 F-345 四条技能纳入「可直接发起」家族：提前点目标/手牌，点确认一次就结算（P2，已实现）

#### 文本依据

- 闪孙坚【绝烈】：你使用【杀】指定目标后，你可以弃置 X 张牌（X 为你已损失的体力值且至多……），
  令此【杀】伤害 +1，且目标须弃置等量牌。
- SP赵俨【秉纪】：出牌阶段每种花色限一次，你可以将同花色手牌视为对一名其他角色使用【桃】或【杀】。
- 制衡（SP孙权）：出牌阶段各限一次，你可以将手牌数弃或摸至本回合弃牌堆牌数。
- 司马懿-竞【矫诏】：声明一种基本牌或普通锦囊牌，本回合可将一张牌当该牌使用；
  修改二为「由你声明并直接视为使用该牌」。

#### 修复前现象

- 这四个技能都要打两段：先点「发动」，再被引擎追问一次选牌 / 选目标 /
  选「桃还是杀」/ 选牌名。对玩家是多一次点击，对 AI 是多一次往返。

#### 改动位置

- [game-state.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-state.ts)：
  `activationInputsFor` 的「有选项就不叠输入」规则改为白名单 `optionsWithInputs`
  （献图 / 秉纪 / SP制衡 / 矫诏）；`ActivationInputsSpec` 新增两个**选项级**协议字段
  `optionCardCounts`、`optionTargetCandidates`；新增 `jiaozhaoTargetsFor`（杀按攻击范围、
  顺手按距离 1、过拆要身上有牌、决斗不限距离）。
- [pending-context.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/pending-context.ts)：
  新增 `optionCardCounts` / `optionTargetCandidates`，以及 `zhaoyan_sp_bingji_peachTargets` /
  `_slashTargets`、`sunjian_shan_juelie_cardId` / `_max` / `_targetIndices`、`sunquan_sp_zhiheng_discardCount`。
- [wangyun-zu-skills.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/wangyun-zu-skills.ts)：
  绝烈确认时带 `cardIds` 直连，弃牌 + 目标共弃 + 加伤抽成 `applySunjianShanJuelie`（挑牌处理器复用）；
  上下文字段按规范改成 `sunjian_shan_juelie_*`。
- [skill-asks-branches.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/skill-asks-branches.ts)：
  秉纪确认时带 `targetIndices` 直连，结算抽成 `applyBingjiTarget`（二次选目标复用）。
- [sunquan-sp-skills.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/sunquan-sp-skills.ts)：
  制衡询问带出 `discardCount`；确认时 `cardIds` 张数正好等于要弃的张数就直接弃（`discardZhihengCards`），
  否则回落选牌询问。
- [options.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/options.ts) +
  [skill-resolve.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/skill-resolve.ts)：
  矫诏声明时若已点好目标——修改二直接落到目标（`applyJiaozhaoVirtualTarget`，从 `resolveJiaozhaoVirtual`
  抽出并让 `jiaozhao_virtual` 选目标分支复用），修改零/一用 `useJiaozhaoDeclaredCard` 把展示牌当声明牌用出去。
- [skill-registry.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/skill-registry.ts) +
  [respond.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/respond.ts) +
  [respond-skill-activate.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/respond-skill-activate.ts)：
  `SkillOptionHandler` 增可选第五参 `data`，`resolveSkillOption` / `applySkillOptionChoice` 透传，
  选项处理器这才拿得到预先点好的目标。
- [respond-skill-activate-confirm.tsx](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/game/dock/respond/respond-skill-activate-confirm.tsx)：
  选项按钮按 `optionTargetCandidates` / `optionCardCounts` 判断可点性（点错目标 / 牌数不够只置灰并写明原因），
  点击时把 `targetIndices` / `cardIds` 一并提交。
- `checks/data/ctx-shared.txt` 与 `docs/design/data-pending-context.md` 登记两个协议字段。

#### 验证

- `_checks-skills-4b.ts` 新增 12 条断言：绝烈的选牌入口 + 带牌确认不再进入选牌；
  秉纪按选项分目标 + 带目标直接回血；SP制衡的「弃至 3 张」+ 带牌直接弃至；
  矫诏按牌名出目标清单 + 带目标直接用出【过河拆桥】。四条都是「去掉直连分支即红」。
- `npx tsc --noEmit` 无新增错误；`node scripts/run-engine-checks.mjs checks/engine/_checks-skills-4b.ts` 全部通过。

### 2026-12-11 F-345 许劭【评荐】抽到的技能有的一整类不进按钮栏，玩家「拿到却问不了」（P1，已修复）

#### 文本依据

- 作者口径：评荐抽出来的技能总是该时机能够发动的，故都应被询问是否发动。

#### 修复前现象

- `pages/game/skill-buttons.ts` 的 `acquiredSkillDefs` 只放行 `def.type === SkillType.ACTIVE`。
  但「type 是限定 / 被动、`trigger` 却是 `ACTIVE`」的技能有一整批（乱武、陷阵、绝进、忠义等 29 个），
  评荐在出牌阶段抽到它们时技能栏一片空白：既没有按钮，也没有询问，只能等时机白白过去。

#### 改动

- `pages/game/skill-buttons.ts`：放行条件改为 `def.type === SkillType.ACTIVE || def.trigger === SkillTrigger.ACTIVE`，
  与被授予技能「出牌阶段自己点」的两种形态对齐（`_skill-buttons-check` 里对本人技能已有同口径的断言）。
  按钮点下去就是本轮 F-341 的「是否发动【X】+ 确定 / 取消」。

#### 验证

- `checks/repo/_skill-buttons-check.ts` 新增一条：「被授予的技能按「type=ACTIVE 或 trigger=ACTIVE」进按钮栏」。

### 2026-12-11 F-341 技能判定缓存：竞技场单局 3.0 → 1.7 秒（`--fast` 20 局 50 → 19 秒），逐 seed 哈希不变

- 文本依据：F-340 收尾时留的热点表；对**竞技场**（`_audit --arena`）重新做了一次剖面，
  发现热点和「自对弈 `--fast`」完全不同——这才是测量层的真实成本。
- 只读探针（`_audit --arena --games=10` 加 `--cpu-prof`，10 局 21837 个 sample）：
  `generalHasSkill` **28.3%**、`getAttackRange` 10.2%、`generalHasSkillMaybe` 3.6%、
  `positionFit` 2.7%、`skillBaseId` 2.2%——不是选将，是技能判定。
  原因：一次出牌里每条候选、每个技能都要问一遍「他有没有 X」，
  每次问要跑 3 次 `skillMatches`（各 1–2 次 `skillBaseId` 正则/查表）。
- 改动：
  1. `skill-state.ts`：`generalHasSkill` 加**每角色一份**的结果缓存（WeakMap + 每个 skillId 一条）。
     变更检测用「三个技能数组的引用 + 长度 + 义绝标记」：引擎里这些数组要么整体替换（引用变）、
     要么 push/splice（长度变），两种写法都能抓住；一动就换一份新结果表。
     原实现整体移到 `computeGeneralHasSkill`，语义一字未改。
  2. 上一轮（F-340）的 `handTendencyOf` 缓存保留：它把「规则 × 技能」的重复提问压掉了。
- 只读探针输出：
  - `check:selfplay:fast`（20 局）：50 秒 → 32–33 秒（F-340）→ **19–20 秒**，`hashAgg` 三次都是
    `e2a8c87db5d68ef3`，胜负 12/8、`maxSteps` 848 不变。
  - `_audit --arena --games=20`：60–63 秒 → **34 秒**（单局 3.0 → 1.7 秒），两次都是 20 胜 20 负、
    CI 与步数完全一致。
  - `stateHash` 逐 seed 两支臂一致：`683f7ba94d6a5ad2 / a9b0114fa926160e / 84aba986b2342c8c /
    d834b604afa403b5`（缓存前后相同），所以这是纯性能改动。
- 断言（`_checks-ai-b.ts` 新增 10 条「技能缓存」）：初始无技能、整体替换可见、清空不可见、
  原地 `push` 可见、原地 `splice` 不可见、临时技能按已有处理、丢失优先于获得、义绝期间失效且撤销后恢复、
  基础 id 与界形态互相命中。缓存漏一种变更方式就会红。
- 归属：这是「测量吞吐」的第二块，不是行为改动；`--fast` 与竞技场同步变快，说明吃的是同一处。
- 换算：200 局竞技场 ≈ 5.7 分钟（±7pp），400 局 ≈ 11 分钟（±5pp），**1000 局 ≈ 28 分钟（±3pp）**。
  F-340 里写的「1000 局 ≈ 23 分钟」是按自对弈口径算的，竞技场更贵，以本条为准。

### 2026-12-11 F-346 【绝地】点「放弃」把回合停在准备阶段：选项型询问的放弃路径没续接（P1，已修复）

#### 文本依据

- 祖茂【绝地】（`generals.ts` 为权威）：准备阶段，若你的武将牌上有“引兵”牌，**你可以**选择一项：
  1.移去所有“引兵”牌，将手牌摸至体力上限；2.令一名角色获得所有“引兵”牌，然后其回复1点体力并摸等量的牌。

#### 核对结论

- 文案与两项结算本身已与文本一致（F-334 已把锁定技改非锁定、目标放宽到「一名角色」含自己不限体力；
  两项的张数/回血/摸牌口径逐条对照过，无需再改）。
- 真正缺的是**「可以」这一半**：选「放弃」后回合停住。

#### 修复前现象

- 准备阶段弹出【绝地】询问，点「放弃」：询问消失、场上再没有任何可点按钮，回合卡在准备阶段
  （`phase=TURN_START`、`pendingResponseQueue` 为空）。

#### 根因

[respond.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/respond.ts) 的
`applySkillOptionChoice.skipSkill` 只 `shift()`，续接靠一个四条 id 的白名单（窃听 / 镇骨 / 魂姿…）。
准备阶段的收尾在 `continueFromPrepPhase`，平时由 `handleConfirmDecline` 末尾兜底调用；
但**带 options 的询问在 `handleSkillActivateConfirm` 里先被 `applySkillOptionChoice` 接手**，走不到那条兜底，
于是【绝地】这类「准备阶段 + 选项」的放弃路径没有任何续接。

#### 改动位置

- [respond.ts:596](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/respond.ts#L596)：
  `skipSkill` 在 `shift()` 之后加一句「仍在准备阶段就 `continueFromPrepPhase(state)`」。
  按阶段判断而不是按 skillId 加白名单，下一支「准备阶段 + 选项」的技能不必再回来补一次。

#### 验证

- `_checks-skills-2.ts` 新增断言「绝地放弃后仍继续准备阶段」（放弃后 `turnPhase !== TURN_START` 且“引兵”仍留在武将牌上）：
  加这行之前为 `FAIL`（`phase=turn_start pile=1 queue=`），加后 `ok`。
- `node scripts/run-engine-checks.mjs checks/engine/_checks-skills-2.ts` 全部通过。

### 2026-12-11 F-354 信念改动的「分叉率」只有 0.9%：1200 局 A/B 注定测不出，证据通道也并非空

- 依据（P5 逐轮更新的分布）：`declineFactor` 只在**同一回合内**使用「他没出闪/杀/桃/无懈」这条公开证据，
  一跨轮就整体作废。按「摸牌会让手牌换血、但旧牌仍在手里」的理由，改成**按轮减半再乘手牌留存比例**，
  超过 3 轮不再使用，作为实验 `evidence_decay`（默认关）。
- 改动位置：[ai-memory.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/ai-memory.ts)
  `DECLINE_ROUND_DECAY = 0.5` 与 `declineFactor` 的 `age === 0 / age > 0` 两支；
  `noteExperiment('evidence_decay')` 在真正启用衰减时记账；`ai-variant.ts:65` 的 `ExperimentName` 追加该项。
- 断言（`_checks-ai.ts`，加实现前必红）：「隔一轮的旧证据按轮减半，仍保留部分作用」——
  开实验后的 `atLeastOne('dodge')` 必须低于「作废」口径、又不低于其 30%。
- 测量（1189 个孔径，为 `npm run --silent measure:belief` 新增分阶段输出）：
  - 后验 vs 只看牌池的先验：早盘（<140 步）Brier 0.2164 → 0.2078（差 **+0.0087**）；
    中后盘（≥140 步）0.2113 → 0.1949（差 **+0.0164**）。**证据越积越多，后验优势翻倍**——
    这条说明信念层的信息量在残局，不在开局。
  - 公开证据覆盖率（`_belief-evidence.ts` 加 `--fast` 与整局口径）：120 步时为 0 条，
    跑满一局则是 **敌方武将-快照的 74.6%（873 / 1170）** 带 decline 证据、每局暖方 8.5 条 / 冷方 9.5 条
    去重后的「角色 × 牌型」条目。F-349 的「输入通道是空的」是**视界太短**的结论，不是通道坏了。
- 成对 A/B（1200 局，`--label=evidence-decay`）：合计 1200 胜 1195 负 5 平 = **50.1%**（95%CI 48.1–52.1，p=0.919），
  Elo +1（CI −13～+15）。**关键在新指标而不是胜率**：1198 个种子里两臂结果不同的只有 **11 个（0.9%）**，
  而该分支在同批对局里命中 **1541 次/局**——改动的方向确实被执行了，但幅度小到翻不动胜负。
- 结论：`evidence_decay` 保留为默认关的可选实验（有断言、有命中计数），**不进默认值**。
  同时给测量纪律加一条：**看分叉率，不看命中数**——命中 150 万次但分叉 0.9%，等于没改；
  分叉率 <5% 的改动不要铺 1200 局，先想办法让它真的改变决策。
- 验证：`npm run check -- ai` 全绿；`npm run check:selfplay:fast` → `hashAgg=e2a8c87db5d68ef3`、12胜8负、848 步（默认关逐位不变）。

### 2026-12-11 F-351 信念层换成「决策同一口径」的 Brier 门槛：旧 L1 指标分辨不出差别，后验确实比牌池先验准

- 依据：F-346 建的 `_belief-fit.ts` 用「每类牌平均张数 − 真实张数的 L1」当代理。手牌只有两三张时 L1 被离散噪声主导
  （下限就在 6～7），两种信念差 0.03 在同一个量级上，等于什么都判不了。而决策真正读的数是
  `guessHand().atLeastOne('dodge')`（斩杀/闪响应/无懈全走它），指标就该直接给这个概率打 Brier 分。
- 改法（`checks/engine/_belief-fit.ts` 重写，纯测量）：
  - 视角固定为冷方，逐快照对暖方每名有手牌的角色 × `dodge/peach/slash/negate` 四类，各给一个二元真值；
  - 两种信念：**均匀先验** = 只看剩余牌池的超几何 `1 − C(N−K,n)/C(N,n)`；**后验** = `guessHand` 口径（留牌倾向 × 花色 × 公开证据）；
  - 输出 Brier、逐 (seed, step) 成对差与 95%CI、0.5 处准确率；`--seeds=1000-1019` 支持区间；
  - 默认关搜索（`macro_pimc/play_rollout/value_prior/respond_rollout/negate_rollout = false`，与 `--fast` 同口径）：
    一局从 4 分钟降到 1 秒，**20 局 × 7 个步数 = 20 秒出一次判决**。
- 首次判决（默认参数，126 个快照 / 1340 个二元判断）：
  - Brier：均匀先验 **0.2160** / 后验 **0.2066**；成对差 **+0.0088**，95%CI **0.0022～0.0154**（不含 0）；
  - 0.5 处判定准确率 67.9%。
  - 旧 L1 口径同一批数据：均匀 7.12 / 后验 7.15、成对差 −0.03（CI −0.37～+0.31）——**指标错了，不是信念错了**。
- 顺手否掉一个「逐次更新」候选：把「手牌变多则证据整体作废」改成「按留存比例 `evidence.handSize / size` 混合衰减」，
  Brier 0.2066 → **0.2063（+0.0003）**，量级是噪声，未采纳（代码里留了一行注释说明）。
- 与 F-348 / F-349 的关系：F-349 量出敌方公开证据 0 条、F-348 量出放大留牌倾向无系统性收益——那两条都说「后验 ≈ 均匀」；
  本条说明在**决策口径**上后验仍有 4% 的相对优势（Brier 相对 −4.4%），来源只能是留牌倾向本身。
- 验证：`npm run check -- ai`（`_checks-ai.ts`、`_checks-ai-b.ts`）全绿；`npm run --silent measure:belief` 复现上述数字。

### 2026-12-11 F-347 留闪按「敌方接下来有没有酒杀」分档：实现与断言成立，但决策类别太稀，1200 局量不出增益

#### 文本依据

用户口径（本轮）：留闪要看两头——敌方接下来大概率有酒杀（例：接下来要行动的是界曹植【酒诗】），且自己是被集火对象，
则回合外留住一张【闪】；反过来敌方牌不多、有酒的几率小，留闪反要白吃伤害、进回合还按手牌上限弃掉，就不留。
另：**【闪】不能防【决斗】**，这里只讨论【杀】（酒杀）与 AOE 的闪响应。

#### 修复前现状

`dodgeHoldValue`（[ai-forecast.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/ai-forecast.ts)）只按「这一刀多痛 + 之后能不能再挨一刀」
算留闪：`futureRisk` 只看**当前这一个攻击者**有没有连弩/咆哮/明牌酒，既不看敌队整体牌厚度，也不看座位顺序上接下来轮到谁，
更没有「自己是否被集火」这一维。于是界曹植这种「暗牌黑桃当酒」的将面完全估不到。

#### 改动位置

- [ai-forecast.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/ai-forecast.ts)：新增
  `WINE_FACE_SKILLS = ['caozhi_jie_jiushi', 'dongzhuo_jiuchi']`、`WineSlashFace{spare,faces,risk,nextToAct}` 与
  `wineSlashFace(state, playerId, defenderFaction, defenderIndex)`：按座位顺序取「接下来要行动的那名敌人」（权重 1，其余 0.6），
  逐人合成酒杀概率——明牌酒 0.9 / 转酒将面 ≥0.8 / 否则走牌池密度 `atLeastOneKey('wine') × atLeastOne('slash')`；
  敌队手牌总数 <2 时把风险压到 0.2 以下。
- 同文件 `dodgeHoldValue` 末尾加实验 `dodge_hold_face`（默认**关**）守卫的覆盖段：仅在「这一刀 1 点、不致命、无附带牌差」时，
  `spare <= 1` → 不留闪；`risk >= 0.3` 且 `focusMargin(state, targetIndex) > 0`（队内最该挨打）→ 留闪；
  真的改了结论时 `noteExperiment('dodge_hold_face')` 记账。
- [ai-variant.ts:65](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/ai-variant.ts#L65)：`ExperimentName` 追加 `'dodge_hold_face'`。

#### 只读探针输出

- `_checks-ai.ts` 新增「[留闪：将面口径]」8 条断言（酒诗将面 + 被集火 ⇒ 留；敌方只剩 1 张 ⇒ 不留；薄牌算不出风险；
  座位顺序取下一名敌人 = caozhi_jie；同一将面就在下一手时风险高于隔一个座次；非集火对象 ⇒ 正常出闪；实验默认关时判定不变）。
  加实现前第一条为 `FAIL`（`hold=false`），现全部 `ok`。
- 40 局冒烟：`exp:dodge_hold_face` 命中 3 次（0.075 次/局）。
- 1200 局成对 A/B（`--arena --games=1200 --label=dodge-hold-face-c`）：命中 **70** 次，合计 1192胜 1203负 5平 = 49.8%
  （95%CI 47.8–51.8%，p=0.822），Elo −2（CI −16～+12）；补丁在暖方 52.0% / 在冷方 47.6%，两侧不构成一致方向。
  5 局未正常结束导致该批被判「无法判定」。
- 默认关回归：`npm run check:selfplay:fast` → `hashAgg=e2a8c87db5d68ef3`、12胜8负、`maxSteps=848`，与改动前逐位相同。

#### 结论

实现与断言保留（实验默认关，`dodge_hold_face` 只有打补丁才生效）。但这一决策类别在整批对局里只出现 0.06 次/局，
1200 局也只攒到 70 次命中，远低于分辨 ±5pp 所需的量级：**同规模的算力花在更高频的决策上才有回报**。

### 2026-12-11 F-352 全盘清查「确认后还要再点一次」的技能，并把清单接进通用前置输入（P2，已实现）

#### 文本依据

用户口径：清查所有「本可直接发起、现在却要分两步点」的技能操作，**发动需要弃置手牌或指定目标的都算**，且不限于此；
点名「引兵、奋钺这种，你没有识别全」。

判定口径：技能弹出「是否发动」后，点确认/选项又被推入第二条需要玩家操作的目标或手牌询问，即为两段式。

#### 修复前现象

第一版清查只认字符串字面量 id、只测出牌阶段 ACTION，产出 11 个主动技 + 17 个触发技，漏掉整类技能：

- id 以常量传入注册（`registerSkillResponse(SKILL_ACTIVATE_CONFIRM, FENYUE, …)`，FENYUE 在 `generals-shared.ts`）；
- 非出牌阶段触发：引兵在出牌阶段结束时、奋钺在回合结束时、绝地在准备阶段；
- 处理器写成 `const X = (…) =>` 时没被解析；
- 旧 switch 转发（`case "zumao_yinbing": return confirmCaseZumaoYinbing({…})`）没展开。

#### 根因

「可直接发起」靠逐个改结算代码的白名单扩展，漏一个就退回两段式；清查又依赖字面量与单一阶段，
所以清单本身不可信。真正的公共结构是：确认结算**紧接着插的那条询问**，就是玩家被迫点的第二下。

#### 改动位置

- 新增 [activation-preselect.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/activation-preselect.ts)：
  `PRESELECT_TARGET_SKILL_IDS`（60）、`PRESELECT_CARD_SKILL_IDS`（53）两份纯数据清单（两者都有的 6 个在两边都登记）。
- [game-state.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-state.ts)：`activationInputsFor`
  的 `default` 分支改为通用前置输入——清单内的技能统一返回存活角色候选 / 手牌+装备候选；
  带选项的询问按每个选项补 `optionTargetCandidates` / `optionCardCounts`，并把「有选项就不叠输入」的早退对清单放行。
- [respond-tail.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/respond-tail.ts)：
  既有的 `applyActivationInputs` 补三处——同族判定加 `skillBaseId` 归一（`<技能>` / `<技能>_pick` / `<技能>_target`）、
  选牌按 `ctx.count` 校验张数（张数不符就不替玩家作答），并注明「不满足即回落成两段式」。

#### 只读探针输出

- `.batch/audit-confirm-static.mjs`（静态：注册处理器体 + 展开 switch 的 `confirmCaseX` 函数体）命中 67 个；
  与 `.batch/probe-confirm-next.ts`（运行时：对 `ALL_SKILL_IDS` 逐个合成确认询问，补齐 `candidateCardIds` / `targetCandidates`，
  不设阶段条件）取并集后共 **119 个**：选目标 60、选牌 53、两者都有 6。
- 清单与每个 id 的触发现场见 `docs/reports/skill-activation-audit.md`（生成命令写在文首）。
- 用户点名的两个已覆盖：引兵 `zumao_yinbing`（确认后插 `SKILL_PICK_CARD`，选至多 N 张非基本牌）、
  奋钺 `huangfusong_fenyue`（确认后插 `huangfusong_fenyue_pick` 选牌，再插 `huangfusong_fenyue_target` 选目标）。

#### 补充：首问即选目标的那一类（驳龙）

用户指出【驳龙】（族王凌）也属「可直接选定目标」，第一版清单把它漏了。它跟上面 119 个不是同一种形状：点技能后
**第一条询问就是选目标**（`SKILL_CHOOSE_TARGET|wangling_zu_bolong_target`），没有「是否发动」这一步，
所以确认询问的探针和静态扫描都看不见它——漏的是**这一整类**，共 17 个。

改法同样通用：`useWanglingBolong` 这类处理器只认自身状态、不读 `data`，预先点的目标被丢掉、于是又问一遍。
在 [skill-use.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/skill-use.ts) 的 `handleUseSkill`
收尾调用新增的 `applySkillUseInputs`（[respond-tail.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions/respond-tail.ts)，
只消费 `SKILL_CHOOSE_TARGET`，做候选校验 + 同族校验 + 响应者校验）：发动成功后若队首是同族选目标询问且提交值合法，
就直接用它作答，否则原样保留（回落为两段式）。

清单第四节（17 个，含驳龙 `wangling_zu_bolong`、抚循 `wanghun_zu_fuxun`、相谶 `zhangyu_xiangchen`）同样在
`docs/reports/skill-activation-audit.md`，口径是「`askChooseTarget` 的 skillId 去掉 `_target` 后正好是一个已注册的主动技」。

界面按用户给的三步改为：点技能 → 直接提示「请选择一名角色」→ 点「确定发动」。原来的「是否发动【驳龙】」那一问在这一族里是空转
（它不显示任何目标信息，只多一次点击），所以 `play-dock.tsx` 对这一族不再渲染「是否发动」，改成选目标 + 确定发动，
确定时把目标一起提交，引擎的 `applySkillUseInputs` 直接结算、不再追问。清单在 `activation-preselect.ts` 的
`PRESELECT_USE_TARGET_SKILL_IDS`（17 个），界面与引擎共用同一份数据。

成本牌也一起提前（用户追加要求）：把 `applyActivationInputs` / `applySkillUseInputs` 里重复的两段合并成
`consumePreselectedInputs`，改成最多连走三步的循环（选目标 → 选成本牌），点击那一刻提交的目标/手牌依次被吃下。
两类成本各有走法：
- 发动时就读 `data.cardIds` 的（卸尾要两张、定品一类）：本来就在发动里校验，界面把已选手牌一并提交即可，无需循环；
- 目标是先问、成本牌后问的（抚循「交给其一张牌」）：由循环吃掉第二条询问。
界面上 `play-dock.tsx` 的「确定发动」提示会显示已选目标数与手牌数；
`respond-skill-activate-confirm.tsx` 的选项按钮改为只要玩家选了牌就把 `cardIds` 一起提交（以前只在选项声明了张数或
`cardSelectOnActivate` 时才提交），否则循环拿不到成本牌。

#### 验证

- `_checks-skills-4b.ts` 新增 6 条：弘德（激活询问给出 `targetSelectOnActivate` + `targetCandidates`；
  带 `targetIndices` 发动后不再追问选目标、目标被弃一张牌）、引兵（给 `cardSelectOnActivate` + `candidateCardIds`；
  带 `cardIds` 确认后不再进选牌、选中的牌进 `generalPile`）。加实现前这两条红。
- `node scripts/run-engine-checks.mjs checks/engine/_checks-skills-4b.ts` → 全部通过。
- 驳龙 4 条：带目标发动不报错、不再追问选目标、目标收到 `wangling_zu_bolong_choice` 询问、不带目标时仍追问（回落路径没被改坏）。
- 成本牌 6 条：卸尾（成本牌 + 目标一次提交不报错、两张饵已置武将牌上、不再追问选目标；不带成本牌仍报「需要选择两张手牌」）、
  抚循（确认时带目标 + 牌，选目标与交牌两条询问都不再弹出；牌确实交到目标手里、自己少一张）。
- 既有断言改口径 2 条：`_checks-engine-rules.ts` 的「修备：孤城先询问拼点目标」原来靠「发动时带的 `targetIndices` 被引擎忽略」
  才成立，现在目标会被消费，改为不带目标发动来验同一条规则；`_checks-ai-b.ts` 的「孤城：执行后落到选目标询问」
  同理改成「AI 带的目标被采用、不再追问」（带目标的情形由 4b 覆盖）。
- `npm run check` 全量：除 `_ai-experiments-check` 的「空开关都在待删清单里」外全绿（该项是并行线的在途改动，改动前就红）。
- `npm run check` 只剩 `_ai-experiments-check` 的「空开关都在待删清单里」一项红（并行线的在途改动，与本条无关）。
- `npm run check:regression`（12:01，只含清单与前置输入、不含驳龙这一族）六条 case 与改前逐项一致
  （seed 1000/1001/7000/7001/8000 两条：winner cool/cool/warm/cool/cool/warm，steps 859/278/233/327/53/102）。
- `npm run check:regression`（12:18，含驳龙这一族）六条里五条逐位一致，**seed 7000 从 233 步变 256 步**。
  该次运行期间并行线在同一分钟改了 `skill-resolve.ts`、`card-advantage.ts`、`ai-respond-targets.ts`、`card-use.ts`、`ai-value.ts`，
  无法把这条差异归给单一改动；另一方面 AI 发动技能本来就会带目标（`useSkill(id, [idx])`），
  现在这些目标会被直接采用，这条路径对 AI 同样生效，所以轨迹变化与本次改动方向一致、不一定是回归。
  要定性需要等并行线落地后在干净树上重跑一次。

### 2026-12-11 F-316 族王凌【驳龙】视为使用的雷【杀】被攻击范围拦掉：交完牌才判距离，牌白送（P2，已修复）

- 文本依据：官方 FAQ「【驳龙】选项一的雷杀为无色的虚拟牌，该杀**无距离限制**、不计入出杀次数且克制仁王盾和藤甲」
  （三国杀 OL 族王凌技能页 + 87G 技能详解）。`generals.ts` 的驳龙文本不含距离限制。
- 修复前现象：`responses/slash.ts` 的 `wangling_zu_bolong_give` 调 `useVirtualSlash` 时没传 `noRange`，
  `card-play-tail.ts` 就按默认校验攻击范围——**先交牌、后判距离**，超距目标的雷杀被丢掉，
  日志先写「视为对其使用雷【杀】」再补一句「未能生效（距离太远）」，玩家看到的效果就是
  「驳龙给了一张牌、说打了雷杀、对手毫发无伤」。同一条路径也没传 `noLimit`，雷杀还会占出杀次数。
- 实现口径：`useVirtualSlash(..., { nature: 'thunder', noRange: true, noLimit: true })`。
  目标候选不额外过滤（选项 2「交给王凌等量张牌」本来就没有距离限制，砍候选会把这一半也砍掉）。
- 改动位置：`client/src/engine/game-actions/responses/slash.ts`（`SKILL_PICK_CARD|wangling_zu_bolong_give` 一处调用）。
- 断言：`checks/engine/_checks-skills-4b.ts` 驳龙段新增 4 条——距离 3 的目标不再出现「距离太远」、
  目标收到【闪】询问（雷杀进入结算）、放弃出闪后真实掉血、`attackUsedThisTurn` 不变。
  修复前前两条必红。
- 验证：`node scripts/run-engine-checks.mjs checks/engine/_checks-skills-4b.ts` 全绿；
  探针复现（seed=3165049464 的族王凌对局）在修复前日志里就是「距离太远」那句。

### 2026-12-11 F-317 陈琳【笔伐】改版：不再先摸一张牌，扣置的是「一张牌」（含装备区）（P2，已实现）

- 文本依据（用户原文）：「结束阶段，你可以将一张牌扣置于一名没有“笔伐”牌的其他角色武将牌上。
  有“笔伐”牌的角色的回合开始时，其观看此牌并选择一项：1.交给你一张与此牌类别相同的手牌，获得此牌；
  2.移去此牌，失去1点体力」。
- 修复前现象：旧文本是「可以摸一张牌并将一张手牌扣置」，实现里 confirm 之后先 `drawForGeneral(state, general, 1)`
  再选牌；结束时手牌为空也照样询问（靠刚摸的那张兜底）。改版把「摸一张」整段去掉后，这两处都成了错的。
- 实现口径：
  1. `generals.ts` 文案去「摸一张牌并」；
  2. `SKILL_ACTIVATE_CONFIRM|chenlin_bifa` 删除摸牌；
  3. `triggerBifa` 在「手牌与装备区都没有牌」时不再询问（改版后没有摸牌兜底）；
  4. 「一张牌」按字面含装备区：选牌询问带 `candidateCardIds = 手牌 + 装备`、`allowEquip: true`，
     前端 `equipSelectFilterOf` 的 `SKILL_PICK_CARD` 分支认 `allowEquip`（原先只放行引兵）。
     扣置走 `detachCardFromHandOrEquip`，装备牌离区时正常触发枭姬/逆收。
- 改动位置：`src/engine/generals.ts`、`game-actions/responses/card-advantage.ts`、
  `game-actions/chenlin-skills.ts`、`game-actions/skill-hooks.ts`、`src/pages/game/selectors.ts`。
- 断言：`checks/engine/_checks-skills-2b.ts` 陈琳段改 4 条、新增 3 条：确认后不再摸牌、手牌与装备都空时不询问、
  只有装备也能发动、候选含装备 id、装备牌能被扣置。修复前「不再摸牌」「空手不询问」「只有装备也能发动」必红。
- 验证：`node scripts/run-engine-checks.mjs checks/engine/_checks-skills-2b.ts` 全绿。

### 2026-12-11 F-318 新增 CardSuit.NONE（无色）：凭空“视为使用”的虚拟牌不再假装 ♠A（P1，已实现）

- 文本依据：用户口径「增加『无色』档，许多技能的视为使用【杀】【闪】都是无色的」；
  官方 FAQ「【驳龙】选项一的雷杀为无色的虚拟牌，无距离限制、不计入次数、克制仁王盾和藤甲」。
  此前的虚拟牌一律写死 `suit: CardSuit.SPADE, value: 1`，日志显示「♠A【杀】」，
  于是会被仁王盾（黑杀）、帷幕（黑色锦囊）、红颜、潜袭（指定颜色）当成黑桃牌处理，与规则不符。
- 实现口径：
  1. `shared/src/types/cards.ts` 增加 `CardSuit.NONE = 'none'`；`isBlackCard` / `isRedCard`
     对无色返回 false，新增 `isColorlessCard`。
  2. 展示：`suitSymbol(NONE)` 与 `SUIT_SYMBOL[NONE]` 为空串（日志显示「A【杀】」）；
     牌面 `SuitGlyph` 在无色时不再渲染 `<img src={undefined}>` 破图，走 Unicode 兜底。
  3. 虚拟牌工厂改为无色：`useVirtualSlash`（默认 NONE，新增 `suit` 选项供确需指定花色者覆盖）、
     `useVirtualSlashMulti`、矫诏、缮甲、善刀【万箭】、承启、攒和（桃/杀）、谋孟获叛侵、赈赡
     （赈赡原用「按潜袭颜色选花色」绕封锁，无色后这段死代码一并删除）。
  4. 保留原花色的转化不动：龙魂、义烈、镇胆、雄望、活墨、暴袭、族钟琰叛侵、笔心、贤膺、
     奋剑（刻意黑桃决斗，AI 报价依赖其牌面）。
  5. 判定适配：
     - 仁王盾去掉 `!card.virtual` 特判，改为纯颜色判定——无色自然穿过，实体黑牌转化的虚拟杀
       重新正确地被挡（旧实现按 `virtual` 一律放行，是错的）；
     - 潜袭 4 处（`legal-actions` / `card-use` / `respond-tail.blockedByQianxi` /
       `ai-respond-helpers.blockedByQianxiView`）加「无色不封锁」；原式
       `(qianxiColor === 'red') === isRed` 会把无色算成黑色；
     - 盗书选花色只保留四实体花色，避免出现选「无色」永远摸空。
- 改动位置：`shared/src/types/cards.ts`、`client/src/engine/card-utils.ts`、
  `game-actions/card-play-tail.ts`、`skill-resolve.ts`、`responses/slash.ts`、`feishi-skills.ts`、
  `skill-asks.ts`、`respond-batch.ts`、`card-play.ts`（仁王盾）、`legal-actions.ts`、
  `card-use.ts`、`respond-tail.ts`、`ai-respond-helpers.ts`、`skill-response.ts`、
  `src/pages/game/display-parts.tsx`。
- 断言：新增 `checks/engine/_checks-colorless.ts` 10 条（已登记 `checks-manifest.json`）：
  无色符号为空、无色不算黑/红、视为使用的【杀】是无色、无色【杀】不被仁王盾抵消且不写抵消日志、
  实体黑【杀】仍被抵消、实体黑牌转化的虚拟【杀】仍被抵消、无色不受潜袭封锁、黑牌仍被封。
  修复前「无色算黑/红」「虚拟牌是无色」「转化的虚拟杀被抵消」「潜袭」四条必红。
- 验证：`npm run check -- colorless` 全绿；`_checks-ai` / `_checks-skills-1` / `-2b` / `-3` /
  `-4b` / `-5` 全绿；`npm run selfplay:bug -- --from=4600 --count=20`
  完成 20 / 卡死 0 / 异常 0 / 超时 0 / 崩溃 0 / 拒绝 0。

### 2026-12-11 F-319 奋剑的虚拟【决斗】改为无色（F-318 的勘误，P2，已修复）

- 文本依据（用户原文）：「奋剑——每回合各限一次，当你需要对其他角色使用【决斗】或【桃】时，
  你可以令你受到的伤害+1直到本回合结束，然后你视为使用之」。
  「视为使用之」= 凭空视为使用，没有实体来源，因此无色；F-318 里把它当成「刻意黑桃」保留是错的，
  作者已经指出。
- 修复前现象：`fenjianDuelCard` 写死 `suit: CardSuit.SPADE`（注释还写着「黑桃，黑色锦囊」），
  于是奋剑的【决斗】会被帷幕当成黑色锦囊拦掉——对贾诩根本发不出来。
- 实现口径：`fenjianDuelCard` 改用 `CardSuit.NONE`；AI 报价用同一张卡（`local-ai-play-tail`）自动跟随，
  注释同步改为「无色不是黑色锦囊，帷幕拦不住它」。奋剑②（视为使用【桃】）直接 `recoverHp`，
  不造虚拟牌，无需改花色。
- 改动位置：`client/src/engine/game-actions/xiahourong-skills.ts`（`fenjianDuelCard`）、
  `client/src/engine/local-ai-play-tail.ts`（注释）。
- 断言：
  - `_checks-colorless.ts` 新增「奋剑虚拟【决斗】是无色」；
  - `_checks-xiahourong.ts` 第 ⑤ 节由「帷幕角色不能被黑色【决斗】指定」改写为正向三条
    （帷幕角色也能指定 / 照常挂代价 / 生成了【决斗】询问）——注意原来那段夹具把贾诩放在了发动者位，
    断言实际命中的是「你没有此技能」，这次一并把夹具改成「夏侯荣 3 号位、贾诩 0 号位」；
  - `_checks-ai-legality.ts` 由「不会对帷幕（贾诩）使用」改写为「对帷幕也能报价无色【决斗】」。
  修复前这三片各有断言必红。
- 验证：`_checks-colorless`（11 条）/ `_checks-xiahourong` / `_checks-ai-legality` 全绿。

### 2026-12-11 F-319（补充）同一口径扫出的另三处「凭空视为使用」虚拟牌

- `huanjie-skills.ts` 谋吕布【利驭】的虚拟【决斗】（原写死 ♠A）→ 无色；
- `respond-tail.ts` 通用 `useVirtualDuel`（翦灭等技能共用，原写死 ♠A）→ 无色；
- `zhenji-shan-skills.ts` 闪甄姬【济乡】令目标「视为使用或打出」的基本牌（原写死 ♥A）→ 无色。
- 至此全仓「凭空视为使用」的牌面花色只剩四条转化/复制路径仍沿用实体牌花色：龙魂（♦ 火杀）、
  义烈（同色手牌）、镇胆 / 雄望 / 活墨（`{...card}`）、暴袭 / 族钟琰叛侵 / 笔心（取弃牌的花色）。
- 断言：`_checks-colorless.ts` 再补 2 条（共 12 条）——「奋剑虚拟【决斗】是无色」与
  「虚拟【决斗】对帷幕贾诩也能指定」（用 `useVirtualDuel` 打标版贾诩，黑桃时会返回帷幕错误）。
- 验证：`npm run check -- skills` 全 5 片仅剩 `_checks-skills-4.ts` 的崇信 2 条既有红（注册表接管在建，
  与花色无关）；`_checks-ai-legality` 全绿；`npm run selfplay:bug -- --from=4800 --count=20`
  完成 20 / 卡死 0 / 异常 0 / 超时 0 / 崩溃 0 / 拒绝 0。

### 2026-12-11 F-365 纯收益技能确认放行：天妒之后补 3 个，并用定点断言守住边界

- 背景：F-364 扫出 111 个无分支技能，脚本判为「纯收益」19 个；F-363 只修了天妒族 3 个 id。
- 逐个读 19 条技能文本与 handler 后，真正零代价、无副作用、且不需要 AI 附参的有 3 个：
  - `caoying_xingshang`【行殇】获得死亡角色所有牌——handler 从 `ctx.caopi_jie_xingshang_targetIndex` 取目标，AI 不用附参；
  - `liujinliupei_qixin`【契心】直接 `draw(state, general, 2)`；
  - `lukang_zhuwei`【筑围】获得判定牌——`ctx.lukang_zhuwei_cardId` 由引擎写入。
  连同 F-363 的天妒族 3 个 id，共 6 条纯收益放行。
- 明确**不放行**的同档高危项：
  - `lukang_zhuwei_buff`：给**当前回合角色**加杀上限与手牌上限，当前回合可能是敌方；
  - `dengzhi_xiuhao`【修好】：防止伤害，但让伤害来源摸两张，伤害来源可能是敌方；
  - `chunyuqiong_mou_wankang`【顽抗】：回血摸两张换「抗」未清则阵亡。
- 其余 15 条「纯收益」档技能（设伏扣手牌、急辩降拼点、援资交全部手牌、离叛召来决斗、竭战挨一刀等）自带代价
  或需要选目标，不在无脑放行区间，保持默认 decline，等逐条条件化。
- 断言：新增 `checks/engine/_skill-confirm-policy.ts`（9 条，6 正 3 反），已登记 `checks-manifest.json`，
  `npm run check -- skill-confirm` 3.8 秒通过。
- 断言不依赖自对弈抽到武将：`buildMatch` 造状态后直接以 `{ skillId }` 调 `respondSkillActivateConfirm`，
  断言 `payload.action`。16 局自对弈里这 3 名武将一次都没上场，靠自对弈看发动率验证不了这条改动。
- 验证：`_skill-confirm-policy` 9/9；16 局 90 次技能询问里天妒 4/4 保持 100%，其余技能发动率无变化。

### 2026-12-11 F-366 口径修正：带 options 的技能不算「不会用」，并给询问埋点补 hasOptions

- 触发：按 F-365 的计划去做破军（`xusheng_pojun`）时，发现 `ai-skill-option.ts` 里**已有**破军专属分支
  （"拆装备最赚"，目标存活就 confirm），而它在 F-364 的「111 个无分支」名单里。
- 根因：`respondSkillActivateConfirm` 末尾有一层兜底（约 1673 行）——**询问自带 `options` 且前面没有专属分支时，
  交给 `pickSkillOption`**；`pickSkillOptionRaw` 的 `default` 分支再走 `decideUnregisteredSkill` 按语义打分，
  注释写明「旧实现一律放弃，等于让没写分支的技能整局打不出去」。
  也就是说，**「没有 `skillId === 'xxx'` 的 if」并不等于「永远 decline」**，只有**不带 options** 的询问才吃默认放弃。
- 因此 F-364 的 111 这个数字只说明「没有专属分支」，不能直接读成「111 个技能不会用」；其中带 options 的已被兜底覆盖。
- 埋点：`SkillTrace`（`local-ai-play.ts`）与 `SkillTraceLike`（`ai-skill-option.ts`）新增 `hasOptions: boolean`：
  - `local-ai.ts` 的 `SKILL_ACTIVATE_CONFIRM` 分支按 `Array.isArray(ctx.options) && ctx.options.length > 0` 写实际值；
  - `pickSkillOption` 写 trace 时恒为 `true`（它本来就只在有选项表时被调用）。
- `_skill-usage.ts` 增加「无选项询问 / 无选项发动」两列，并直接列出「无选项且一次都没发动过」的技能。
- 实测（16 局 / 90 次询问 / 18 个技能）：**这 18 个全部走无选项路径**，17 个发动率 > 0，
  唯一 0% 的是 `equip_kylin_bow_auto`（仅 1 次询问，样本不足，不据此下结论）。
  与 F-365 的 16 局结果一致（天妒 4/4、遗计 15/15、反馈 9/9 等均无回归）。
- 结论：动态样本里没有暴露新的「无分支且该发不发」；真正的风险面在**111 个静态差集里从未被询问过的技能**，
  只能靠定点断言或定向阵容覆盖，不能靠自对弈碰运气。
- 破军（`xusheng_pojun`）确认已有分支，本轮不改。

### 2026-12-11 F-367 技能「不会用」口径收敛：192 → 107 → 40 → 17，且 17 个里没有漏网

- `skill-audit.mjs` 按 F-366 的两条口径重写判定，并修掉它自己的一处漏判。
- 判定链（同一份源码静态扫出）：
  - 注册 `SKILL_ACTIVATE_CONFIRM` 共 **192**；
  - `skill-activate-confirm.ts` 里没有专属分支 **107**（比旧版 111 少 4，因旧版把 `ai-skill-option.ts` 的分支也算了进去）；
  - 其中 `ai-skill-option.ts` 另有分支 **67**；
  - 两边都没写 **40**；
  - 40 里询问自带 `options`、会走 `decideUnregisteredSkill` 语义打分的 **23**；
  - **真正会落到默认 decline 的只剩 17**。
- 脚本自身的一处漏判：清政用 `askSkill(state, general, 'huanjie_qingzheng', '清政', '描述', { qingzhengX, options })`
  六参形式构造询问，旧正则只认 `skillId: 'xxx'`，把这类全判成"无 options"。已改为两种写法都识别。
- 17 个逐个过完，**没有一个属于"纯收益但永远放弃"**：
  - 自带代价 6：荡尘、暴袭（减体力上限）、恪守（弃两张同色）、绝烈（弃至多 X 张）、薪传（先摸后弃）、分敌；
  - 后续/子阶段询问 8：凶矜 self/other、契心 use、筑围 buff、翟缨 finish、醉风 wine、反心 take —— 这些是主技能已发动后追问"要不要继续"，不能按主技能定性；
  - 选择类 2：荡尘 extra、蛮王 item；
  - 顽抗 1：回血摸两张换「抗」未清则阵亡，属高风险，保持放弃（F-365 已断言）。
- 也就是说，技能维度的短板**不在「有没有分支」**，而在已有那 67 + 81 个分支**写得好不好、时机对不对**。
  下一步的测量对象应从"是否被调用"转向"分支的判断条件是否与技能文本一致"。
- 验证：`node .batch/skill-audit.mjs` 输出 `.batch/skill-audit.txt`；
  `npm run check -- skill-confirm` 13 条全绿。

### 2026-12-11 F-368 分支条件核验第一批：反馈与刚烈漏了「伤害来源是不是敌人」

- 按 F-367 的结论转向核验「已有分支的判断条件是否与技能文本一致」，首批看发动率 100% 的六个：
  遗计 / 反馈 / 刚烈 / 闭月 / 天香 / 奸雄。
- 四个确认无误：
  - 遗计：`deck.length > 0` 就摸两张（可分配，含自己），无代价；
  - 闭月：结束阶段摸体力值张牌，弃牌阶段已过，纯赚；
  - 天香：已判「手里有 ♥/♠（红颜）牌」且「场上有可转移的敌人」，并挑 `keepValue` 最低的那张；
  - 奸雄：`damageCardId` 存在就收回到自己手上，与敌我无关都是净赚。
- 两个有同源缺陷：**只判断伤害来源「还活着、有牌」，没判断是不是敌人**。
  - 反馈：拿伤害来源一张牌。伤害来源不一定是敌人——【万箭齐发】会波及队友，
    此时拿队友的牌等于自损。
  - 刚烈：判定非♥则伤害来源弃两张或受 1 点伤害。队友误伤或借刀场景下发动，等于逼队友弃牌。
  - 修法：两处都加 `isEnemy(state, source/attacker, playerId)` 前置条件。
- 断言：`_skill-confirm-policy.ts` 补 4 条（敌方来源发起 / 队友来源不发，各两条），共 17 条，
  `npm run check -- skill-confirm` 2.3 秒通过。
- 至此「分支存在但条件写错」这一类有了第一个实例，说明 F-367 的方向是对的：
  100% 的发动率同样可能包含错手，只是错在条件而不是开关。

### 2026-12-11 F-369 经典池 32 将的系统化核查框架，以及第三例「漏判敌我」

- 作用域收紧到 2013 经典池（`CLASSIC_POOL_IDS`，32 名 / 53 个技能），不再按印象挑技能逐个看。
- 清单：`client/.batch/classic-skills.txt`（由 `.batch/_classic-extract.mjs` 生成，
  用括号平衡定位 `skills` 数组，32 名全覆盖）。
- 按 AI 侧四类入口标注（`client/.batch/_classic-tag.mjs`）：
  - 锁定技 11 个（不需要决策）：奇才、完杀、帷幕、无双、马术×2、镇卫、红颜、咆哮、英姿、空城；
  - confirm 侧 16 个；confirm+option 2 个（奸雄、突袭）；
  - option 侧 6 个；**两边无 18 个**。
- 18 个「两边无」不是缺陷：它们是主动技（苦肉、青囊、结姻、神速、断粮、国色……），
  由出牌评分决定，本来就不走 `SKILL_ACTIVATE_CONFIRM`。
  标注时也踩了一次坑：`includes("'id'")` 会把「博览」列表里提到技能 id 的地方误判成专属分支。
- confirm 侧 16 个里已核验 13 个，两处有问题：
  - F-368 的反馈、刚烈（漏判伤害来源敌我）；
  - 本轮 `pangde_jianchu`【鞬出】：弃杀的目标一张牌，只判了「目标有牌」，没判是不是敌人。
    被【借刀杀人】逼着砍队友时，等于替对方拆队友的牌。已加 `isEnemy` 前置条件。
  - 其余 10 个（流离、天妒、集智、铁骑、激昂、枭姬、洛神、弘援、明哲、观星）条件与文本一致。
- 主动技使用率的测法（`checks/engine/_classic-usage.ts`，未入清单，属探针）：
  - 第一版读快照的 `skillsUsedThisTurn`，6 局 19 名上场武将里只有 3 名「用出技能」——
    **口径错了**：该数组只登记部分技能，国色这种「一张牌当另一张牌」的转化技根本不写进去；
  - 改为扫日志的 `meta.skillName` + `meta.actorSeat` 映射回武将，同样 6 局变成 **15/19 名**用出技能、
    17 个技能有发动，其中离间 4 局、闭月 4 局、遗计/集智/国色/青囊/英魂/突袭各 2–3 局；
  - 6 局里一次没用出技能的 4 名：吕布（无双）、张飞（咆哮）是锁定技，不算；
    姜维（挑衅）、夏侯惇（刚烈）需要更大样本，已在 20 局批次上复核。
- 断言：`_skill-confirm-policy.ts` 增至 19 条（补鞬出正反两条），1.7 秒通过。

### 2026-12-11 F-370 经典池主动技扫描：周瑜反间整条没有入口，姜维挑衅条件过窄

- 做法：把经典池 12 个 `ACTIVE / AWAKENING / LIMITED` 技能与 `local-ai-play*.ts` 三份文件对一遍，
  找出「出牌评分里根本没有这个技能」的项（脚本 `.batch/_classic-active.mjs`）。
- 结果：9 个有入口，3 个没有；其中观星、英魂走准备阶段的 `SKILL_ACTIVATE_CONFIRM` 询问
  （confirm 侧有分支，实测也发动过），**只有反间是真缺口**。
- `zhouyu_fanjian`【反间】：
  - `skill-use.ts` 里结算齐全（`useCaseZhouyuFanjian`，目标选花色后随机给一张手牌）；
  - `ai-respond-branches.ts` 只有「被反间者选花色/弃牌」的响应；
  - **`local-ai-play.ts` 完全没有它的候选**，所以 AI 永远不会主动发动。
    20 局经典池实测 0 次，与代码一致。
  - 补上 offer：手里有牌、有存活敌方时，按体力升序挑目标（残血猜错直接进濒死），
    评分 54（略低于离间的 58，因为要白递一张牌出去），风险照旧由 `backfire` 折价。
- `jiangwei_tiaoxin`【挑衅】：
  - 原有候选条件是 `g.hand.length === 0 && hasCard(g)`——**要求对方空手且有装备**，
    等于把常态挑衅全排除，20 局 0 次；
  - 文本是「不出【杀】就弃一张牌」，对方有牌即有收益；被反打的风险由 `backfire` 负责，
    不该再当硬门槛。改为 `hasCard(g)`，20 局实测 0 → 1 次。
- 统计口径再修一次：`skillsUsedThisTurn` 与 `meta.skillName` 都会漏记（刚烈的判定日志就没有
  `skillName`，日志正文里明写「【刚烈】判定非♥」却统计不到），所以「某武将 0 次」只能当线索，
  要回日志正文确认后才能定性。
- 验证：`_classic-usage.ts` 20 局：上场 27 名、用出技能 23 名、记录到 30 个技能有发动；
  挑衅 1 次、反间待本轮批次复核。

### 2026-12-11 F-371 平衡池 48 将 / 90 技能核查：主动技零缺口，四个「零使用」逐个排除

- 池定义 `BALANCE_POOL_IDS` 48 名，抓全 48 名、90 个技能（`.batch/balance-skills.txt`，
  提取脚本 `.batch/_pool-extract.mjs` 已参数化，classic / balance / balance_ext 通用）。
- 类型分布：PASSIVE 49 / ACTIVE 20 / LOCKED 14 / AWAKENED 3 / LIMITED 4。
- **主动技 24 个（ACTIVE+AWAKENED+LIMITED）零缺口**：出牌评分有 19 个，仅询问侧有 5 个
  （战神、奋威、观星、英魂、武烈），**没有一个是两边都没入口的**。
  对比经典池的 12 个里有反间（整条无入口）、挑衅（条件过窄）两个硬缺陷，平衡池这块是干净的。
- 扫描脚本自身修正一处：只看 `skill-activate-confirm.ts` / `ai-skill-option.ts` / `ai-respond-targets.ts`
  会把英魂误判成「无入口」——它走的是 `ai-respond-branches.ts`。已把该文件纳入判定。
- 使用率（20 局 balance 池 / `--max=120`）：记录到 44 个技能有发动，4 名武将一次都没用出，
  逐个查清后**都不是硬缺陷**：
  - 张飞：咆哮是锁定技，本来就没有「发动」这个动作；
  - 凌统（旋风）：触发条件是「弃牌阶段弃≥2 张或失去装备」，20 局里没碰到；
  - 程普（疠火/醇醪）：`local-ai-play-candidates.ts`、`ai-respond-targets.ts` 两端都有实现，
    同样是没触发到；
  - 黄盖（苦肉）：有入口但门槛是 `hp > 2 && 手牌 ≤ 2 && 无桃`，偏保守。经典池 20 局只测到 2 次，
    平衡池 0 次。**属于「保守」而非「不会用」，未改**——用户明确要求不得擅自调整参数。
- 统计脚本 `_classic-usage.ts` 改为 `--pool=` 参数化，并从 `generals.ts` 动态构建中文名→id 映射
  （旧版硬编码经典池 52 条，平衡池的变体技能名全部落到 `?`）。
- 待办：PASSIVE 49 个的触发条件尚未逐个对照文本核验；这层和经典池 confirm 侧 16 个是同一类工作。

### 2026-12-11 F-372 平衡池 PASSIVE 49 个核完：五个「无入口」全是脚本误判，实际零缺陷

- 扫描（`.batch/_balance-passive.mjs`）先报「AI 有入口 43 / 无入口 5」，逐个查代码后**全部推翻**：
  - `simayi_jing_cangqi`【藏器】：**询问复用 `skillId: 'simayi_fankui'`**（`simayi-skills.ts:28`，
    仅把 `skillName` 与描述换成藏器文案，并带 `simayi_jing_cangqi_upgradeOwnerIndex`）。
    所以 AI 命中 `case 'simayi_fankui'`，F-368 给反馈加的敌我判断对藏器同样成立。
  - `daqiao_jie_liuli`【界流离】：`card-play.ts:1732` 构造询问时**硬编码 `skillId: 'daqiao_liuli'`**，
    触发用 `hasSkill(target, 'daqiao_liuli')`（内部走 `skillBaseId` 归一），界版全程共用基础实现。
  - `xuhuang_duanliang`【断粮】、`chengpu_lihuo`【疠火】：实现在 `local-ai-play.ts` / `local-ai-play-candidates.ts`，
    扫描脚本原来没把这两个文件纳入判定。
  - `lvbu_jing_xiaoxiong`【虓雄】：边锋被动加效果，本来就没有「发动」动作。
- **方法论教训**：判断一个技能「AI 有没有入口」不能按技能自己的 id 去各文件里找。
  - 变体可能硬编码基础 id 询问（界流离）；
  - 技能可能借用别的技能的询问通道（藏器借反馈）；
  - 实现可能在出牌候选文件里（断粮、疠火）。
  要可靠，得以**询问点的实际 `skillId`** 和**全量源码出现位置**为准，而不是技能定义里的 id。
- 结论：平衡池 90 个技能（PASSIVE 49 / ACTIVE 20 / LOCKED 14 / AWAKENED 3 / LIMITED 4）
  **在「有没有实现」「AI 有没有入口」这一层是干净的**，没有经典池反间那种整条缺失。
- 仍未做：PASSIVE 43 个的条件合理性（阈值高低、敌我判断）没有逐个对照文本核验，
  这需要读 `skill-activate-confirm.ts` 的 20 个分支与 `ai-respond-branches.ts` 的响应分支。

### 2026-12-11 F-371 技能按钮被折叠成「…」：容器是立绘下一条 24px 横带，搬到右栏才装得下

- 文本依据：斗地主实拍 `20261211_061214_750.png` 右下视角卡，「强易」按钮下方挂着一枚「…」，
  评荐、飞扬、躲匿、龙胆四个技能全被收进去。
- 修复前现象：`view-skill-row.tsx` 的折叠（`useLayoutEffect` 量 `scrollHeight > clientHeight` 才 `setFolded`）
  本身正常，但 `.view-skills` 是 `.view-card` 根下的横带、`grid-template-columns: 1fr 1fr`、
  高度只有 24px，两个技能加两枚标签必然溢出，于是每次都收成「…」。
- 改动：`client/src/pages/game/view-card.tsx` 把 `{children}` 从 `.view-card` 根移进 `.view-info`
  （`.view-name` / `.view-sub` 之后）；`client/src/pages/GamePage.css` 第十一轮块里改成
  `.view-main{align-items:flex-start}`、`.view-card .view-info{flex:1 1 auto;align-self:stretch;justify-content:flex-start}`、
  `.view-card .view-skills{flex-direction:column;margin-top:auto;border-top:1px dashed}`、
  `.view-card .view-skills .btn{width:100%;justify-content:center}`、`.view-card .view-skill-tags{display:flex;flex-wrap:wrap}`。
  折叠逻辑保留，只在右栏也真放不下时才收。
- 验证：`_skill-buttons-check` 4 条通过；样张 `.batch/seat-v12g.png` 右下卡右栏竖排
  「强易·1/1 / 评荐 / 飞扬 / 躲匿 / 龙胆」且无「…」。

### 2026-12-11 F-372 武将卡右上角「4/4」与勾玉重复：hp-badge 拆成只承担护甲

- 文本依据：同一张实拍，两张冷方卡（族王凌、文聘·竞）右上角都是「4/4」，与左下排的勾玉同时存在。
- 修复前现象：`.hp-badge` 一个元素兼两用——`hp/maxHp` 文本 + `armorPoints` 的 `+N`，
  勾玉已经在卡底排显示体力，再写一遍数字既重复又把武将名挤成折行。
- 改动：`client/src/pages/game/display-parts.tsx` 的 `GeneralPanel`：仅 `armorPoints > 0` 时渲染
  `.hp-badge.armor-only`，内容只有 `+N`；体力 x/y 保留在 `title` 里（悬停可查）。
  CSS 在 `GamePage.css` 第十一轮块补 `.hp-badge.armor-only` 的定位与配色。
- 验证：`_selectors-check` 的「武将名与勾玉同排」仍通过；样张三张座位卡右上角均无数字。

### 2026-12-11 F-373「手牌 4」占掉装备预留区高度：挂到卡左侧画成牌摞，明牌翻正面

- 文本依据：同一张实拍，武将名下方、装备栏上方还有一行「手牌 4」，下面接着就是三行空装备区，
  卡总高比勾玉 + 装备需要的多出一行。
- 修复前现象：`GeneralPanel` 里 `.general-hand-count` 是卡内一行文字；装备区一旦开始用起来，
  这一行挤掉的就是装备栏的高度，卡高随内容浮动。
- 改动：`client/src/pages/game/display-parts.tsx` 删掉 `.general-hand-count` 行，`HandPeek` 重写为
  `{ cards, revealedIds, count, absolute }`——`手牌 N` 标签 + `.peek-stack` 里若干 `.peek-card`
  （`.peek-back` 斜纹牌背 / `.peek-revealed` 纸色正面带花色点数与牌名）+ 余量 `.peek-more` `+N`；
  容器 `.hand-peek.peek-absolute` 用 `right:100%` 贴卡左边、绝对定位不参与行内布局，座位间距不变；
  `GamePage.tsx` 删掉 `peekAbsolute` 入参与 `.mine-unit` 里那块重复的 `<HandPeek>`，
  改由 `GeneralPanel` 自画。对手席的 `cards` 只投影明牌，数量必须单独传 `count={general.handCount}`。
  CSS：牌摞宽 32、叠放步进 -16、右对齐（字往左边长，不被卡描边压住）、标签用墨色
  （牌桌是浅纸色，纸色字读不出来）、`padding-right: 8px` 让虚线边与「+N」离卡描边留缝；
  相邻座位卡 `.general-panel + .general-panel { margin-left: 30px }` 给牌摞让位。
- 验证：`_selectors-check` 改写两条断言（「明牌在卡牌简表里单独描出」→「明牌在手牌摞里翻到正面」、
  「对手席简表绝对定位」→「手牌摞绝对定位贴卡左侧」）后 7 条全过；样张放大件
  `.batch/seat-v12f-zoom.png` 里文聘的摞中「♠7 杀」「♥2 闪」翻正面、余量「+1」，标签「手牌 5」不再被裁。

### 2026-12-11 F-374 左下装备区空槽写「空」：四行「武器 空 / 防具 空 / -1 空 / +1 空」全是噪声

- 文本依据：同一张实拍左下角，四个槽每行都在牌名位置写一个「空」字。
- 修复前现象：`equip-dock.tsx` 的 `text` 三元是 `card ? 牌名 : abolished ? '已废除' : '空'`，
  空槽也渲染 `.equip-slot-name`，四枚「空」把「这里还没牌」说得比牌本身还显眼。
- 改动：`client/src/pages/game/equip-dock.tsx` 改成 `card ? 牌名 : abolished ? '已废除' : ''`，
  并把 `.equip-slot-name` 改成 `{text && …}` 条件渲染。座位卡内的装备区本来就没写字，未动。
- 验证：`_selectors-check` / `_design-token-check` 通过；样张左下只剩「武器 / 防具 / -1 / +1」四枚标签。

### 2026-12-11 F-375 卡左侧的手牌改成「一张牌背 = 一张牌」：不再叠压、缩小、用 card-back 素材

- 文本依据：斗地主实拍 `20261211_071247_526.png`，族王凌（手牌 4）与文聘·竞（手牌 4）左侧是一根深色斜纹条，
  四张牌压成四道边，看不出是四张；SP赵云（手牌 5）同样是斜纹条，还多出「+1」。
  用户要求：牌背不要堆叠、可以缩小、要体现出数量、离武将卡再远一点、牌背用 `image/system/card-back.png`。
- 修复前现象：`.peek-card` 用 `margin-top: -16px` 互相压住一半，`width: 32px`；牌背是 CSS 画的斜纹
  （`repeating-linear-gradient` + 深色渐变），不是素材。`hand-peek` 与卡只隔 3px。
- 改动：
  - `client/src/pages/game/display-parts.tsx`：`HandPeek` 改成「牌背 = 手牌」，不再按 `count` 造条；
    明牌排在最前（`cards.filter(revealedIds)`），牌背补足到 `MAX_SHOWN = 10`，余量写 `+N`。
  - `client/src/pages/GamePage.css`：`.peek-card` 20×26、`margin-top` 归零；`.peek-back` 用
    `url('/image/system/card-back.png')` 铺满；`.peek-stack` 改 `display: grid` + `repeat(5, 26px)` +
    `direction: rtl`（一列 5 张，满列往左再起一列，两列封顶）；`.hand-peek.peek-absolute` 与卡留 10px；
    明牌正面 `.peek-revealed` 22×26，花色走 `SuitGlyph` 素材 + 点数、牌名两行各 10px；
    相邻座位卡让位 30 → 44。
  - 顺带删掉旧「卡牌简表」的三条遗留规则：`.hand-peek span { overflow: hidden; text-overflow: ellipsis }`
    （把每张牌背当成文字截断）、`.hand-peek .peek-revealed`（金色右边线 + 负 margin，明牌被染成金色且右移）、
    `.hand-peek { width: 58px; max-height: 110px }`。删完 `.peek-absolute` 丢了 `position: absolute`，
    一并补回，否则牌列会掉回卡的流式布局里把原画顶下去（样张上是这么暴露出来的）。
  - 矮屏适配里 `.hand-peek { max-height: 84px }` 会截断牌列，改成 `.peek-stack` 只留 3 行。
- 验证：`_selectors-check` 新增一条「手牌是一张一张摆开的（不叠压），牌背走 card-back 素材」
  （断言 `.peek-card` 没有负 `margin-top`、`.peek-stack` 是 grid、`.peek-back` 引了 `card-back.png`），
  8 条全过；`_design-token-check` 8 条过；`tsc` 在 `src/pages`、`checks/repo` 0 错；`vite build` 47.49s。
  样张 `.batch/seat-v18.png` / `.batch/seat-v18-zoom.png`：手牌 4 四张牌背、手牌 5 两张明牌（♠7 杀 / ♥2 闪）
  加三张牌背、手牌 19 十张牌背（两列）加「+9」，牌列与卡之间 10px。

### 2026-12-11 F-376 坞里的整句选项按钮一颗吃掉大半条坞：改成限宽折行、按文字自适应

- 文本依据：斗地主实拍 `20261211_081201_945.png`，族王凌【驳龙】的「选择一项」把两条整句
  （「令其交给你一张牌，然后其视为对你使用雷【杀】」/「交给他3张牌，然后你视为对他使用【酒】」）
  各铺成一条近半屏宽的按钮，两条叠起来占掉整条操作坞。
- 修复前现象：这些选项是 `<button className="btn btn-skill">`，落在 `.action-btns.action-dock` 里，
  只继承 `.action-btns .btn { white-space: nowrap } + min-height/padding/font-size`；
  文案是整句、又不许折行，按钮宽度就等于整句的固有宽度，坞被撑满。
- 改动：`client/src/pages/GamePage.css` 末尾追加
  `.action-btns.action-dock .btn-skill { max-width: min(460px, 100%); font-size: var(--text-16);
  padding: 6px 14px; line-height: 1.35; white-space: normal; text-align: center; }` ——
  宽度回到跟文字走，超过 460 才折行，字号与主操作按钮（出牌 / 取消 / 结束出牌）同级。
- 说明：同时试过把视角卡右栏的技能区改成两列等宽网格（一颗技能占满整行），
  但实拍里「强易」本来就是一条整宽按钮、龙胆 / 冲阵 / 飞扬是三枚小 chip，
  两列网格会把这批 chip 拉成半格宽，反而更糟，已撤回，只留坞这一处。
- 验证：`_selectors-check` 新增一条「坞里的整句选项按钮按文字自适应（限宽 + 允许折行）」，
  9 条全过；`_design-token-check` 8 条过；`tsc`（`src/pages`、`checks/repo`）0 错；
  `vite build` 38.55s。样张 `.batch/btn-v20.png`：两条整句选项缩到 355 / 300 宽并排成两行，
  「放弃」贴在第二行末尾。

### 2026-12-11 F-379 平衡池 PASSIVE 条件核验：忘隙 / 谦雅两处资敌，说盟 / 神速两处无条件发动

- 范围：平衡池 49 个 PASSIVE 里走「确认询问」的 24 个（`skill-activate-confirm.ts` 的
  `case` / 顶部 `if` 段），逐个对照 `generals.ts` 的技能文本。
- **修一：忘隙（`lidian_wangxi` / `lidian_jie_wangxi`）资敌**。
  - 文本：「当你对其他角色造成1点伤害后，或受到其他角色造成的1点伤害后，你可以与其各摸一张牌。」
  - 修复前：`if (state.deck.length > 0) confirm`——对方是敌人时也发，等于自己 +1、敌人 +1，
    团队净 0 还把牌递给对面（界版「摸两张交其一张」同理）。
  - 改动：按 `ctx.otherIndex` 的阵营分流，只有另一方不是敌人才发动。
- **修二：谦雅（`sunqian_qianya`）把牌交给敌人**。
  - 文本：「当你成为【杀】或锦囊牌的目标后，你可以将任意张牌交给一名其他角色。」
  - 修复前：确认后在 `ai-respond-targets.ts` 无专属分支，落到末尾兜底
    `const enemies = candidates.filter(isEnemy); pick = (enemies.length ? enemies : candidates)[0]`——
    这条兜底是为旋风、拆牌类写的「优先打敌人」，用在这里正好把牌递到敌人手上。
  - 改动：新增分支，只在队友里挑（手牌少优先、其次血少）；没有队友可选时 `decline`。
- **修三：说盟（`sunqian_shuomeng`）无条件拼点**。
  - 文本：「每个阶段结束时……你可以与一名角色拼点。若你赢，视为你使用【无中生有】；若你没赢，
    视为其对你使用【过河拆桥】。」
  - 口径订正（作者指出）：拼点是**双方各出一张，牌差本来就是 0**，不是「必然损一张」；
    赢 = 视为【无中生有】（净 +1），没赢 = 被拆一张（净 -1，且拆哪张可控）。
    拼点牌固定出最大点数那张（`ai-respond-branches` 的 `SKILL_SHUOMENG_CARD`），
    所以胜算就按这张牌算。
  - 修复前：`speaker.hand.length > 0` 就确认——手牌 1 张、最大点是 A 也照拼。
  - 改动：三条任一成立才发动——① 自己最大点数 ≥ 12（Q/K 基本稳赢）；
    ② 某个敌人手牌**全是明牌**（`knownHand`）且点数都小于自己，确保赢；
    ③ 自己不是被集火对象（`hp >= maxHp - 1`）且手牌 ≥2，输了也只亏一张可控的牌。
- **修四：神速（`xiahouyuan_shensu_1` / `_2`）把摸牌阶段白送**。
  - 文本：「可选一至两项：①跳过判定和摸牌阶段；②跳过出牌阶段弃一张装备牌。
    每选一项视为对一名角色使用一张无距离限制的【杀】。」
  - 修复前：`deck.length > 0` 就确认——每回合都跳摸牌换杀，手里本来有【杀】时
    等于用 2 张摸牌换 1 点额外伤害。
  - 改动：手里没有【杀】（摸牌阶段换一张杀才成立）或敌方有人 hp ≤ 1（能补刀）才发动；
    ② 还要求身上或手上有装备可弃。
  - 未动：②「跳过出牌阶段」在当前实现里是「弃装备换杀」，没有真的跳过出牌阶段，
    与文本不完全一致，属结算侧问题，留待单独核。
- 核过无需改动（条件与文本一致）：天妒（界版走基础 id）、遗计、天香（选目标落敌方的兜底正确）、
  弘援（`hongyuanDrawWorth >= 2`）、明哲、集智、恂恂、洛神、裸衣、谋溃 / 界谋溃（敌我分流）、
  鞬出（F-369 已修）、闭月、旋风（兜底优先敌人正确）、突袭界（手牌 ≥2 且敌方有牌）、
  界刚烈（选目标 `foes.length ? foes : pool`）、屯田、贞烈、秘计、激昂界线①、枭姬。
  智愚保留：摸一张是必得收益，只有颜色全同时才让伤害来源弃一张，净值仍为正。
- 验证：`_skill-confirm-policy.ts` 从 19 条扩到 29 条断言（忘隙 3 / 谦雅 2 / 说盟 2 / 神速 3），
  `npm run check -- skill-confirm` 全过；`npm run check -- ai` 只剩用户并行在途的
  `peach_keep_team` 空开关红项。
- 工具坑：本轮第一次跑 `check -- ai` 报 `ReferenceError: liftChongzhenBeforeDodge is not defined`，
  该函数在 `src/` 已 0 命中，是 `node_modules/.cache` 里过期的 bundle 造成的假崩溃。
  删掉 `node_modules/.cache` 重跑即消失——遇到「源码里找不到的符号」先怀疑构建缓存，别当引擎 bug 修。

### 2026-12-11 F-383 平衡扩展池核查：等于平衡池 + 12 名，新增武将里五处条件/选人不当

- 结构：`BALANCE_EXT_POOL_IDS` 60 名 = 平衡池 48 名 + 12 名（界陆逊、SP孙尚香、王基、沮授、
  王平、祖茂、丁奉、界马岱、凌操、乐进、蔡夫人、诸葛恪），**完全包含平衡池**。
  112 个技能（PASSIVE 62 / ACTIVE 23 / LOCKED 18 / LIMITED 5 / AWAKENED 4），
  其中新增 12 名只有 24 个技能；其余 88 个沿用 F-372 / F-379 的结论，不需要重核。
- 入口扫描报「6 个 PASSIVE 无 AI 入口」，新增的那个 `zhugeke_aocai`【傲才】是误判——
  它的入口在 `dodge-or-aoe.ts:181`（判断 `knowsSkill && !ctx.zhugeke_aocai_tried`），
  扫描脚本没有纳入这个文件。至此四个池子都不存在「整条技能没实现」的问题。
- **修一：骁果（`yuejin_xiaoguo`）对队友发动**。
  - 文本：「其他角色的结束阶段，你可以弃置一张手牌，令该角色选择一项：1.弃置一张装备牌且你摸一张牌；
    2.受到1点伤害。」
  - 修复前：`self.hand.length > 0 || equippedCards(self).length > 0` 就确认——「其他角色」包括队友，
    对队友发动等于逼队友弃装备或挨 1 点伤害。
  - 改动：按 `ctx.yuejin_xiaoguo_targetIndex` 判 `isEnemy`，只对敌方发动。
- **修二：窃听（`caifuren_qieting`）拿队友装备**。
  - 文本：「其他角色的回合结束时……你可以选择一项：1.将其装备区里的一张牌置入你的装备区；2.摸一张牌。」
  - 修复前：`ai-skill-option.ts` 的基础版分支只判「对方有装备」就选 `equip`；
    **界版 `caifuren_jie_qieting` 同一处一直带 `isEnemy`**，两版口径不一致。
  - 改动：基础版补 `isEnemy`，队友回合结束时改选 `draw`。
- **修三：进趋（`wangji_jinqu`）无条件发动**。
  - 文本：「结束阶段，你可以摸两张牌，然后将手牌弃置至 X 张（X 为你本回合发动『奇制』的次数）。」
  - 修复前：`payload.action = 'confirm'` 无条件——奇制 0 次时摸两张再弃到 0 张，
    等于把整个手牌扔光；X 小于当前手牌时也是净亏。
  - 改动：`X >= 1 且 X >= 当前手牌数`（发动后手牌 = X，净变化 = X - 当前手牌）才发动。
- **修四：引兵（`zumao_yinbing`）把装备也存进武将牌**。
  - 文本：「出牌阶段结束时，你可以将任意张非基本牌置于你的武将牌上；当你受到【杀】或【决斗】
    造成的伤害后，你移去一张『引兵』牌，然后摸一张牌。」
  - 修复前：确认条件把 `equippedCards(self)` 里的非基本牌也算作可存；选牌走通用兜底
    `lowestValueCards(pool)`，会从候选里取价值最低的一张——可能正是身上的武器/防具。
    存掉装备会**立刻失去它的距离/防御效果**，只换到受伤后摸一张。
  - 改动：确认只看手牌；`respondSkillPickCard` 新增 `zumao_yinbing` 分支，
    只从手牌里取非基本牌，取不到就 decline。
- **修五：连营（`luxun_jie_lianying`）浪费名额**。
  - 文本：「当你失去最后的手牌后，你可以令至多 X 名角色各摸一张牌（X 为你此次失去的手牌数）。」
  - 修复前：确认分支只置 `confirm`，没有给目标。结算 `confirmCaseLuxunJieLianying` 读
    `data.targetIndices`，空数组时退化成 `[targetGeneral]`——**只有自己摸一张，X-1 个名额白扔**。
  - 改动：按 `ctx.luxun_jie_lianying_max` 给出 `payload.targetIndices` = 自己 + 手牌最少的队友。
- 核过无需改动：谦逊（有手牌就躲锦囊）、良助（`healer` 是队友选「令其摸两张」，否则自己摸一张）、
  奇制（兜底优先敌人正确）、渐营（纯收益摸一张）、兵略（`ai-respond-targets.ts:870` 有分支）、
  绝地（`ai-skill-option.ts:1136` 有选项分支）、潜袭（牌堆与候选都非空）、傲才（`dodge-or-aoe` 有入口）。
- 验证：`_skill-confirm-policy.ts` 从 29 条扩到 37 条（骁果 2 / 进趋 2 / 引兵 1 / 连营 1 / 窃听 2），
  `npm run check -- skill-confirm` 全过；`npm run check -- ai` 只剩 `peach_keep_team` 空开关红项。
- 口径提醒（沿用 F-379）：这些技能按「团队净收益」判，不看单方牌数——连营、良助、遗计这类
  让别人摸牌的技能，价值在于把牌给最需要的人，而不是自己多一张。

### 2026-12-11 F-388 乱斗池第 4 批：变体独立实现核对——135 个变体全部有识别点

- 目标：确认「界版 / 精版文本里多出来的那条效果」不是只改文案、实际还在跑基础实现。
- **方法（先踩了一个坑）**：最初对 `_variant-text-data.ts` 的 70 条差异扫「这张卡 id 是否在引擎源码出现」，
  得到「零识别 0」——**这是假阴性**。`general-meta.ts`（配合表）、`general-archetypes.ts`（流派表）
  里登记了武将 id，会被当成「有实现」。把 `generals.ts` / `general-meta.ts` / `general-archetypes.ts` /
  `general-tags.ts` / `local-ai.ts`（AI 技能表）全部排除，只留结算层 359 个文件重扫，才拿到真实结果。
- **全量结果**：`generals.ts` 里 `_jie_` / `_jing_` 变体共 **135 个**，结算层零识别 **3 个**：
  - `lvbu_jing_wushuang`：靠 `hasSkill` 归一，界无双的「两张【闪】」在基础实现里本来就有；
  - `daqiao_jie_liuli`：流离的询问在 `card-play.ts` 里硬编码 `skillId: 'daqiao_liuli'`；
  - `zhugejin_jie_huanshi`：替换判定牌，与基础只差措辞。
  三条都是等价，不是缺实现。
- **抽检 6 个差异最大的**（文本多一整句或机制改写），实现都完整：
  - 奸雄（界曹操）：`respond-confirm-cases.ts:799` 取回伤害牌后**总是**再摸一张（与能否取回无关），
    并用 `shuzhiLimited` 记「每局限一次」；
  - 国色（界大乔）：`skill-use.ts:431`（①♦当乐）与 `:467`（②弃♦弃场上乐）两个选项都实现，
    两条路径结算完都摸一张；
  - 短兵（界丁奉）：`card-play.ts:1079` 的 `maybeDuanbingSplash` 按「本回合上一张牌的目标」
    取重合目标各 1 点伤害，目标完全相同则不触发；
  - 奋迅（界丁奉）：`skill-use.ts:1295` 用 `fenxunNoPenalty = isJie` 去掉基础的
    「未造成伤害则弃一张」——**这是界版比基础弱一条限制**，方向正确；
  - 遗计（界郭嘉）：`respond-confirm-cases.ts:833` 用 `guojia_yiji_anyHand` 让界版可以分配
    「任意手牌」而不是只能分配刚摸的两张；
  - 流离（界大乔）：命中 `card-play.ts` 的硬编码 id，属等价。
- **新增检查** `checks/engine/_variant-coverage-check.ts`（3 条，已登记清单）：
  ①变体解析数量 ≥100（武将表结构变了会先红，防止检查静默失效）；
  ②零识别集合必须是等价白名单的子集；③白名单不得过期（变体补了实现后要从清单删掉）。
  `npm run check -- variant-coverage` 2.0 秒全过。
- **结论**：乱斗池变体在「实现层」这一维是干净的，`SEPARATE_BASE_SKILL_IDS` 不需要扩充——
  现有 135 个变体靠「`hasSkill` 归一 + 结算处按 `generalId`/技能 id 分流」已经覆盖了文本差异。
  以后新增变体若只改 `generals.ts` 文案，新检查会红。
- 教训：**「某 id 在源码里出现」是最弱的一种证据**，元数据表、AI 权重表、元数据存档都会命中。
  判断实现是否存在，探针必须限定在结算层目录，且要显式列出被排除的文件名。

### 2026-12-11 F-387 限定技遗留 4 项收口：凶算选人 / 铭戒入口 / 尽瘁抢动 / 献州门槛

F-386 留了 4 条尾巴，这一条全部做掉。

- **凶算（族李傕，`lijue_guosi_xiongsuan`）**：文本「摸三张 + 可用一张【杀】，然后对一名角色造成 1 点伤害
  并**重置其一个限定技**」。引擎侧早就有 `maybeLijueXiongsuan`（准备阶段）与 `xiongsuanAskDamage`，
  但三段询问（主开关 / 附带【杀】/ 伤害目标）在 AI 侧**一条分支都没有**，全部跌到 `enemies[0]` 兜底。
  问题在于「重置限定技」是双向的：落在敌人身上等于把对方的限定技还回去，比不发动更差。
  - 主开关（`lijue_guosi_xiongsuan`）：只在「有**还没用过**限定技的敌人」（纯赚 1 点伤害）
    或「限定技已用完且体力 ≥2 的队友」（重置有价值）时打开，否则 `decline`
    （`decline` 在 `xuhuang-sp-skills.ts:225` 走 `continueFromPrepPhase`，是干净的跳过）。
  - 伤害落点（`lijue_guosi_xiongsuan_damage`）：未用限定技的敌人 → 能一击斩杀（hp≤1）的敌人 →
    已用限定技且体力 ≥2 的队友；都没有则放弃。
  - 附带【杀】（`lijue_guosi_xiongsuan_slash`）：只打体力最低的敌人，没有敌人就不选（可跳过）。
- **铭戒（族王允，`wangyun_zu_mingjie`）**：先确认两个选项都支持——①`mingjieExtraIndex` +
  `maybeMingjieExtraTarget`（单目标牌额外加一个目标），②`mingjieTargetIndex` + `maybeMingjieEndUse`
  + `wangyun_zu_mingjie_reuse` 选牌询问，都实现了。所以只缺报价：新增 offer，目标选体力最低的敌人，
  选项交给 `pickSkillOption` 兜底取第一项（`extra`，与文本里更有价值的那一项一致），
  注意 ①必须先有牌可出（`hand.length > 0`）。
- **尽瘁（蒋琬，`jiangwan_jing_jincui`）**：F-386 把它判成「只在统率三军有意义」，**这个判断是错的**——
  交换座次在所有模式里都是「抢动」：把自己换到更靠前的位置先手行动，价值与模式无关。
  代价是失去「当前体力 − 生息次数」点体力，所以门槛按代价定：**代价为 0（生息次数已攒够）
  且换完仍剩 ≥2 点体力**才发，换来的一定是提前行动而不是自杀。
- **献州（蔡夫人，`caifuren_xianzhou`）**：原门槛是「装备区有牌就报 42 分」，装备 1 张也交，
  换来的只有 1 点回血或 1 点伤害，等于把一局一次的限定技当普通技能用。
  改为按收益判断：`N = 装备张数`，满足「N ≥ 2 且（自己已掉血 或 有 hp ≤ N 的敌人可斩杀）」
  或「有可斩杀的敌人」才发。给牌对象仍走 `giftReceiver`（最需要牌的队友），不变。
- 验证：`checks/engine/_limited-offer-check.ts` 从 6 条扩到 **13 条**——新增铭戒、尽瘁两个入口断言、
  献州门槛断言，以及凶算 4 条行为断言（有未用限定技的敌人时发动 / 只剩已用的敌人时放弃 /
  伤害落点不重置敌人 / 优先打未用限定技的敌人），`npm run check -- limited-offer` 1.4 秒全过。
  `check -- skill-confirm` 52 条仍全过；`check -- ai` 唯一红项是 `peach_keep_team` 空开关
  （`_ai-experiments-check.ts` 的并行在途项，与本轮无关）；`tsc -b` 在本轮改动文件上 0 错。
- 教训：「只在某模式有意义」这种判断要用**机制**验证，不能按模式名想当然。
  尽瘁的表面是「换座次 = 统率专用」，实质是「提前行动」，而提前行动在任何模式都有价值。
  反过来，凶算这种「给目标一个好处 + 给目标一个伤害」的技能，必须先想清楚
  「好处和伤害落在同一个人身上时，对哪种目标净为正」，再写选人分支。

### 2026-12-11 F-386 乱斗池第 3 批：限定技 / 觉醒技的时机门槛——8 个限定技没有报价入口，追忆把三张牌送给敌人

- 范围：`BRAWL_POOL_IDS` 里 LIMITED **36** 个、AWAKENED **17** 个，共 53 个。清扫办法与前面几批不同：
  先查「AI 层有没有处理」，再谈门槛。脚本 `.batch/_brawl-limited.mjs` 对 53 个 id 扫 44 个 AI 文件，
  **必须排除 `local-ai.ts`**——那张表登记了全部武将技能，每个 id 都会命中，命中数不构成"有实现"的证据。
- 排除后 **17 个 NO-AI**，分两种：
  - **觉醒技 8 个**（德彰、潜心、渡江、勤学、成章、返势、昭讨、龙烬）：觉醒由引擎在满足条件时自动触发，
    AI 侧不需要决策，NO-AI 正常。
  - **出牌阶段限定技 8 个**（正朔、铭戒、雄乱、决仇、尽瘁、按祚、凶算、揭江）：**这是硬缺口**。
    乱斗池的限定技全部是 `local-ai-play*.ts` 里逐条手写的 `offer`，没有通用报价通道——
    这 8 个既没有 offer，也没有触发型询问，AI 拿到武将整局都不会主动发动，等于天生少一个技能。
- **修（补 5 个出牌阶段限定技的报价，门槛按文本收益定）**：
  - 揭江（SP吕蒙，`lvmeng_sp_jiejiang`）：减 1 点体力上限，把「克己」「博图」中的 1 改为 2。
    纯自我强化，`maxHp > 1` 就发，报 40。
  - 按祚（费诗，`feishi_anzuo`）：令一名角色 +1 点体力上限。只给自家人（含自己），
    选已损失体力最多的那个，报 36。
  - 正朔（韩杰，`huanjie_shi_zhengshuo`）：全场弃光手牌各摸四张。**手牌 ≤3 才净赚**，
    且敌方手牌总量 ≥6 才发（敌方弃得多才划算），报 38。
  - 雄乱（张绣，`zhangxiu_xiongluan`）：废除判定区与装备区，换本回合对一名角色的无限距离次数 + 封其手牌。
    代价是永久的，所以只在**自己装备 ≤1 张、手里 ≥2 张、存在 hp ≤2 的敌人**时当斩杀用，报 62。
  - 决仇（马岱，`madai_xing_juechou`）：距离1以内所有角色体力上限压到当前体力。
    自己也会被压，所以只在**自己满血**、且距离1内存在「上限 > 当前体力」的敌人时发，报 44。
- **修（选人资敌，1 处）**：追忆（界步练师，`bulianshi_zhuiyi`）是结束阶段触发的限定技，
  候选由 `turn-end-phase.ts:394` 的 `targetSelectOnActivate` 打开（所有其他角色），
  AI 没有选人分支 → 兜底 `enemies[0]`，**把「摸三张 + 回 1 点体力」整套送给敌人**。
  新分支只挑队友，按已损失体力、手牌少者优先；无队友则 `decline`。
- **核过不改**：
  - 献州（蔡夫人）：`giftReceiver(...)` 已经是「最需要牌的队友」，不是兜底；
  - 盟势（谋鲁肃）：已按「血少的队友回血 + 血多的敌人失血」配对；
  - 武烈（界孙坚）：只给自家人，没有队友就不浪费限定技；
  - 奋威（界甘宁）：`ai-skill-option.ts:647` 已按「伤害锦囊保己方、增益锦囊卡敌方」分流；
  - 决讨（曹髦）：选体力最低的敌方；
  - 劝封（羊徽瑜）：②是濒死保命（加 2 上限回 4 血），能发就发——已在 `aiAutoConfirm` 里；
  - 命定（张寓）、涅槃（谋庞统）、替身（张飞）：濒死/回血型，各有门槛判断。
- 验证：新增检查 `checks/engine/_limited-offer-check.ts`（6 条：5 个报价入口 + 追忆选人分支），
  已登记 `checks-manifest.json`，`npm run check -- limited-offer` 3.1 秒全过；
  `check -- skill-confirm` 52 条仍全过；`check -- ai` 3 条红项（定位表 `guozhao_shan`、乱斗池 5 个未登记、
  权重表死键）与本批无关，无新增红项；`tsc -b` 在本轮改动文件上 0 错。
- 遗留（下次接着做）：
  1. **凶算（族李傕）**：准备阶段限定技，摸三张 + 可用一张【杀】+ 对一名角色 1 点伤害并**重置其一个限定技**。
     最后一条是双向的——重置到敌人身上等于把敌人的限定技还回去，必须是「限定技已用掉的队友」优先，
     选人分支和报价都要新写，且报价时机在准备阶段（与出牌阶段报价不同入口）。
  2. **铭戒（族王允）**：选项 1 是给牌加目标范围、选项 2 是回收本回合用过的牌，先要确认结算里两个选项都支持。
  3. **尽瘁（蒋琬）**：交换座次，只在统率三军里说得通，单机乱斗无意义，可考虑按模式屏蔽。
  4. **献州门槛偏早**：`equippedCards(active).length > 0` 就报 42 分，装备 1 张也交，
     收益只有 1 点回血或 1 点伤害。属"用早了"而非"不会用"，改门槛要动分数，按约定等作者拍板。
- 教训：**「AI 侧 0 命中」不能直接当缺陷**，要先分清技能类型——觉醒技天然不需要 AI 决策，
  触发型被动有引擎询问，只有「出牌阶段主动技」才必须自己写 offer。反过来，
  查限定技是否存在，正确的探针是「在 `local-ai-play*` 里搜」，不是「全仓搜」。

### 2026-12-11 F-385 乱斗池第 2 批：被动技条件核验——8 处把收益送给敌方

- 范围：`BRAWL_POOL_IDS` 的 PASSIVE 技能（锁定技剔除后 353 个），按「询问上下文里带不带敌我判断」筛。
  脚本 `.batch/_brawl-passive-cond.mjs` 在 `skill-activate-confirm.ts` 里定位每个技能的确认分支，标出两类嫌疑：
  ① 无条件 `payload.action = 'confirm'`；② 只判 `state.deck.length > 0` 但技能描述含「其 / 其他角色 / 交给 / 获得 / 弃置」。
  共 **41 个**，逐个回代码定性。
- 判定口径沿用 F-379 / F-383：**问一句「这一下的收益落在谁身上」**。收益落在敌方就是缺陷，
  哪怕动作本身有正向效果（摸牌、回血、加护甲）。
- **修（确认分支缺敌我判断，6 处）**：
  - 清俭（谋夏侯惇，`xiahoudun_mou_qingjian`）：令**被弃牌的角色**拿回这张牌 + 自己摸一张。
    牌是从敌人手里掉的时，等于替对面把关键牌捡回去。改按 `ctx.xiahoudun_mou_qingjian_discarderIndex` 判 `!isEnemy`。
  - 樵拾（界夏侯氏，`xiahoushi_qiaoshi`）：与当前回合角色各摸一张，且手牌数不等则**本技能本轮失效**。
    当前回合角色是敌人时，既给对方补一张又把自己的技能搭进去。改按 `ctx.xiahoushi_qiaoshi_partnerIndex` 判 `!isEnemy`。
  - 法恩（界陈群，`chenqun_sp_faen`）：令刚翻面/横置的角色摸一张。被翻面、横置的多半是敌人（被打控制），
    补这一张正好抵消控制收益。改按 `ctx.chenqun_faen_spTargetIndex` 判 `!isEnemy`。
  - 联对（李婉，`liwan_liandui`）：令**上一张牌的使用者**摸两张。使用者是敌人时等于白送两张。
    改按 `ctx.liwan_liandui_targetIndex` 判 `!isEnemy`。
  - 从风（SP陆逊，`luxun_sp_congfeng`）①：「与使用者各摸一张牌」。原注释写「纯赚」，但使用者是敌人时
    是替对面补一张。改按 `ctx.luxun_sp_congfeng_userId` 判 `!isEnemy`（②弃牌那面本来就是只对敌人，不动）。
  - 悲歌（界蔡文姬，`caiwenji_jie_beige`）：判定四种效果（回血 / 摸两张 / 弃两张 / 翻面）**全部落在受伤角色身上**，
    自己还要弃一张。受伤的是敌人时等于替对方回血。改按 `ctx.caiwenji_jie_beige_victimIndex` 判 `!isEnemy`。
- **修（选目标层缺过滤，2 处）**：两者候选都是「所有其他角色 / 所有存活角色」，AI 没有专属分支，
  跌到 `ai-respond-targets.ts` 末尾兜底 `enemies[0]`——**优先把好处给敌人**。
  - 节钺（谋于禁，`yujin_mou_jieyue`）：结束阶段给一名其他角色 1 点护甲。新增分支只挑队友，
    护甲少者优先、其次体力少者；一个队友都没有则 `decline`（宁可自己留着也不给对面加防）。
  - 恢拓（曹叡，`caorui_huituo`）：令一名角色判定，红回血 / 黑摸牌。新增分支也只挑队友（含自己），
    按「已损失体力」降序挑缺血的那个；没有队友则 `decline`。
- **核过不改（误报）**：
  - 诱敌（周鲂）：已有 `ydFoe` 按「手牌最多的敌方」优先，兜底才退到任意角色；
  - 陷嗣（刘封）：兜底选人只挑敌人；
  - 承诏（董承）：拼点双方各出一张、牌差为 0，赢了白打一张无视防具的【杀】，输了无效果——能发就发；
  - 诈夺（赵云）：选人已按 `zdFoes` 过滤，敌人不足 2 名时 `decline`，不会从队友手里拿；
  - 补益（界吴国太）：`byDying === self || !isEnemy(...)` 已判；
  - 惶恐（族钟毓）：自身受伤触发，摸牌/弃牌全归自己；
  - 威风（星张辽）阳面：加伤的目标就是「被打的那个人」，选人走敌方优先。
- 验证：`_skill-confirm-policy.ts` 从 40 条扩到 **52 条**——节钺 2、恢拓 1、清俭 2、樵拾 2、法恩 2、
  联对 2、从风 2、悲歌 2（每条都成对：队友该发 / 敌人不该发）。`npm run check -- skill-confirm` 全过（2.1 秒）。
  `npm run check -- ai` 的 4 条红项（定位表 `guozhao_shan`、乱斗池 5 个未登记技能、权重表死键）是
  武将登记/权重表的并行在途缺口，与本批只碰 `ai-respond/*` 无关。
- 教训：这一批 41 个嫌疑里**真缺陷都长一个样**——技能描述里的「令其」「与其」「上一张牌的使用者」
  在实现层是一个可自由指定的角色集合，AI 只要没有专属判断就会落到「敌人优先」的通用兜底。
  所以筛查顺序应当是「先看候选集合有没有敌我过滤，再看确认分支」，两处任一缺失就足够资敌。

### 2026-12-11 F-384 乱斗池第 1 批：规模摸底 + 变体共用实现的能力核对 + 谦雅（界）越界触发

- 规模：`BRAWL_POOL_IDS` **380 名 / 778 个技能**（PASSIVE 355 / ACTIVE 209 / LOCKED 161 /
  LIMITED 36 / AWAKENED 17）。清单 `.batch/brawl-skills.txt`（`.batch/_pool-extract.mjs` 加 `brawl` 别名）。
  按这个量级，必须分层核查，不能逐将平推。
- **分层扫描 1（实现层）**：脚本 `.batch/_brawl-scan.mjs` 对 778 个技能逐个查「非 `generals.ts` 的引擎源码里
  是否出现该 id」，报 **10 个 0 命中**——全部是界版变体：`sunqian_jie_qianya`、`sunqian_jie_shuomeng`、
  `huangyueying_jie_qicai`、`jiangwei_jie_tiaoxin`、`jiangwei_jie_zhiji`、`chengong_jie_mingce`、
  `lvbu_jing_wushuang`、`xiahouyuan_jie_shensu`、`diaochan_jie_biyue`、`zhugejin_jie_huanshi`。
- **这个清单大半是误判**，逐个回代码确认后：
  - **已实现界版特性**（用别的通道，id 字面不出现）：
    - `diaochan_jie_biyue`：`respond-confirm-cases.ts:1799` 按 `ctx.diaochan_biyue_count === 2` 额外摸一张；
    - `xiahouyuan_jie_shensu`：走**后缀子 id** `xiahouyuan_shensu_jie`（`options.ts:1606`），
      支持 `one / two / three / all` 三项，含第三项翻面；
    - `huangyueying_jie_qicai`：`base.ts:170-174` 按 `generalId === 'huangyueying_jie'` 取消防具被弃；
    - `chengong_jie_mingce`：`auto-execute.ts:141` 的 `chengong_mingce_draw` 是「你与其各摸一张」；
    - `jiangwei_jie_tiaoxin`：`skill-use.ts:554` 按 `generalId === 'jiangwei_jie'` 放开目标范围限制。
  - **文本一致或语义等价**：`sunqian_jie_shuomeng`（文本完全相同）、`jiangwei_jie_zhiji`（「须回复或摸两张」
    与「选择一项」等价）、`lvbu_jing_wushuang`（走 `hasSkill` 归一，杀需两张闪）、
    `zhugejin_jie_huanshi`（替换判定牌，差异只是「用/打出」措辞）。
- **修：谦雅（界孙乾）越界触发**。
  - 文本对比：界版「当你成为**锦囊牌**的目标后」，基础版「当你成为**【杀】或锦囊牌**的目标后」。
  - 修复前：`maybeQianya(state, target)` 没有牌类型参数，`card-play.ts:1616` 的**杀目标路径**也直接调用，
    界孙乾被【杀】指定时同样能发动——比原文多给一条能力。
  - 改动：`maybeQianya` 增加 `fromSlash = false` 形参，界孙乾（`generalId === 'sunqian_jie'`）在
    `fromSlash` 为真时直接返回；杀路径传 `true`，其余 10 处锦囊调用点保持默认。
- **分层扫描 2（报价层）**：`.batch/_brawl-active.mjs` 查 262 个可发动技能（ACTIVE/LIMITED/AWAKENED，
  去掉锁定技）在 AI 报价侧（`local-ai-play*` / `local-ai` / `ai-skill-option` / `activation-preselect` /
  `ai-respond/*`）的出现情况，**只有 4 个不出现**：挑衅/志继/明策三个界版（归一走基础报价，已逐个确认）+
  界华佗青囊（走基础 `huatuo_qingnang`）。**乱斗池主动技在报价层没有硬缺口。**
- 验证：`_skill-confirm-policy.ts` 从 37 条扩到 40 条（谦雅界 2 + 谦雅基础 1），
  `npm run check -- skill-confirm` 全过。
- 后续批次计划（供下次接手）：
  1. **批 2**：PASSIVE 355 个按触发锚点分组核条件（伤害后 → 判定 → 摸牌 → 出牌 → 弃牌 → 回合结束），
     复用 F-379 / F-383 的「团队净收益 + 敌我分流」口径；
  2. **批 3**：LIMITED 36 + AWAKENED 17 的时机门槛（何时值得交限定技）；
  3. **批 4**：`SEPARATE_BASE_SKILL_IDS` 目前只有 5 条，其余变体全靠共用实现——
     再遇到「界版确实多一条效果」的，应补独立实现而不是只加登记。
- 教训：`id` 字面扫描只能当**线索**。变体可能（a）走 `skillBaseId` 归一、（b）用后缀子 id、
  （c）用 `ctx.*_count` 之类的附加字段、或（d）按 `generalId` 硬判断形态。四条通道任一存在，
  字面扫描都会报「无实现」，必须回代码确认后再定性。

### 2026-12-11 F-377 「出牌 / 结束出牌」38px 大按钮把工具行撑成三行：底边带被吃掉，手牌牌面被裁

- 文本依据：斗地主实拍 `20261211_091240_837.png`，工具行里「整理手牌（8）」只占一行高，
  右边「轮到你：② …」引导条一行、「出牌」「结束出牌」各占一行，三行叠起来把底边带撑满，
  手牌牌面只露出上半截，下沿被窗口裁掉。
- 修复前现象：`.hand-tools` 是 `min-height: 26px; height: auto; flex-wrap: wrap`，
  坞里的按钮被第十一轮那句 `.hand-tools .action-btns.action-dock .btn { min-height: 38px;
  padding: 0 24px; font-size: 16px }` 放到 38px，而 `.action-hint` 是 `max-width: 340px` 的 nowrap 长句，
  于是工具行换行成 3 行（≈110px）。底边带高度是固定的 `--hand-band-h`（clamp 184~204），
  工具行涨多少，手牌就从上面少多少，牌面 108~135px 排不下就被 `overflow: hidden` 裁下沿。
- 改动（都在 `client/src/pages/GamePage.css` 末尾「第十四轮」块）：
  - `.hand-tools { height: 30px; min-height: 30px; flex-wrap: nowrap }` —— 工具行定高、永不换行；
  - `.hand-tools .action-btns.action-dock { flex-wrap: nowrap; overflow: hidden }`，
    引导语与提示条 `flex: 0 1 auto; min-width: 0` + 省略号：排不下先压文字，不撑行高；
  - `.hand-tools .action-btns.action-dock .btn { min-height: 28px; padding: 0 14px;
    font-size: 14px; letter-spacing: 1px }`、`.btn-primary { min-width: 72px }`；
  - `.hand-main { min-height: 0; overflow: hidden }`、`.hand-cards { flex: 1 1 auto; min-height: 0;
    padding-top: 6px }` —— 牌面只吃工具行剩下的高度（184 − 8 − 30 − 2 − 6 = 138 ≥ 牌高 135）。
- 验证：`_selectors-check` 新增一条「工具行定高不换行、坞按钮收小」10 条全过；
  `_design-token-check` 8 条过；`tsc` 在 `src/pages`、`checks/repo` 0 错；`vite build` 50.28s。
  样张 `.batch/band-v21b.png`（放大件 `band-v21c-zoom.png`）：工具行一行放下「整理手牌（8）」+ 引导 + 出牌 + 结束出牌，
  手牌 8 张整张落在带子里、下沿贴带底。

### 2026-12-11 F-378 「轮到你：② 点选目标 → ③ 点『出牌』」这类常规操作提示整条撤掉

- 文本依据：作者看过第十四轮的工具行样张后指出「这种常规提示不必显示」；那句文案在实拍里
  本来也是被省略号截断的残句（「轮到你：② 点选目标（可选）→ ③ 点「出牌」；拖过目标松手…」）。
- 修复前现象：`action-guide.tsx` 在出牌阶段、己方视角、已选牌时渲染「轮到你了：② 点选目标（可选）
  → ③ 点「出牌」…」，未选牌时另有一条「③ 点「出牌」…」。两条都是动作说明而非状态信息，
  与「出牌 / 结束出牌」按钮重复，还占掉工具行的横向空间，逼着用省略号压缩。
- 改动：
  - `client/src/pages/game/dock/respond/action-guide.tsx`：删掉出牌阶段那段（含未选牌分支），
    函数只保留带状态的提示（无懈结算中 / 弃牌还差几张 / 选先行动武将 / 切响应武将）；
  - `client/src/pages/GamePage.css` 第十四轮块：`.hand-tools-dock { flex: 1 1 auto;
    justify-content: center }` —— 引导语撤掉后按钮组在剩余宽度里居中，不再贴右端；
  - `checks/repo/_selectors-check.ts` 新增一条，读 `action-guide.tsx` 断言两句文案都不在。
- 验证：`_selectors-check` 11 条通过（新条「出牌阶段不再渲染动作说明」）；
  `_design-token-check` 8 条、`_doc-links-check` 5 条通过；`tsc` 在 `src/pages`、`checks/repo` 0 错；
  `vite build` 21.14s。样张 `.batch/band-v22.png`（放大件 `band-v22-zoom.png`）：
  工具行只剩「整理手牌（8）」「出牌」「结束出牌」，中间不再有说明文字。

### 2026-12-11 F-380 界关羽【义绝】展示哪张手牌由引擎随机抓：改成目标自己选

- 文本依据：`generals.ts` 的【义绝】「令一名其他角色展示一张手牌」——展示是目标的选择，
  不是发起者或引擎替它决定。
- 修复前现象：界关羽对 AI 或玩家发动【义绝】，展示的那张牌是引擎随机挑的；玩家作为目标时
  连「我拿哪张去展示」都没得选，红的（送牌给关羽）还是黑的（自己非锁定技失效、不能用打手牌）
  全凭运气。
- 根因：`client/src/engine/game-actions/skill-use.ts` 的 `useCaseGuanyuJieYijue` 里
  `const yjShown = yjTarget.hand[randomInt(yjTarget.hand.length)]`，拿随机下标直接当展示牌，
  并且在同一函数里立刻结算红/黑分支。
- 改动：
  - `client/src/engine/game-actions/skill-use.ts`：弃置费用、记「已发动」后不再随机取牌，
    改为向目标压入 `SKILL_PICK_CARD`（`skillId: 'guanyu_jie_yijue_show'`、`mode: 'show'`、
    `candidateCardIds` = 目标手牌），红/黑结算整体后移；
  - `client/src/engine/game-actions/respond-confirm-cases.ts`：新增
    `guanyu_jie_yijue_show` 处理器（写法同 `machao_mou_tieqi_opp`）——校验只选 1 张且确在其手牌，
    红牌移给关羽并沿用原来的 `guanyu_jie_yijue_heal` 回血确认，黑牌写入
    `yijueNoSkillTurn` / `cannotUseHandTurn` / `yijueHeartBonusTurn` / `yijueHeartTarget`；
  - `client/src/engine/ai-respond-targets.ts`：AI 作为目标时优先交红色里价值最低的一张
    （红只是丢一张牌，黑要付「技能失效 + 不能用打手牌 + 关羽♥杀伤害+1」，明显更亏），
    不再落到通用兜底的「最低价值牌」。
- 验证：`npm run check -- skills-2b` 新增 8 条全过——「发动后请目标自己选一张手牌展示」
  「选牌询问落在目标身上、只给目标手牌」「目标选黑牌 → 按黑牌结算」「黑牌留在目标手里」
  「第二回合可再发动」「目标选红牌 → 该牌交给关羽」「AI 目标时同样先询问（不替它随机）」
  「AI 目标交红色那张、牌归关羽」；`engine-rules`、`legal`、`skills-2` 同批通过。

### 2026-12-11 F-381 刘焉【立牧】任何牌都能当【乐不思蜀】：限定♦牌并按新文本去掉「限一次」

- 文本依据：作者给出的新文本「①出牌阶段，你可以将一张♦牌当【乐不思蜀】对自己使用，
  并回复1点体力；②若你的判定区里有牌，你对你攻击范围内的其他角色使用牌无距离和次数限制」。
- 修复前现象：`generals.ts` 写的是「一张牌」，引擎也不看花色——♥/♠/♣ 都能当【乐不思蜀】；
  技能描述里没有「限一次」，引擎却按阶段限一次拦截（`limuUsedPhase`）。
- 根因：`client/src/engine/game-actions/skill-resolve.ts` 的 `runLiuyanLimu` 只校验「找得到这张牌」，
  没有花色判定；同时保留了 `general.limuUsedPhase` 的阶段拦截。
- 改动：
  - `client/src/engine/game-actions/skill-resolve.ts`：取牌后加
    `if (limuFound.suit !== CardSuit.DIAMOND) return { error: '【立牧】只能将♦牌当【乐不思蜀】' }`；
    删掉「本阶段已发动过【立牧】」的拦截（文本无限一次；判定区已有【乐不思蜀】的拦截保留，
    重复发动本来也过不去），`limuUsedPhase` 仍照旧写入供 AI 记账；
  - `client/src/engine/generals.ts`：文案「一张牌」→「一张♦牌」；
  - `client/src/engine/local-ai-play.ts`：AI 报价只从手牌里的♦牌中挑价值最低的一张，
    没有♦牌就不报价，避免拿别的花色去撞引擎报错。
- 验证：`npm run check -- skills-2` 新增一条「立牧：非♦牌不能当【乐不思蜀】」（♥牌被拒、
  手牌与判定区都不变），原有「放置乐不思蜀并回复1点体力」（费用牌改♦）、
  「立牧②：判定区无牌时仍受杀次数限制」「立牧②：判定区有牌时无距离与次数限制」全过；
  `engine-rules`、`legal`、`ai` 同批通过（`ai` 里 `_ai-experiments-check` 的空开关红是并行线旧红）。

### 2026-12-11 F-387 SP貂蝉【死志】「赢的拼点牌为红色」看的是貂蝉自己那张：赢家是对手时永远判定成黑

- 文本依据：`generals.ts` 的【死志】「你可摸两张牌并拼点：除非赢的拼点牌为红色，否则须重复此流程」。
  「赢的拼点牌」指的是**这一轮赢家亮出的那张牌**——貂蝉没赢时，那张牌在对方手里。
- 修复前现象：貂蝉与对手拼点、貂蝉没赢但对手亮的是♥/♦，流程仍判「不是红色」继续重复；
  只有貂蝉自己赢且自己亮红牌才会结束。
- 根因：`client/src/engine/game-actions/pindian.ts` 的 `case 'diaochan_sp_sizhi'` 固定读
  `initiatorCard`（貂蝉自己那张）判花色，没按 `won` 取赢家那张。
- 改动：`pindian.ts` 死志分支改为 `const szWinCard = won ? initiatorCard : opponentCard`，
  红色判定与日志都改用 `szWinCard`。
- 验证：`npm run check -- skills-10` 全过。原「没赢要重复」用例的对方牌由♥13改为♠13
  （旧用例其实正好把 bug 当成了预期），并新增「没赢但赢的牌是对手的红色，流程同样结束」。

### 2026-12-11 F-388 乱斗池新增谋刘璋（据土 / 仁善）、谋杨奉（逐波 / 挟势 / 歧抉）

- 文本依据：作者两段新武将文本。
  - 谋刘璋【据土】①「若你手牌数大于体力值，当你受到伤害时，你可以弃置一张红色牌防止该伤害」；
    ②「每回合结束时，若你本回合未受到过伤害且手牌数小于等于体力值，你可以摸两张牌」。
    【仁善】「每回合限X次，你可以交给一名手牌数不大于你的其他角色一张牌（X为你的体力值）」。
  - 谋杨奉【逐波】「每回合限一次，一名角色于其出牌阶段外造成伤害时，你可以失去1点体力并选择一项：
    1.你与其各摸两张牌；2.此伤害+1」；【挟势】「其他角色的结束阶段，若你手牌数与本回合开始时不同，
    你可以视为使用一张本回合进入弃牌堆的基本牌或普通锦囊牌」；【歧抉】限定技，救人回两血摸两张，
    并把「逐波」的「造成」改为「受到」（救的是自己时再改成「回合外造成或受到」且免去体力代价）。
- 实现要点：
  - `client/src/engine/game-actions/liuzhang-mou-skills.ts`：据土①走 `registerDamageInterceptHook`
    （同积善：命中即由询问接管，放弃时带 `skipJutu` 把这次伤害原样结算回去）；
    据土②`maybeLiuzhangMouJutuEnd` 由 `runEndPhaseSkills` 调用，`jutuDrawTurn` 去重；
    仁善是 `registerSkillHandler` 的主动技，次数记在 `renshanTurn/renshanCount`，上限 `max(1, hp)`。
  - `client/src/engine/game-actions/yangfeng-mou-skills.ts`：逐波同样走伤害拦截钩子
    （`skipZhuobo` / `zhuoboTurn` / `zhuoboFree` / `zhuoboMode`），两个分支分别是
    「自己与另一方各摸两张」和「伤害 +1」；挟势在 `runEndPhaseSkills` 里按
    `xieshiHandStart`（回合开始时的手牌数快照）判定，候选取自 `cardsDiscardedThisTurn`，
    用 `deps.handleBasicCard / handleTrickCard`（`initYangfengMouSkills` 注入）结算；
    歧抉走 `registerDyingQueueHook(30, …)`，回复后仍 ≤0 就 `enterDyingState` 重入。
  - 接线：`generals.ts`（武将定义 + `BRAWL_POOL_IDS` 归「给牌」「加伤」两档）、
    `pending-context.ts`（两包各自的 ctx 键）、`turn-start-phase.ts`（`xieshiHandStart` 快照）、
    `turn-end-phase.ts`（两处结束阶段调用）、`skill-packages.ts`（`initYangfengMouSkills`）、
    `skill-packs-load.ts`、`local-ai.ts`（`SKILL_SCORE` 五条）、`general-archetypes.ts`、
    `ai-wiring-baseline.ts`（两名武将登记，`POOL_ACTIVE_SKILLS` 209→210）。
  - AI：`local-ai-play.ts` 报【仁善】；`ai-respond/skill-activate-confirm.ts` 据土①②、挟势、歧抉
    各自的分支（挟势按弃牌堆里的牌面挑桃 / 杀 / 拆顺 / 决斗类）；`ai-skill-option.ts` 逐波的三选项。
- 验证：新增 `client/checks/engine/_checks-skills-12.ts`（30 条，覆盖「会不会问」「放弃后伤害有没有丢」
  「次数与条件是否按文本判」），`npm run check -- skills-12` 全过；
  `node scripts/run-engine-checks.mjs checks/engine/_general-probe.ts --generals=liuzhang_mou,yangfeng_mou --games=3`
  四技全部有触发（据土 58 / 仁善 25 / 逐波 43 / 挟势 43 / 歧抉 11，高置信零触发 0）；
  `core`、`wiring-gate`、`ai-b`、`legal`、`skill-confirm-policy`、`engine-rules`、`ai` 同批通过。
  `archetypes` 仍是并行线的红（闪系列 12 条新流派未登记子流派），与本条无关。

### 2026-12-11 F-389 结算页刷新后「胜利」变「败北」：终局结果单独存档

- 文本依据：用户报「我方胜利的对局，第一次进结算页面正常，页面刷新后却会变成『败北』」。
- 修复前现象：`GameOverPage` 的 `isWin = !hotseat && winnerFaction != null && winnerFaction === myFaction`
  三个值全取自 zustand 内存 store（无 persist）；终局时 `local-dispatch` 又 `clearResumeSave()` 清掉断点存档，
  刷新后 store 归零、存档也没了 ⇒ `isWin` 恒 false ⇒ 固定渲染「💀 败北」。
- 实现口径：终局时把 `{seed, mode, hotseat, myFaction, winnerFaction, state}` 写进
  `localStorage['sgsoffline.lastResult.v1']`（带 `version` 校验，`state.generals` 非数组视为无效）；
  结算页 store 优先、存档兜底；`initMatchStore` 开新局时清掉上一局结果，避免串局。
- 改动位置：新增 `client/src/engine/match-result.ts`（`LAST_RESULT_KEY` / `recordLastResult` /
  `getLastResult` / `clearLastResult`）；`client/src/engine/local-dispatch.ts`（`recordLocalResult` 包装 +
  认输分支、爬塔 `finishIfOver`、普通 `finishIfOver` 三处写入 + `initMatchStore` 清档）；
  `client/src/pages/GameOverPage.tsx`（`myFaction`/`winnerFaction`/`hotseat`/`seed`/`statsState` 改兜底）。
  存档读写刻意独立成模块：`local-dispatch.ts` 会牵进 `?worker&inline` 依赖，检查片直接 import 会解析失败。
- 验证：新增 `client/checks/repo/_gameover-result-check.ts`（9 条：读不到返回 null、写后可读回、阵营回填、
  刷新后按页面同一公式仍判胜、终局局面 6 名武将在册、版本过期返回 null、可被下一局覆盖、清档后为 null），
  已登记 `checks-manifest.json`，`npm run check -- gameover-result` 全绿；`npx tsc --noEmit` 无本批报错。

### 2026-12-11 F-390 蒋琬-竞【尽瘁】补「统率三军不影响行动顺序」并按文本补齐断言

- 文本依据：限定技，出牌阶段，你可以与一名其他角色交换位置且你失去 X 点体力（X 为你当前体力值 − 本局发动
  “生息”的次数。统率三军模式中，此调整不影响行动顺序）。
- 核验结论：实现口径原本就是新版——`useCaseJiangwanJincui` 取
  `Math.max(0, hp - jiangwan_jing_shengxi_count)` 记账后 `swapSeats` 换位再 `loseHp`；`swapSeats` 会重映射
  `activeGeneralIndex`、`fangquanFor`、`roundState.firstMoverFlankOrder/secondMoverFlankOrder` 与队列里的
  `targetGeneralIndex`，因此换位后行动顺序里的人员不变。缺的是描述括号与守护断言。
- 改动位置：`client/src/engine/generals.ts`（描述补「统率三军模式中，此调整不影响行动顺序」）；
  `client/checks/engine/_checks-skills-3.ts`（尽瘁段加 4 条）。
- 验证：`_checks-skills-3.ts` 全绿——换位 + 失去 X=3−1=2、限定技二次发动被拒、体力减生息次数为负时按 0 不掉体力、
  统率三军带 `roundState` 时换来换去「按下标取出的人」序列不变且座次确实交换。

### 2026-12-11 F-391 SP吕蒙【揭江】两套「已发动」标记不同步：AI 反复报价被拒 21 次

- 现象依据：自对弈 seed=4908（池 brawl）单局 21 次拒绝，全部是 `use_skill:lvmeng_sp_jiejiang`，
  理由「【揭江】已发动过」。
- 根因：`runJiejiang` 只认角色字段 `general.jiejiangUsed`，AI 报价读的是
  `general.usedLimitedSkills.includes('lvmeng_sp_jiejiang')`；确认响应只置 `jiejiangUsed`、从不写
  `usedLimitedSkills` ⇒ AI 永远认为可发动，每回合再报一次、每报一次被拒一次。
- 改动位置：`client/src/engine/game-actions/sunquan-sp-skills.ts`——`runJiejiang` 两套标记都判；
  `SKILL_ACTIVATE_CONFIRM|lvmeng_sp_jiejiang_use` 里把 id 追加进 `usedLimitedSkills`（去重，保留 `jiejiangUsed`
  兼容旧存档）。限定技「已发动」统一以 `usedLimitedSkills` 为准，与 AI 报价同口径。
- 验证：`checks/engine/_checks-sunquan-sp.ts` 新增「发动后记入 usedLimitedSkills（与 AI 报价同口径）」，
  该片全绿；同批种子 4900–4919 重跑 `.batch/bug-20261211-141241`：完成 20 / 拒绝 0 / 卡死 0 / 崩溃 0 / 超时 0。

### 2026-12-11 F-379 「整理手牌（7）」被拆成「整理手 / 牌（7）」两行

- 文本依据：斗地主实拍 `20261211_111210_848.png`，工具行最左那颗按钮里的六个字竖着排成两行。
- 修复前现象：`.hand-tools .btn` 只定了 `height: 20px; padding: 0 8px`，没写 `white-space`；
  按钮在 30px 定高的工具行里被 flex 压缩后，中文按字折行，按钮自己长到两行高，工具行跟着涨。
- 改动：`client/src/pages/GamePage.css` 第十五轮块 ——
  `.hand-tools .btn-tool { white-space: nowrap; flex: none }`。文案是固定的，本来就不该参与折行。
- 验证：`_selectors-check` 新增一条断言该规则存在；样张 `.batch/view-v23-band.png` 中按钮单行。

### 2026-12-11 F-380 技能询问把整段技能原文缀在后面，一条询问撑成两行

- 文本依据：同一张实拍，坞里写「发动【缮甲】？ 摸三张牌，然后弃置3张牌；依据弃置的牌获得对应的本阶段加成」；
  作者要求「这类说明一律去除，只保留『是否发动【缮甲】』」。
- 修复前现象：`respond-skill-activate-confirm.tsx` 第 34 行写文案、第 35 行又拼上
  `pendingCtx(...).description`，而 `.skill-confirm-label` 是 `white-space: normal`（1950 行，
  当年为了容下这串描述才改的），于是询问条占两行、坞被挤掉一半。
- 改动：
  - `respond-skill-activate-confirm.tsx`：文案改成 `是否发动【${skillName}】`，删掉 `description` 追加；
    技能原文仍可在技能面板与选项按钮的 `title` 上看到。
  - `GamePage.css` 第十五轮块：`.hand-tools .action-btns.action-dock .skill-confirm-label`
    改 `white-space: nowrap` + 省略号 —— 描述撤掉后不需要再折行，长句宁可截断也不撑高工具行。
- 验证：`_selectors-check` 新增一条（`确认文案必须是「是否发动【X】」且不再拼 description`）；
  样张 `.batch/view-v23-band.png` 里只有「是否发动【缮甲】」+ 发动 / 放弃。

### 2026-12-11 F-381 主视角卡：名字/身份移到立绘下方，勾玉顶上对齐立绘

- 文本依据：作者指出「右下角主视角武将图片下方有空位，将『曹纯』『地主』字样移到这里」，
  以及「右下角主视角勾玉，上边界与武将图片上边界对齐」。
- 修复前现象：`view-card.tsx` 把 `.view-name` / `.view-sub` 放在立绘右侧的 `.view-info` 首两行，
  立绘下方那块空白一直空着；右列被名字占掉两行，技能只能往下挤；勾玉列被名字推低一行，
  顶端和立绘顶边错开约 18px。
- 改动：
  - `client/src/pages/game/view-card.tsx`：新增 `.view-left`（立绘 + `.view-title`），
    名字与身份搬进 `.view-title`；`.view-info` 只留 `children`（技能）。
  - `GamePage.css` 第十五轮块：`.view-card .view-left` 竖排居中、`.view-title` 两行居中；
    `.view-card .view-gauge { align-self: flex-start; justify-content: flex-start }` ——
    勾玉列顶与立绘上边界齐平，「7/5」紧接勾玉下方，正好落在立绘下沿。
- 验证：`_selectors-check` 新增一条（源码里有 `.view-left` / `.view-title`，CSS 里勾玉 `align-self: flex-start`）；
  `tsc`（`src/pages`、`checks/repo`）0 错；`vite build` 54.34s；样张 `.batch/view-v23-card.png`。

### 2026-12-11 F-392 曹纯【缮甲】的弃牌数 X 恒为 3：`shanjiaLostEquip` 从来没有被写过

- 文本依据：`generals.ts` 的【缮甲】「摸三张牌，然后弃置X张牌（X为3减去你失去过装备牌的数量，
  使用装备牌除外）」。
- 修复前现象：不论曹纯被拆掉多少张装备，发动【缮甲】时永远询问弃 3 张（随机种子 514546684 里
  正是如此），X 只会让玩家多丢牌。
- 根因：`client/src/engine/game-actions/skill-hooks.ts` 的 `triggerShanjia` 读
  `general.shanjiaLostEquip ?? 0`，但全仓库只有这一处读取、没有任何写入点——字段永远是 0，
  X 恒等于 3。
- 改动：
  - `client/src/engine/game-actions/base.ts`：`clearEquipSlot` 增加可选参数
    `opts?: { byUse?: boolean }`，非 `byUse` 时给持有【缮甲】的角色累加 `shanjiaLostEquip`
    并写日志（装备区是「失去装备牌」的唯一出口：拆、顺、被技能移走、死亡都走这里）；
  - `client/src/engine/game-actions/card-play-tricks.ts`：`handleEquipment` 里新装备顶掉旧装备
    这一路改传 `{ byUse: true }`——文本明写「使用装备牌除外」，否则反复换装就能免费把 X 刷到 0。
  - X 用 `Math.max(0, 3 - lost)` 收口（`turn-action-phase.ts` 的 `shanjiaNoRangePhase` 重置逻辑不动）。
- 验证：新增 `client/checks/engine/_checks-skills-13.ts`（5 条）：无损失 X=3 / 失去装备累计 1 /
  失去 1 张后 X=2 / 使用装备顶掉旧装备不计 / 累计 3 张后 X=0 且不为负，
  `npm run check -- skills-13` 全过；`core`、`engine-rules`、`legal`、`ai` 同批通过
  （`_ai-experiments-check` 的空开关红是并行线旧红）。

### 2026-12-12 F-396 刺【杀】改成「被闪抵消后强制弃一张手牌，弃不出来这张闪就无效」：旧实现里没牌等于白挡

- 文本依据：刺【杀】牌面改为「当刺【杀】被目标角色使用的【闪】抵消后，其弃置一张手牌。若其无法弃置手牌，
  则此【闪】无效且其不能响应此刺【杀】」。
- 修复前现象：
  - 目标打出【闪】后弹出的「弃置一张手牌」可以点「放弃」，放弃等于白捡一次闪——文本里没有「可以」；
  - 目标手里一张牌都没有时，那张【闪】把刺【杀】完全抵消（不掉血），和新文本正好相反；
  - 装【八卦阵】的目标判红视为出闪后，根本不会问弃牌，白吃一次免伤。
- 根因：
  - `dodge-response.ts` 的 `handleDodgeSucceeded` 里刺【杀】分支只在 `targetGeneral.hand.length > 0`
    时插询问，没牌就直落 `handleDodgeSucceededAfterRemoval`，等于「闪有效」；
  - `respondStabDiscard` 允许 `action === 'decline'`，把牌面写死的代价当成了可选；
  - `judge.ts` 八卦阵判红那条路在 `dodgesReceived >= required` 后直接调
    `deps.handleDodgeSucceededAfterRemoval`，绕过「闪被抵消之后」的全部后续（刺【杀】弃牌、
    分敌清理、謇谔②），所以「视为出闪」和「手里打出的闪」走了两套结算。
- 改动：
  - `client/src/engine/game-actions/dodge-response.ts`：把 `handleDodgeSucceeded` 里 shift 之后的公共体
    抽成导出的 `afterDodgeCancelled(state, target, ctx)`（入参约定 DODGE pending 已出队）；
    `handleDodgeSucceeded` 只做 `shift()` + 调它；刺【杀】分支改为——手里有牌就无条件插
    `stab_discard` 询问（`count: 1`、`mode: 'discard'`、候选=手牌），一张都没有则
    `ctx.attackCard.unavoidable = true` + 日志「此【闪】无效」+ 直接 `applyStabSlashHit`。
  - `client/src/engine/game-actions/judge.ts`：`JudgeDeps` 的 `handleDodgeSucceededAfterRemoval`
    换成 `afterDodgeCancelled`，八卦阵判红成功改调它——「视为使用一张【闪】」与真闪共用同一份后续。
  - `client/src/engine/game-actions/skill-wiring.ts`：`initDodgeResponse` 注入 `applyStabSlashHit`；
    `initJudge` 改注入 `afterDodgeCancelled`。
  - `client/src/engine/game-actions/skill-response.ts`：抽出 `applyStabSlashHit`（士则 → 伤害 → 结算计数）；
    `respondStabDiscard` 拒绝 `decline`/空牌（「刺【杀】：须弃置一张手牌」），弃牌失败也按未弃牌结算。
  - `client/src/pages/game/dock/respond/respond-skill-pick-card-other.tsx`：`stab_discard` 不渲染「放弃」。
  - `client/src/engine/ai-respond-targets.ts`：`stab_discard` 单独分支，不做「交不出牌就 decline」的兜底。
  - `client/checks/engine/_skill-id-data.ts`：机制标签改写为新语义。
- 验证：`checks/engine/_checks-huatuo-sp.ts` 新增 ⑨a（八卦阵判红后仍须弃牌、弃后不掉体力）、
  ⑨b（空手八卦阵：不弹询问、照常掉体力）、⑩（`decline` 被引擎驳回、询问仍在、体力不变）共 7 条；
  `node scripts/run-engine-checks.mjs checks/engine/_checks-huatuo-sp.ts` 全过；
  `npm run check -- engine-rules huatuo skill-id legal`（5 项）、`_checks-ai`、`_checks-ai-b`、
  `npm run check -- dingfeng generals-shared modes`（18 项，含爬塔自对弈）、
  `npm run check -- skills-5 … skills-13`（9 项）全过；
  `npx tsc --noEmit` 仅剩并行线未跟踪文件（`_checks-shan18.ts` / `_probe-play.ts` / `_probe-stuck.ts`）的报错。
- 归属说明（不属本条）：`_checks-skills-4.ts` 的「崇信：目标需重铸一张」两条红，来自并行线的
  `skill-use.ts`（51 增 46 删，非本次改动）——直接调 `runYanghuChongxin` 能正常入队
  `yanghu_chongxin_recast`，经 `handleUseSkill` 之后询问被吞掉；`_ai-experiments-check` 的
  `peach_keep_team` 空开关红同样是并行线旧红。

### 2026-12-12 F-397 虚拟牌的距离与次数口径：只有技能原文点名了目标才免距离、免次数；【酒】的「每回合一张」对虚拟【酒】同样生效

- 口径（本次统一的判据）：
  - 技能效果里**点名了这张牌的目标角色**，且没有「无距离限制 / 不计入次数」之类的相反标注
    ⇒ 使用者对其使用此牌时**不受距离限制、不计入次数上限**；
  - 其余情况，**不论这张牌是实体牌还是技能转化出来的虚拟牌**，都受距离限制、都计入次数上限
    （出牌阶段一张【杀】、每回合一张【酒】）。
- 根因：`useVirtualSlash` 的 `noRange` / `noLimit` 是两个独立开关，此前按“谁的旧实现先凑出来”零散传，
  同一族技能里「点名了目标却只给了一半」「一个都没给」和「没点名目标反而给了 `noRange`」三种都有。
- 改动（`client/src/engine/game-actions/`）：
  - 同时补 `noRange + noLimit`（原文点名目标、两个开关都缺）：
    诱阙（`guanhai-skills.ts`）、诱进 / 密图（`pindian.ts`）、诈夺（`respond-target-pick.ts`）、
    诛害（`skill-asks.ts`）、平讨（`wangyun-zu-skills.ts`）、求心（`responses/control.ts`）、
    顽抗（`skill-response.ts`）、辟奇（`dengai-shan-skills.ts`）、眩惑（`options.ts`）、
    绝围（`card-play-tail.ts`，对原目标再次使用此牌）、荡尘（`zhugeliang-sp-skills.ts`，额外结算一次）、
    乘流（`wangjun-shan-skills.ts`，闪王濬的火【杀】）、忿肆（`skill-hooks.ts`）、伪溃（`skill-use.ts`）；
  - 只补 `noLimit`（已有 `noRange`）：密诏（`pindian.ts` 两处）、惴恐（`pindian.ts`）、
    陷嗣（`respond-confirm-cases.ts`）、勇略（`respond-tail.ts`）；
  - 只补 `noRange`（已有 `noLimit`）：射却（`xingganning-skills.ts`）、奋剑（`skill-resolve.ts`）；
  - **删掉** `noRange`：抚蛮（`responses/support.ts`）——原文只写「其将此牌视为【杀】使用」，没点名目标，
    远距离目标现在会按「无法使用【杀】」退回本人手里，也照常计入次数；
  - 诛害：原文「将一张手牌当【杀】或【过河拆桥】对其使用」点名了目标，所以不再拿攻击范围当门槛
    （原先不在范围就只能当【过河拆桥】）；
  - 秉纪（`skill-asks-branches.ts`）：补 `noRange`，同时把目标候选从「攻击范围内」放宽到
    `virtualSlashTargetIndices`（否则界面根本点不到远处目标）；
  - 眩惑需要 `options.ts` 里 `deps.useVirtualSlash` 的类型从 `{ label, nature }` 扩到带 `noRange/noLimit`；
  - 【酒】：新增统一入口 `drinkVirtualWine`（`base.ts`）——先过 `wineUsableThisTurn` 的额度，再同时写
    `wineDrunk` 与 `basicUsedThisTurn/ActualThisTurn`；接入承启（`skill-resolve.ts`）、
    笔心（`zhongyan-zu-skills.ts`，酒额度不足时把牌退回手牌）、匡谏（`lukang-shan-skills.ts`，同退回）、
    镇胆（`options.ts`，并把酒额度判定提到“记镇胆自己的每轮额度”之前，避免报错白占一次）。
    这样「加伤被下一张【杀】消费掉」之后，本回合仍然喝不到第二口。
- 明确保持不变（逐条对过原文，不是漏改）：
  - 只写「不计入次数限制」：先著、暴袭②、探锋（另带无视防具）；
  - 只写「无距离限制」：长标、斗阵·阴、激将、云影；
  - 写了「无距离与次数限制」：流矢（`liushi` 在 `useVirtualSlash` 内部置 `noAttackLimit`）、
    《知略》②的手牌杀；
  - 原文明确「有距离限制 / 计入次数」：仁德（界刘备）、竭战（界赵云，且写明计入次数）；
  - 未点名目标的转化牌照常受限：偕举、告变、见机、苟得、义烈、抚循、承启的【杀】、矫诏、侵凌、
    透髓、娴婉、相赴、领戍、纠思、神君、营盈、偕举以外的“视为使用一张【杀】”系列；
  - 用真实牌、目标由使用者现点：铭戒、乘流（本体）、奋威、渐营②、镇胆、贤膺。
- 验证：
  - `client/checks/engine/_checks-virtual-limits.ts`（新增 13 条）：抚蛮远距离用不出来且牌退回、不占次数；
    伪溃距离视为 1 且不计次数；秉纪远距离目标能进入结算且不计次数；承启第二次视为【酒】被拒、
    加伤被消费后仍被拒。`node scripts/run-engine-checks.mjs checks/engine/_checks-virtual-limits.ts` 全过；
  - `npx tsc --noEmit`：`src/` 干净（`checks/` 里仍有并行线未跟踪探针文件的报错）。
  - `npm run check`：新片已登记到 `client/checks-manifest.json`；全量只剩 `_ai-experiments-check` 那条「空开关都在待删清单里」（并行线在途，与本条无关）。

### 2026-12-12 F-398 标定探针：规则分差在候选区间上几乎不映射胜率（P1，已量出）

重做评分体系（方案 A）的第 1 步是「把分标定成胜率增量」，先做标定探针，不改任何默认值。

- 新增 `client/checks/engine/_score-dp.ts`（`npm run probe:score-dp`）：
  - 从自对弈截出牌决策点（`onSnapshot` 拿动作前局面 + `onDecision` 拿带 `act` 的候选）；
  - 每个点取规则分前 3 候选 + 分数最低的候选 + **真过牌**（`handleEndTurn`，与 AI 自己放弃出牌同一条路径）；
  - 同一批定牌世界（`sampleWorld` 同 seed）里各臂独立克隆、落下根动作后 `runSelfPlayLoop` 续跑到局终，
    **胜负即标签**（不用「搜索选了什么」——F-377 已证搜索只是复述规则）；同世界内两两作差，配对消掉局面方差。
- 实测（两批：种子 2400–2407 与 2500–2507；128 点 / 3132 次 rollout / 279 条候选对，每点 6 个定牌世界）：
  - 功率对照：最高分 vs 过牌 **+7.3%**（n=126，±4.3%，均分差 86.7）；最高分 vs 最差候选 **−0.0%**（n=32，±7.3%，均分差 100.3）；
  - 候选之间：Δ分 10–20 → +2.9%（n=41，±5.0%）；Δ分 20–40 → −3.1%（n=85，±4.3%）；Δ分 ≥40 → **−2.5%**（n=109，±3.6%，均分差 64.2）；
  - 全样本 ΔP = −2.2%（±2.2%），Spearman ρ = −0.037。
- 结论：这把 0–100 分的刻度实际只有「出牌 / 过牌」一个有效位——换成最高分候选比整回合过牌强 7.3%，
  但换成最差候选和换成最高分候选没有区别（100 分的分差，ΔP=0）。分差 60 分换来的胜率差在 ±4% 以内，
  而同一局面的不同定牌世界本身就能把结果翻过来。这解释了此前所有阈值 A/B 为什么都停在 50% 附近——
  不是方向错，是单条决策的胜率贡献小于改动能造成的差异。
  因此「重标定分数」不可行，A 的后续应走特征扩容（第 2 步），且 pairwise 训练要用回合级反事实而非单决策标签（第 3 步）。
- 坑：PASS 臂最初用 `resumeStalledTurn`，它在 ACTION 阶段是 no-op，等于让 AI 照旧打最高分那张，ΔP 假 0
  （首轮 64 点全零）。改用 `handleEndTurn` 后过牌对照才回到正值。

### 2026-12-12 F-399 乱斗池第二十批：SP罗宪【果毅】、刘辩【辖命】【虚尊】

按作者原文落引擎结算，两名武将进乱斗池（`BRAWL_POOL_IDS` 末尾）。

- 文本依据（`generals.ts` 为权威）：
  - 果毅：你失去过的牌的回合结束时，你可以根据失去牌类型数依次执行到某一项：1、卜算 3；2、摸牌 2；3、伤害 1；
  - 辖命：出牌阶段开始和结束时，你可以交给一名其他角色一张手牌；
  - 虚尊：锁定技，出牌阶段，当你使用一张牌后，你摸两张牌，然后若你的手牌多于体力上限的两倍，结束出牌阶段。
- 实现口径：
  - 果毅的「失去牌」按动作前后「手牌 + 装备区」的牌 id 差集记账，覆盖使用 / 弃置 / 被获得 / 被拿走；
    装备牌从手牌进自己装备区仍在集合内，不算失去（与定品同一口径）。类型只数基本 / 锦囊 / 装备三类，
    同一类型丢多张仍算一种；类型数 N 就从第 1 项执行到第 N 项。
  - 「卜算 3」= 看牌堆顶三张、任意张置顶其余置底，**不摸牌**，复用观星排列界面并用 `mode: 'busuan_nodraw'` 区分；
    排列完成后由 `continueAfterBusuan` 回调续接第 2/3 项（`SKILL_GUANXING_ARRANGE` 是全局响应，不按 skillId 分派）。
  - 第 3 项「伤害 1」的目标按**其他角色**取（不给自己开自伤口子），由 AI 报价挑敌方血最少的一位。
  - 辖命的两次询问分别挂在 `beginActionPhase` 与 `enterDiscardPhaseOrSkip`，同一阶段只问一次；
    确认后选目标 → 选一张手牌 → 交给对方，再按开始 / 结束分别回到出牌阶段或继续弃牌流程。
  - 虚尊用 `registerCardUsedHook`：只在出牌阶段、只对自己生效；摸两张后若手牌 > 体力上限 × 2 立即结束出牌阶段。
    【杀】会经 `dispatchCardUse` 与 `notifySlashSettled` 两次通知同一个 hook，用牌对象上的标记去重。
- 改动位置（`client/src/engine/`）：
  - 新增 `game-actions/luoxian-sp-skills.ts`（记账 + 结束阶段询问 + 三项结算 + 卜算续接 + 伤害目标响应）、
    `game-actions/liubian-skills.ts`（辖命两处询问链 + 虚尊 hook + `initLiubianSkills`）；
  - `game-actions/respond-simple.ts`：`RespondSimpleDeps.continueAfterBusuan` 与 `busuan_nodraw` 分支；
    `game-actions/skill-wiring.ts` 注入续接（读 `ctx.luoxian_sp_guoyi_kinds`）；
  - `game-actions/skill-core.ts` 在 `syncCardState` 里挂 `syncGuoyiLostKinds`；`turn-end-phase.ts` 挂 `maybeGuoyiEnd`；
    `turn-action-phase.ts` / `turn-discard-phase.ts` 挂辖命；`index.ts` 注入 `enterDiscardPhase`；
  - `generals.ts` 两名武将定义 + 池登记；`shared/src/types/general.ts` 五个新字段；
    `pending-context.ts` 三个带技能 id 前缀的上下文键；
  - AI 报价：`ai-skill-option.ts` 两个 case（果毅有类型数就发；辖命看手牌与阶段，回合结束不超上限就不给）、
    `ai-respond-targets.ts` 两条目标选择（辖命挑最缺牌队友、果毅挑血最少敌人）、
    `local-ai.ts` 的 `SKILL_SCORE` 三条（16 / 12 / 20）、`general-archetypes.ts` 两条流派。
- 验证：
  - `client/checks/engine/_checks-skills-14.ts`（新增 21 条，已登记 `checks-manifest.json`）：三类型记账、
    结束阶段询问、卜算 3 张、卜算后续接摸 2 / 伤害目标 / 实际扣血、两种类型只卜算+摸 2、一种类型只卜算、
    没失去过牌不询问、使用牌也算失去；辖命开始 / 结束两次询问与放弃、选目标、选牌、交付；
    虚尊用牌摸两张（无中生有先过无懈窗口再结算）、同牌重复通知只摸一次、超上限两倍结束出牌阶段。全过。
  - `node scripts/run-engine-checks.mjs checks/engine/_general-probe.ts --generals=luoxian_sp,liubian --games=4`：
    2 名武将 × 4 局 0 失败，果毅 38 次 / 辖命 51 次 / 虚尊 30 次触发，无零触发。
  - `checks/engine/_wiring-gate-check.ts` 7 条全过（基线补两名武将）；`_position-check.ts` 全过。
  - `npm run check`：全量只剩 `_ai-experiments-check` 的「空开关都在待删清单里」（`peach_keep_team`，并行线在途，与本条无关）。
  - `npx tsc --noEmit`：本批文件无报错（`checks/` 里并行线的 `_checks-shan18`、`_value-train` 等仍红）。
- 未做（留给后续）：两名武将的立绘条目（`src/data/generalImages.ts`）与方位标签行（`general-tags.ts`）尚未补，
  这两张表都由素材 / 标定数据生成，不手编。

### 2026-12-12 F-400 特征扩容（A 第 2 步）：19 维公开信息只值 1.05%，不过 2% 门；15 维重拟合也没有余量

重做评分体系的第 2 步是给评分模型加特征（15 维 → 34 维），本条目只做「值不值」，不改默认权重。

- 新增 `client/src/engine/ai-value-public.ts`：`PUBLIC_VALUE_FEATURES`（19 名）与 `publicValueFeatures(state, faction)`，
  全部归一到 [−1,1]、只读公开信息（`guessHand` / `teamView` / `threatLevel` / `getGeneralById`）。
  19 维：双方威胁和差、最大威胁差、剩余动作数差、己方杀/闪/桃/无懈供给、敌方杀/闪/桃/无懈风险、
  已明牌比例、牌堆杀密度、牌堆防御密度、攻击范围差、防具落位差、手牌体力比差、技能价值差、敌方手牌缺口。
  拆成独立模块是为了依赖图仍是一棵树（`ai-value` 原本只依赖 shared + deck-meta）。
- 接线：`ai-value.ts` 的 `VALUE_FEATURES` 尾部接 19 名（34 维）、`VALUE_WEIGHTS` 补 19 个 0、
  `NON_NEGATIVE_VALUE_DIMS` 加 12 个语义单向的维度、`valueFeatures` 尾部接 `publicValueFeatures`。**权重全 0，默认行为不变。**
- 评估口径修正（这一步比数字更重要）：`_value-train.ts` 原来按 `trace.prior` 取特征，而 `selfplay-step.ts` 先算 WARM、
  只有「人类没动、AI 动」的分支才改算 COOL —— 人类坐冷色时，冷色每一步都带暖色视角的特征却挂冷色标签，按局系统性错标。
  改为在 `onSnapshot` 当场对双方各算一次、按 `trace.faction` 取；切分改为 `splitByGame`（按 seed 分组、按胜负分层）。
  首轮 200 局因此报 holdout log-loss 1.3712 / 准确率 24.7%，修好后同规模回到 0.55 附近。
- 加上 `--fast`（关掉各档 rollout 的 patch）、`--holdout`、`--folds=K`（按局分层轮换 holdout，报折均值与均值标准误）、
  `--cache=<path>`（样本落盘复用，第二次评估不再重跑自对弈）、`--debug`。
- 实测（300 局，种子 5000–5299，单次切分）：现值 0.5342 / 15 维重拟合 0.5247（+1.77%）/ 34 维 0.5129（相对 15 维 +2.26%）→ 当时看着「过门」。
- 5 折复核（同一批 300 局）：折间 sd 2.99%，均值只有 **+0.63%**（3/5 折为正）→ 单折的 2.26% 是切法运气。
- 加到 1500 局重跑（种子 5000–6499，141645 行，5 折每折约 2.8 万行）：**+1.05%**（折间 sd 0.50%，均值标准误 **0.22%**，5/5 折为正）。
  逐折：0.91% / 0.98% / 0.37% / 1.75% / 1.22%。
- 同一批数据里的第二个读数：**15 维重拟合与现值打平**（逐折 0.5183 vs 0.5185、0.5468 vs 0.5421、0.5335 vs 0.5327、
  0.5062 vs 0.5058、0.5059 vs 0.5043，均值 0.52114 vs 0.52068，重拟合略差 0.09%）。
  也就是说现值那套权重已经在 15 维的最优点上，此前 P2 记的「重拟合 +9.26%」是旧采样口径（错标 + 奇偶切分）下的假象。
- 结论：加 19 维公开信息是**真效应但只有约 1%**（离 0 有 5 个标准误，离 2% 门差一倍），不够换取一次成对 A/B 的预算，
  权重保持全 0、模块与探针保留。配合 F-398 的读数（分差 60 分换不来 ±4% 外的胜率差），
  可以判定**评分模型不是一个「再加手工特征」就能修好的东西**：瓶颈在标签粒度（单条出牌决策的胜负贡献被定牌世界噪声淹没），
  不在特征数量，也不在权重拟合。A 的第 3 步要么换成回合级反事实标签，要么承认这一层已经到底、把预算挪回规则层。
- 未做：34 维候选权重没有走 `value:promote`（门禁未过，且 `value:promote` 目前要求权重文件维度 == `VALUE_WEIGHTS.length`，
  旧 15 维文件会直接报维度不符，尚未加补位兼容）。
- 顺带核过默认行为没变：`VALUE_WEIGHTS` 仍是 15 个原值 + 19 个 0（总长 34），点积逐位等于改动前，评分不可能变。
  `check:selfplay:fast` 的 `hashAgg` 现在是 `060e5574546eec4e`（warmWins=11 / coolWins=8 / failures=1），
  与上一条记录 `b4fbb28f4b916f5c`（12/7/1）不同，来源是并行线在同一天 01:41–01:42 改动 `base.ts` 与 `ai-memory.ts`
  （`ai-memory` 直供 `guessHand`，会改 AI 决策），与本条无关；失败局仍是既有的 seed 1018【骁果】。

### 2026-12-12 F-401 规则层普查：伤害牌目标每局能动 11 次，是唯一够格谈胜率的入口

评分层收口（F-398 / F-400 都否定）后，预算挪回规则层。规则层原来的门禁只有「分叉率 < 5% 直接丢」，
但从没量过每类决策到底有多高频。新增只读探针 `checks/engine/_rule-census.ts`（`npm run probe:rule-census`）：
关搜索跑 120 局（种子 7000–7119），只观测、不改决策（F-377 已证完整档采纳的就是规则首选）。

- 读数：

| 决策类别 | 频次（120 局） | 偏离口径 | 偏离率 |
| --- | --- | --- | --- |
| 单体伤害牌目标 | 3531（29 次/局） | 没打场上血量最低的敌人 | **38.7%**（差1 血 724 / 差2 467 / 差3 166 / 差4 10） |
| 打到同阵营 | — | 友伤 | 15 次（0.4%） |
| 弃牌 | 1794 | 决策里弃掉桃 / 无懈 / 闪 | 51.7% |
| 技能询问 | 2144 | 放弃 | 8.3%（流离 45.8% / 刚烈 22.1% / 反馈 17.3%） |
| `trick_target_card_pick` 负载被拒 | 9 次 | 引擎拒收后强制跳过 | 7.5% 的对局有 1 次 |

- 结论：`NEGATE_THRESHOLD`（2.5%）、`kill_expectimax`（0.9%）、`keep_aggro` 这些改动不是方向错，
  是**频次太低**——每局只碰一两次，4800 局也读不出胜率。伤害牌目标是 29 次/局 × 37% 偏离 ≈ 11 次/局，
  比上述三项加起来还多一个量级，是规则层唯一「分叉率远超 5%」的入口。
- 口径：38.7% 是**改动空间的上界**不是错误率——主帅/前锋权重、防具、距离、卖血技能都会让「打别的人」是对的。
  下一步要把目标评分拆成两层（击杀收益 + 到达代价）再量新旧口径的分歧率。
- 坑：trace 里的牌名走 data 层英文 key（`dodge` / `peach` / `negate` / `attack` / `thunder_slash`），
  用中文名匹配会得到「弃掉桃/无懈/闪 = 0」的假零（首轮普查踩到）。
- 未修（记一条待办）：`trick_target_card_pick` 的 9 次「首个负载被拒绝 → 放弃也被拒绝 → 强制跳过」，
  属于 AI 报出引擎不收的负载，与覆盖率同源，需单独定位是哪个技能在报。

### 2026-12-12 F-402 宝物牌（装备区第五槽）落地 5 张，界曹操【奸雄】改「伤害牌 + 本回合弃牌堆一张」，界许褚【裸衣】亮牌数改 X=空白装备栏

用户给的三条改牌口径一次落地：牌堆补宝物、两个武将换文本，宝物要真的能生效，所以先把「第五个装备栏」这层地基补齐（原仓库里 `EquipSlot` 只有四个槽、`EquipZone` 只有四个字段，没有任何宝物实现）。

**基础设施（先补，再谈效果）**

- `shared/src/types/cards.ts`：`EquipSlot` 加 `TREASURE='treasure'`，导出 `EQUIP_SLOT_ORDER`（武器/防具/+1马/−1马/宝物，五槽的唯一顺序来源）；`EquipmentCardName` 加 `muniu_liuma`/`yuxi`/`dinglan_pearl`/`liulong_canjia`/`zhaogu_mirror`；`EquipZone` 加 `treasure?`；`Card` 加 `underCards?`（木牛流马压着的牌）。
- `shared/src/types/general.ts`：`dinglanTurn`（每回合首次弃牌的记账）、`muniuPhaseKey`/`zhaoguPhaseKey`（本阶段去重）。
- `client/src/engine/cards.ts`：新增 `treasure()` 工厂；`buildTongshuai156` → `buildTongshuai161`（末尾加 ♦5 木牛流马、♣A 玉玺、♠2 定澜夜明珠、♥K 六龙骖驾、♦A 照骨镜，85:47:29）；`createDeck160` → `createDeck165`（161 + 闪电♠A/♥Q + 无懈♦Q + 藤甲♠2）；`DeckType` 保留旧存档值 `'tongshuai156'` 的兼容读法。所有调用点（斗地主/欢乐成双建局、各模式分片、大厅「156 张」→「161 张」）同步改名。
- `client/src/engine/deck-meta.ts`：`DECK_SIZE=161`、`DECK_BLACK_RATIO=80/161`、`JUNZHENG_BLACK_RATIO=82/165`，`DECK_META_TONGSHUAI161`/`DECK_META_JUNZHENG165` 改名并更新引用。
- 五槽硬编码点全部补齐：`ai-respond-helpers.EQUIP_SLOTS`、`general-playbook`、`turn-action-phase.DUFENG_SLOTS`、`respond-confirm-cases` 的 `equipSlots`、`rogue-skills.ROGUE_EQUIP_SLOTS`、`match-log` 的装备快照、`turn-manager.DUFENG_SLOT_NAMES`。
- UI：座位卡装备区与装备仓各加「宝物」格（`GamePage.css` 里宝物占整行，`.equip-slot` 高度 26→22px），展示名/字数统计/tooltip/塔防 `EQUIPMENT_LABEL` 各补 5 条（后两处是 `Record<EquipmentCardName,…>` 的类型硬约束）。

**五张宝物（新模块 `client/src/engine/game-actions/treasures.ts`）**

- 木牛流马（♦5）：伪技能 `equip_muniu_liuma`，与丈八蛇矛同一条「装备主动入口」。给一张牌 = 扣置（本阶段限一次）；给牌 + 目标 = 扣置后把宝物连同其下的牌移到该角色的空宝物栏；不给牌 = 把扣置的牌全部收回手牌。
- 玉玺（♣A）：`drawForTurn` 里 `+yuxiDrawBonus`（摸牌阶段多摸一张）；出牌阶段开始时 `maybeYuxiZhibi` 询问观看一名其他角色的手牌。
- 定澜夜明珠（♠2）：挂在 `registerDiscardBatchHook` 上，`dinglanTurn !== turnSerial` 才摸一张。
- 六龙骖驾（♥K）：写在 `game-state.getAttackRange` 里（不动 game-actions，避免反向依赖）；X=`countLiulongKings(allGenerals)`，持有者距离 −X、对手计算与他的距离 +X。
- 照骨镜（♦A）：`enterDiscardPhaseOrSkip` 里紧跟「屯储」之后挂询问，展示一张基本牌/普通锦囊并视为使用之，原牌进弃牌堆、另起 `${id}#zhaogu` 虚拟牌结算，结算完回弃牌阶段。

**落地口径（本仓库没有对应实体，按既有落地等价实现，写在这里备查）**

- 【知己知彼】本规则集没有这张锦囊 → 落成「观看一名其他角色的手牌」，结果写公开日志（与叛探同一条落地）。
- 木牛流马「如手牌般使用或打出」→ 用牌入口按手牌下标取牌、手牌区不能凭空多牌，落成「随时把扣置的牌收回手牌」。
- 照骨镜候选剔除【闪】、【无懈可击】、【借刀杀人】：前两张在出牌阶段结束时没有意义，借刀要两名目标。

**两个武将**

- 界曹操【奸雄】（`generals.ts` 文本 + `respond-confirm-cases.confirmCaseCaocaoJianxiong`）：先取回造成伤害的那张牌，再从 `discard` 里筛 `discardTurn === turnSerial` 的牌（排除伤害牌本身）给一次选牌询问 `caocao_jie_jianxiong_pick`，池空时只打日志；新增同 id 的 `SKILL_PICK_CARD` 应答（校验回合号后入手）。
- 界许褚【裸衣】（`confirmCaseXuchuJieLuoyi` + `turn-phase-flow` 的询问描述）：`EQUIP_SLOT_ORDER.filter(slot => !equip[slot]).length` 取代固定 3。

**AI 侧适配**

- `ai-respond-targets.respondSkillPickCard` 加 `caocao_jie_jianxiong_pick` 分支：候选在弃牌堆不在手上，通用池必为空、会退回 decline（引擎只收 1 张本回合弃牌堆的牌），所以直接从 `state.discard` 里按保留价值挑最好的一张。
- `ai-respond/skill-activate-confirm` 的裸衣估值改为「空白栏位 ≥2 才考虑」，避免 X=0/1 时白扔摸牌阶段。

**验证**

- `npx tsc --noEmit`：`src/` 全干净（剩余 3 处报错全在 checks 且与本条无关：`_checks-shan18.ts` 的 `BasicCardName.SLASH`、`_probe-play.ts` 的 `withPrior`、`_probe-stuck.ts` 的 `GeneralInstance.skills`）。
- 新增分片 `checks/engine/_checks-treasures.ts`（18 条断言，已登记 `checks-manifest.json`）：玉玺摸牌加成与知己知彼询问、六龙骖驾 X 与双向距离、定澜首次/第二次弃牌、木牛流马扣置/限一次/取回/移交、照骨镜询问与候选剔除【闪】、奸雄选牌应答与非本回合牌被拒。
- `checks/repo/_deck-check.ts`：161/165 张数、花色点数逐张对齐、85:47:29 与 85:50:30、黑牌基准分别对 161/165 校验，全绿。
- 裸衣断言按新口径重写（`_checks-engine-rules.ts`）：五栏全空 X=5 亮五张、装武器+防具后 X=3 只亮三张。
- 「四张手牌期望杀数」按 161 张牌堆重算（44/161×4=1.093，`_checks-ai-b.ts`）。
- `npm run check` 全量：只剩 `_ai-experiments-check` 的「空开关都在待删清单里」一项红，属并行线（实验开关账本），与本条无关。

**保持不变**

- 标准 108 张未动；斗地主/欢乐成双仍回退军争 165（只是编号从 160 变 165）；旧存档里的 `tongshuai156` 值继续可读。
- 装备区其它四槽的距离/防具/坐骑结算未改；宝物只在 `getAttackRange` 里加了六龙骖驾一段。

### 2026-12-13 F-403 SP庞统【过论】按钮缺失、星张郃【知略】两项选项被置灰（P1，已修复；种子 3280522102）

#### 文本

- 过论 `pangtong_sp_guolun`（generals.ts:2411）：「出牌阶段限一次，你可以展示一名其他角色的一张手牌，然后你可以用你的一张牌交换此牌。若如此做，交换前点数小的一方摸一张牌。」
- 知略 `zhanghe_xing_zhilue`（generals.ts:5670 附近）：「出牌阶段，你可以选择一项：移动场上一张牌；或摸一张牌，视为使用一张普通【杀】。两项各限一次；本阶段第二次发动后，手牌上限+1并失去1点体力。」

#### 修复前现象与根因

两个 bug 都不是结算出错，而是**入口/前置输入**把按钮挡死：

1. **SP庞统看不到【过论】按钮**。`skill-buttons.ts` 的 `ACTIVE_SKILL_IDS` 没有 `pangtong_sp` 这个 key，`ACTIVE_SKILLS_FOR('pangtong_sp')` 返回空表；技能于是只作为只读标签挂在视角卡上。引擎侧 `useCasePangtongSpGuolun`、交换询问 `SKILL_ACTIVATE_CONFIRM/pangtong_sp_guolun_swap` 都是通的，玩家无从发起。
2. **星张郃两项选项同时置灰**。`activation-preselect.ts` 把 `zhanghe_xing_zhilue` 同时登记进 `PRESELECT_TARGET_SKILL_IDS` 与 `PRESELECT_CARD_SKILL_IDS`。`game-state.activationInputsFor` 因此把「选哪一项」的询问当成「先选目标 + 先选一张手牌」的前置；该技能 default 分支又恰好要求手牌非空（`cards.length === 0` 时 `return null`），所以**有手牌**时客户端 ctx 才会带上这些前置字段，两项按钮在拿到目标与手牌前一直是 disabled。此前没有针对「选项询问不该带前置」的断言，空手牌夹具又把这条掩盖了。

只读探针（同一段代码，修复前后对照；修复前的手牌夹具为 2 张）：

```json
// 修复前
[SP庞统按钮表] []
[知略 客户端 ctx] {
  "skillId": "zhanghe_xing_zhilue",
  "options": [{ "action": "move", "label": "移动场上的一张牌" }, { "action": "slash", "label": "摸一张牌，视为使用普通【杀】" }],
  "targetSelectOnActivate": true, "minTargets": 1,
  "cardSelectOnActivate": true, "minCards": 1,
  "optionTargetCandidates": { "move": [0,1,2,3,4,5], "slash": [0,1,2,3,4,5] },
  "optionCardCounts": { "move": 1, "slash": 1 }
}

// 修复后
[SP庞统按钮表] ["pangtong_sp_guolun"]
[知略 客户端 ctx] {
  "skillId": "zhanghe_xing_zhilue",
  "options": [{ "action": "move", "label": "移动场上的一张牌" }, { "action": "slash", "label": "摸一张牌，视为使用普通【杀】" }]
}
```

#### 处理

1. `skill-buttons.ts` 补 `pangtong_sp: ['pangtong_sp_guolun']`，【过论】重新出按钮。
2. `PRESELECT_USE_TARGET_SKILL_IDS` 补 `pangtong_sp_guolun`：激活后的按钮栏直接提示「请选择一名角色（过论）」，未点目标时「确定发动」为灰，不再先点确定、再由引擎回一句「请选择目标」。
3. 从 `PRESELECT_TARGET_SKILL_IDS` 与 `PRESELECT_CARD_SKILL_IDS` 两份清单里删掉 `zhanghe_xing_zhilue`：选项询问本身就是 0 目标的「选哪一项」，目标与牌都在选项之后由引擎推 `SKILL_CHOOSE_TARGET` / `SKILL_PICK_CARD`（该技能已注册这两条应答），无需在选项前预选。

#### 风险

- 只改按钮登记与 UI 前置输入表，引擎结算、响应表、技能文本未动；`ACTIVE_SKILL_IDS` 仍是显式白名单，其他武将不受影响。
- 知略删掉两份清单后，选项点击走 `resolveSkillResponse` 命中已注册的 `SKILL_ACTIVATE_CONFIRM/zhanghe_xing_zhilue`，该分支已有用例覆盖（选「移动」后进选牌、装备移动、失去牌记录、第二次发动代价）。

#### 验证

- `_checks-skills-1.ts`：新增「SP庞统的【过论】进按钮表」（修复前返回空表必红）与「过论：交换询问只要选自己一张牌、不要目标」；过论原有 6 条仍绿。
- `_checks-skills-4b.ts`：原有「不带 mode 给出两项询问」用例补上 2 张手牌（修复前正是有手牌才会带前置），新增「选项询问不要求先选目标/手牌（两项按钮可直接点）」；「选「移动」后进入选牌」仍绿。
- `node scripts/run-checks.mjs skills-1` / `skills-4b` / `skill-buttons` / `skill-access`：全通过。
- `npx tsc --noEmit`：无输出（src 与 checks 均无新增类型错误）。

### 2026-12-13 F-404 主动技按钮漏登记成批补齐、公孙渊【怀异】选项被前置锁灰（P1，已修复；种子 3280522102 举一反三）

用户要求「举一反三」：同一颗种子下还有没有「明明能主动发动、按钮却点不动」的技能。

#### 文本依据

- 界甘宁【奇袭】「出牌阶段限一次，你可以弃置一名角色区域内的一张牌……」——直接点选目标即可发动。
- 界鲁肃【缔盟】、神甘宁【魄袭】、界简雍【巧说】、李严【督粮】、杨艳【选备】、费祎【晏如】、SP孙权【制衡】、SP吕蒙【揭江】、董白【连诛】、刘璋-谋【仁善】、费诗【按祚】、徐母【嚣獚】【☆挑衅】【☆严教】、张倪【捐往】、马伦【辩眉】、程畿【透髓】、向宠【维律】、胡班【晖云】、吴匡【联诛】均写明「出牌阶段，你可以……」。
- 公孙渊【怀异】「出牌阶段限一次，你可以展示所有手牌：若只有一种颜色，摸一张；若有两种，弃一种颜色，获得至多 X 名角色各一张牌」——选颜色发生在选目标之前。

#### 根因

1. **按钮表漏登记**。`skill-buttons.ts` 的 `ACTIVE_SKILL_IDS` 是显式白名单，这些技能在 `skill-use.ts` 里都有直接入口（`handleUseSkill({skillId})` 的第一步就是「请选择一名角色 / 至少一张牌 / 直接压询问」），但表里没有对应 key，`ACTIVE_SKILLS_FOR` 返回空，界面只剩只读标签。另有一处**指错 id**：`ganning_jie` 指向基础 `ganning_qixi`，界甘宁的实际技能 id 是 `ganning_jie_qixi`（带「弃黑牌复原」的界版实现）。
2. **【怀异】与【知略】同型**：`gongsunyuan_huaiyi` / `gongsunyuan_jie_huaiyi` 被登记进 `PRESELECT_TARGET_SKILL_IDS`，而它先推的是「弃红/弃黑」选项询问；`activationInputsFor` 于是给这条询问补上 `targetSelectOnActivate/minTargets:1`，两个颜色按钮在点目标前一直 disabled。

#### 处理

- `skill-buttons.ts` 补 18 个武将 key / 21 条技能 id（见下），并把 `ganning_jie` 改指 `ganning_jie_qixi`。
- `activation-preselect.ts` 从 `PRESELECT_TARGET_SKILL_IDS` 删除 `gongsunyuan_huaiyi`、`gongsunyuan_jie_huaiyi`（选色后再由引擎推 `SKILL_CHOOSE_TARGET`，`options.ts` 的 `huaiyiColorOption` 已在选色后自建候选）。
- `GamePage.tsx` 的 `activeSkillMaxTargets` 补 `lusu_jie_dimeng`（缔盟要 2 名其他角色，默认单目标上限会把第二个目标顶掉）。
- `checks/repo/_skill-buttons-check.ts` 的 `MUST_HAVE_BUTTON` 从 2 条扩到 23 条，把本批逐条钉住。

新增按钮（武将 / 技能 id）：

```
ganning_jie / ganning_jie_qixi      lusu_jie / lusu_jie_dimeng
ganning_shen / ganning_shen_poxi    jianyong / jianyong_qiaoshuo
liyan / liyan_duliang               yangyan / yangyan_xuanbei
feiyi / feiyi_yanru                 sunquan_sp / sunquan_sp_zhiheng
lvmeng_sp / lvmeng_sp_jiejiang      dongbai / dongbai_lianzhu
liuzhang_mou / liuzhang_mou_renshan feishi / feishi_anzuo
xumu / xumu_xiaohuang, tiaoxin, xumu_yanjiao
zhangni / zhangni_juanwang          malun / malun_bianmei
chengji / chengji_tousui            xiangchong / xiangchong_weilv
huban / huban_huiyun                wukuang / wukuang_lianzhu
```

#### 审计口径与剩余项

临时探针按「武将定义里的真实 ACTIVE 技能 id」逐条对表（不再用 baseId 反查武将，避免把 `xushu_jie_jianyan` 归到 `xushu` 这类误报），并对每个未覆盖技能在固定阵容里真调一次 `handleUseSkill` 看首步：

- 修复前：55 条 ACTIVE 技能没有对应按钮；
- 修复后：34 条，其中
  - 14 条引擎**没有** `useSkill` 入口（`佯北`/`纵适`/`同协`/`决讨`/`沉雅`/`简远`/`酣战`/`怀兵`/`修备`/`观骨`/`火厄`/`馈珠`/`调度`/`清忠`），走触发或事件，不该有按钮；
  - 8 条是「先选牌转化」用法（`流矢`/`妙弦`/`灼然`/`相赴`/`活墨`/`盟谟`/`营盈`/`叛探`），入口在出牌选牌链路；
  - 12 条受标记/势力/装备/多牌/次数限制，或要先选多张牌（`无前`/`神愤`/`蛮王`/`先著`/`再砺`/`力激`/`筑围`/`匡谏`/`摧锋`/`登难`/`攒和`/`观骨`），本轮未接，留待下一批。

#### 风险

- 只改按钮白名单、前置清单与单条目标上限；引擎结算与响应表未动，未登记技能的其它武将不受影响。
- 新增按钮都走「点按钮 → 选目标/选牌 → 确定发动」的既有链路，非法输入仍由引擎回错误提示，不会绕过校验。

#### 验证

- `checks/engine/_checks-skills-1.ts` 新增「怀异：选颜色不要求先选目标/手牌（两个颜色按钮可直接点）」，断言客户端 ctx 两个前置字段都不存在（修复前必红）。
- `checks/repo/_skill-buttons-check.ts` 的 23 条 `MUST_HAVE_BUTTON` 全绿（修复前这 21 条里任一条都会红）。
- `node scripts/run-checks.mjs skill-buttons` / `skill-access` / `skills-1` / `skills-4b`：全通过。
- `npx tsc --noEmit`（client）：无输出。
- 未跑全量 `npm run check`（并行线有已知红项），与本批无关的模块未触及。



### 2026-12-13 F-405 第二批主动技接线：选项询问解前置锁（摧锋/登难/维律/克己/联诛）+ 12 条受限主动技补按钮（P1，已修复；种子 3280522102 举一反三·续）

#### 文本依据

- 【摧锋】【登难】「限定技，出牌阶段，你可以视为使用一张唯一目标的伤害牌 / 非伤害类普通锦囊牌」——先选一项，再选目标（登难里无中/桃园/五谷根本不需要目标）。
- 【维律】「出牌阶段，你可以废除一个装备栏，令一名其他角色获得一张对应类型的装备牌并回复1点体力」——先废除哪个栏，再由引擎问交给谁。
- 【克己】「出牌阶段每项各限一次，选择一项：弃一张手牌获得1点护甲 / 失去1点体力获得2点护甲」。
- 【联诛】「出牌阶段各限一次，你可以将手牌数调整至 1/3/5」。
- 其余 12 条（无前、神愤、观骨、力激、筑围、匡谏、攒和、再砺、蛮王、摧锋、登难、先著）均写明「出牌阶段，你可以……」。

#### 根因

1. **同一把锁又锁住 5 个技能**。`activationInputsFor` 的规则是「询问带 options 时，只有献图/秉纪/SP孙权制衡/矫诏这四条允许叠前置」，其余一律不该带。但 [摧锋][登难][维律] 在 `PRESELECT_TARGET_SKILL_IDS`、[克己][联诛] 在 `PRESELECT_CARD_SKILL_IDS`，于是首条 `SKILL_ACTIVATE_CONFIRM`（就是「选哪一项」）被补上 `targetSelectOnActivate/minTargets:1` 或 `cardSelectOnActivate/minCards:1` + `optionCardCounts`（默认给每个 action 都记 1 张），所有选项在点目标/选牌前 disabled。登难的「无中/桃园/五谷」本来不需要目标，也被一起锁死。
2. **12 条受限主动技没有按钮**。它们首步由引擎推 `SKILL_CHOOSE_TARGET` / `SKILL_PICK_CARD`，或直接结算（神愤、攒和、联诛、摧锋、登难），但 `ACTIVE_SKILL_IDS` 没有登记，玩家连「点一下」的机会都没有。

#### 处理

- `activation-preselect.ts`：从 `PRESELECT_TARGET_SKILL_IDS` 删 `huangzhong_shan_cuifeng`、`huangzhong_shan_dennan`、`xiangchong_weilv`；从 `PRESELECT_CARD_SKILL_IDS` 删 `lvmeng_mou_keji`、`wukuang_lianzhu`。选项点击回到各自注册的 `SKILL_ACTIVATE_CONFIRM/<id>`，后续选目标/选牌由引擎补问。
- `skill-buttons.ts`：补 `lvbu_shen`（无前、神愤）、`zhongyan_zu`（观骨）、`liuzan`（力激）、`lukang_shan`（筑围、匡谏）、`feishi`（攒和，与按祚合并）、`menghuo_mou`（再砺）、`menghuo`（蛮王）、`huangzhong_shan`（摧锋、登难）、`zhanghe_shan`（先著，魏势力形态才显示）共 9 个 key / 12 条 id。
- `selectors.ts` 的 `SKILL_SELECT_LIMIT` 补 `menghuo_manwang: MANY`：蛮王要置任意张手牌，单选上限会让它只能置 1 张。
- 防回归：`_skill-buttons-check.ts` 的 `MUST_HAVE_BUTTON` 23 → 35 条；新增 `checks/engine/_checks-preselect-options.ts`（已登记 `checks-manifest.json`）——静态断言这 5 个 id 不在前置清单，运行时把 T/C 清单里每个有主武将的技能真点一次，凡是「首条询问带 options 且被补了 target/card 前置」就判红；另对 摧锋/登难/维律/克己/联诛 断言「点开必须直接拿到选项、不带前置」。

#### 审计口径

上一轮遗留的 12 条逐条读实现确认首步，再按「T/C 清单全集 × 真点一次 × 看客户端 ctx」扫了一遍，命中恰好 5 条选项锁（全部在本轮修掉），没有发现第 6 条。

#### 风险

- 只动按钮白名单、前置清单与一个手牌多选上限；五条技能的选项结算、目标/选牌后续询问均沿用原有注册响应，未改结算代码。
- 摧锋/登难 去掉目标前置后，点击选项 → 引擎再问目标；登难的无目标选项不再被目标卡住。
- 先著按钮受 `kingdomOnly:'wei'` 过滤：闪张郃是群势力，按钮默认不出现，转魏后才显示；引擎侧仍有「需魏势力」二次校验。

#### 验证

- 新增 `_checks-preselect-options.ts`：「选项型技能的 id 不再登记进前置清单」「前置清单里没有选项被前置锁死的技能（实测 105+ 条）」「这五条选项询问可以直接点」——修复前这三条均红。
- `_skill-buttons-check.ts` 35 条 `MUST_HAVE_BUTTON` 全绿（修复前任一新增条目会红）。
- `node scripts/run-checks.mjs skills-1 / skills-4b / skill-buttons / skill-access / preselect-options`：全通过；`npx tsc --noEmit` 无输出。
- 未跑全量 `npm run check`（并行线有已知红项）。

### 2026-12-14 F-406 第三轮复查：5 条「引擎能点、界面没入口」的主动技补按钮（种子 3280522102）

#### 文本

- 灼然 `xuncan_zhuoran`（荀粲）：出牌阶段限一次，选择一项：摸一张牌并展示一张手牌（洞烛）／回复 1 点体力（桃园）…（选项由 `runZhuoran` 按条件生成）。
- 营盈 `malun_yingying`（马伦）：出牌阶段，若手牌数不等于手牌上限，可弃至上限或摸至上限，视为使用一张【杀】。
- 叛探 `gaoding_pantan`（高定）：出牌阶段限一次，选一名其他角色的一张牌，然后选择一名角色，令其获得或弃置该牌。
- 流矢 `caoxing_liushi`（曹性）：出牌阶段限一次，将一张♥牌置于牌堆顶，视为对一名其他角色使用一张无距离与次数限制的【杀】。
- 妙弦 `ruanyu_miaoxian`（阮瑀）：出牌阶段限一次，将最后一张黑色手牌当任意一张普通锦囊使用。

#### 修复前现象

- 这五条技能在 `handleUseSkill` 里都有直接入口（`xuncan-skills.ts` 的 `runZhuoran`、`zhangni-skills.ts` 的营盈、`gaoding-skills.ts` 的叛探、`card-play-tail.ts` 的 `useCaseCaoxingLiushi`、`skill-use.ts` 的 `ruanyu_miaoxian`），但 `ACTIVE_SKILL_IDS` 里没有对应武将 key，`GamePage`／`play-dock` 也没有任何按钮或模式分支——玩家在出牌阶段根本发不起来，属于「明明能发动却没有按钮」。
- 全量探针（遍历所有武将的 ACTIVE 技能、跳过已接线的按钮表、固定阵容真调 `handleUseSkill`、并检查 id 是否出现在 `GamePage.tsx`／`play-dock.tsx`）复跑后只剩 17 条：14 条是时机技（由规则钩子 `askSkill` 主动推询问，已核实触发点：`pindian.ts` 的酣战/纵适/修备、`triggerJianyuanChenya` 的沉雅/简远、`liufeng-sp-skills.ts` 的怀兵等），3 条已有别入口（活墨走 `play-dock` 的三按钮、盟谟走无懈面板、相赴是「需要使用基本牌时」的响应型）。这五条是唯一剩下的真缺口。
- 另发现：流矢的目标是硬性输入，点按钮却没有进入选目标态，只会报「请选择【杀】的目标」；妙弦同理，必须先选那张黑色手牌。

#### 修复

- `client/src/pages/game/skill-buttons.ts`：新增 `xuncan`、`malun`（合并原有的辩眉）、`gaoding`、`caoxing`、`ruanyu` 五个 key。
- `client/src/engine/activation-preselect.ts`：流矢登记进 `PRESELECT_USE_TARGET_SKILL_IDS`（激活即进入选目标），妙弦登记进 `PRESELECT_CARD_SKILL_IDS`（激活即进入选牌）；灼然、营盈首步是 options，刻意不进这两份清单，避免重演 F-403/F-405 的「选项按钮被前置锁灰」。
- 妙弦的「必须是最后一张黑色手牌」仍由引擎校验（选错会提示），不在界面侧过滤，保持单一判定来源。

#### 验证（修复前会失败）

- `client/checks/repo/_skill-buttons-check.ts`：`MUST_HAVE_BUTTON` 35→40 条，新增上述五条；去掉按钮即红。
- `client/checks/engine/_checks-preselect-options.ts`：`MUST_SHOW_OPTIONS` 加灼然、营盈（夹具多给一张手牌，让营盈的手牌数≠上限），断言点开后直接拿到 options、且不带 `targetSelectOnActivate/cardSelectOnActivate`。
- 顺手修正 `_checks-skills-4b.ts` 的弘德段：引擎已把「令其弃置一张牌」改成目标自己挑（`pick-card-ask.ts`），旧断言「一次响应后手牌就少一张」本来就与实现不符；改成断言先推 `SKILL_PICK_CARD/buzhi_hongde_discard`，再由目标提交牌后手牌-1。
- `skill-buttons`、`preselect-options`、`skills-1`、`skills-4b` 全绿，`npx tsc --noEmit` 干净；第三轮临时探针 `_probe-remaining.ts` 已删除。

### 2026-12-14 F-407 神张辽【夺锐】选栏、猝袭二选一交给被猝袭者、跳过摸牌日志归因（种子 4171930799）

#### 文本

- 夺锐 `zhangliao_shen_duorui`：「锁定技，当你对其他角色造成伤害时，你废除其一个装备栏直到你的下个出牌阶段开始。」——废除哪个栏是神张辽的权利。
- 猝袭 `zhangliao_shen_cuxi`：「其他角色的回合开始时，你可以弃置一张牌，令其选择一项：1.跳过本回合的下个摸牌阶段并令你摸两张牌；2.受到1点伤害。」
- 宽释 `kanze_kuanshi`：选择一名角色保护，然后施加者跳过下个摸牌阶段。

#### 修复前现象

- 夺锐由引擎按 `weapon→armor→plus_horse→minus_horse` 的固定顺序自动挑第一个未废除的栏，神张辽本人既看不到选项也改不了；日志还写英文栏位名。
- 猝袭把被猝袭者的二选一直接简化成「一定跳过摸牌阶段」：日志明写「简化为放弃摸牌」，对方从未拿到 ①/② 的选择，更谈不上按局势选。
- 摸牌阶段把 `skipDrawNextTurn` 一律记成「因【宽释】跳过摸牌阶段」。宽释与猝袭共用这个标记，于是被猝袭的界周妃跳过摸牌时，日志错误地归因给宽释。

#### 修复

- `huanjie-skills.ts`：夺锐改为推一条 `SKILL_ACTIVATE_CONFIRM` 选项询问给神张辽本人，选项只列未被废除的栏（武器／防具／坐骑+／坐骑-）；新注册 `zhangliao_shen_duorui` 响应，按选项落实废除并写中文栏位日志。造成伤害处那段自动挑选改为调用同一个 `maybeZhangliaoShenDuorui`，删除重复逻辑。
- 猝袭确认后不再直接置跳过标记：改为给被猝袭者推 `zhangliao_shen_cuxi_choice` 的 ①/② 选择；①置跳过标记并让神张辽摸两张，②由神张辽对其造成 1 点伤害。
- AI 侧 `ai-skill-option.ts` 增加猝袭二选一策略：体力 ≤1 时选①保命，否则宁可吃 1 点伤害也不白送神张辽两张牌。
- `skipDrawReason`（`shared/src/types/general.ts`）：跳过标记带上来源技能名；猝袭写「猝袭」、宽释写「宽释」，`turn-phase-flow.ts` 的日志改用 reason，缺省回退宽释。

#### 验证（修复前会失败）

- 新增 `client/checks/engine/_checks-zhangliao-shen.ts`（已登记 manifest）：
  - 夺锐造成伤害后必须先出现 4 个栏位选项、选之前不废除；选防具栏后只废除防具栏，日志为「废除【界周妃】的防具栏」；已废除的栏不再进选项。
  - 猝袭弃牌后询问落在被猝袭者身上且有两个选项，未选前既不跳过也不摸牌；选①后跳过标记与 reason 为猝袭、神张辽摸两张；选②掉 1 点体力且不跳过。
  - 摸牌阶段分别以 reason=猝袭 / reason=宽释 跑 `runDrawPhase`，日志分别是「因【猝袭】跳过摸牌阶段」「因【宽释】跳过摸牌阶段」。
- `_checks-skills-4b`、`_checks-skills-2`、`skill-buttons`、`preselect-options` 全绿，`npx tsc --noEmit` 干净。

### 2026-12-14 F-408 神张辽后续：猝袭代价自选、废除栏真的不能上装备、阵亡清理（种子 4171930799）

#### 修复前现象

- 猝袭确认后仍由引擎替神张辽挑「最便宜的一张」弃掉，本人没有选牌机会。
- 夺锐把栏位记进 `abolishedSlots` 后，装备结算不看这个字段：界周妃被废除武器栏、防具栏之后照样能装备武器与防具；候选层也照样把这张装备标成可用。
- 废除栏里原有的装备不会离场，仍留在装备区。
- 这一刀直接把人打死时，夺锐的「选哪个栏」询问还挂在神张辽身上；阵亡者的废除栏也继续计入止啼①的摸牌数。

#### 修复

- 猝袭：`zhangliao_shen_cuxi` 确认后改推 `SKILL_PICK_CARD/zhangliao_shen_cuxi_pay`，由神张辽自己在手牌／装备区里挑一张弃置；付完代价才把 ①/② 交给被猝袭者。
- 装备栏：`handleEquipCard` 与 `legal-actions.cardUseInfo` 都拦废除栏——候选层直接标不可用，强行出牌返回「该装备栏已被废除，不能装备」。废除该栏时，栏里原有的装备按雄乱同口径进弃牌堆（走 `clearEquipSlot`，枭姬/逆首照常触发）。
- 致死伤害：`maybeZhangliaoShenDuorui` 在 `target.hp <= 0` 时不再入队；`handleDeath` 另外把挂在神张辽身上、指向该阵亡者的夺锐询问一并撤掉，并清空阵亡者的 `abolishedSlots`。
- 止啼①：只统计存活角色的废除栏。
- 界面：座位卡的装备格在废除时除虚线口子外再加一个「废」字角标（`.equip-abolished-mark`）；客户端视图本来就下发 `abolishedSlots`，这里补齐视觉断言。

#### 验证（修复前会失败）

- `_checks-zhangliao-shen.ts` 追加：猝袭先推自己的选牌询问、未付代价不结算；废除有装备的栏时装备进弃牌堆；废除武器栏后 `cardUseInfo` 不可用、`handleUseCard` 返回错误；1 血角色被这一刀打死不再入队；阵亡角色废除栏不计入止啼；`handleDeath` 撤掉夺锐询问并清空该角色废除栏；客户端视图带 `abolishedSlots`。
- `_checks-skills-4b`、`zhangliao` 全绿，`npx tsc --noEmit` 干净。

### 2026-12-14 F-409 夺锐装备栏按期恢复 + 单目标牌自动锁定唯一合法目标

#### 修复前现象

- 【夺锐】把装备栏记进 `abolishedSlots` 后没人摘：`maybeRestoreDuorui` 写好了却没有任何调用点，被废除的栏整局不恢复，神张辽的下个出牌阶段开始了也照旧。
- 出牌时只有一张牌能指到唯一一名角色（如【过河拆桥】【火攻】【乐不思蜀】只剩一名合法目标），选中牌后仍要再点一次目标，多一步操作。

#### 修复

- `beginActionPhase` 在放权/神速两个「跳过出牌阶段」判定之后调用 `maybeRestoreDuorui`：只有真正进入出牌阶段才恢复，按 `duoruiSeats` 把对应角色的栏位摘掉并写日志；阵亡者的条目直接丢弃。
- 界面新增 `soleLegalTargetFor`：选中一张牌时问引擎 `cardUseInfo().targets`，恰有一个合法目标就直接选中（仍要再点「出牌」）。群体锦囊、【借刀】（两段目标）、【铁索】（1-2 人）不参与；【杀】仅在当前上限为 1 时自动锁。

#### 验证（修复前会失败）

- `_checks-zhangliao-shen.ts`：废除武器栏后仍处废除态，调用 `beginActionPhase(神张辽)` 后该栏恢复且日志出现「【夺锐】恢复1个装备栏」。
- `_client-view-check.ts`：`soleLegalTargetFor` 必须用 `info.targets.length !== 1`、效果里必须 `autoTargetIndexFor(card) ?? soleLegalTargetFor(card)`，且排除【借刀】。
- `npx tsc --noEmit` 干净；`zhangliao`、`client-view` 检查全绿。

### 2026-12-14 F-410 神司马懿【完杀】改为「非濒死角色使用【桃】时可取消之」

#### 修复前现象

- 极略·完杀没有明确的发动时机：只要在自己的回合里有角色进濒死，就自动移去 1 枚“忍”，并让除自己与濒死者以外的角色不能出【桃】、非锁定技失效。本人既没被问，也无法选择不发动。
- 同一段逻辑还兼职「濒死期间压制非锁定技」，与界贾诩【完杀】混在一起。

#### 修复

- 文案改为：`当一名未处于濒死状态的角色于你的回合内使用【桃】时，你可以取消之。`
- 删除旧 `registerDyingWanshaResolver`（不再自动耗“忍”、不再封锁求桃、不再压制非锁定技）；`isSkillSuppressedByWansha` 只保留界贾诩。
- 求桃流程里新增拦截：非濒死角色在神司马懿回合内对濒死者使用真【桃】时，先给他一个「取消这张【桃】／不取消」的确认。取消则【桃】进弃牌堆、血量不变，求桃询问保留（还能用第二张）；不取消则原样结算，并标记这张牌不再重复询问。
- 不消耗“忍”；【极略】说明同步改为「鬼才/放逐/集智/制衡」耗“忍”、“完杀”不耗。
- AI：敌方角色的救援【桃】一律取消，队友的放行。

#### 验证（修复前会失败）

- 新增 `checks/engine/_checks-simayi-shen.ts`（已登记 manifest）：先问后结算、取消后牌进弃牌堆且血量不变、询问保留、不取消正常回血且不二次弹窗、濒死自救不问、非其回合不问、新版不再压制非锁定技。
- 同步改旧断言：`_checks-skills-2b`、`_checks-core` 原本断言「自动移去 1 枚忍 / 压制非锁定技」，改为「不耗忍、不压制」。
- `tsc --noEmit` 干净；`simayi`、`skills-2b`、`legal-check` 全绿。

### 2026-12-14 F-411 乱斗池第二十二批：新增 SP 曹冲 / SP 关平，界关平【龙吟】改口径

#### 新增

- SP 曹冲（2 体力 / 魏）
  - 称象：成为其他角色使用牌的目标时，可弃置至少一张“能四则运算出此牌点数”的牌（所选牌的点数各用一次，+ - × ÷ 与括号任意组合），取消任意个目标，然后摸两张牌。时机落在「指定目标之后、逐目标结算之前」，沿用【犷骜】的挂起—恢复写法：把这次用牌存进 `pendingChengxiangSpUse`，问完代价与要取消的目标后带 `__chengxiangSpResume` 重新进 `handleUseCardImpl`；恢复按座位下标取回使用者（同势力三人共用 playerId，用 playerId 会取错人并卡死），被拒则记 `chengxiangSkipTurn` 本回合不再询问。全部目标都被取消时牌离手进弃牌堆，不再产生效果。
  - 仁心：其他角色濒死时，可翻面并弃置一张装备牌，令其回复 1 点体力（与界曹冲共用濒死钩子，界版仍是「回复至 1 点」）。
- SP 关平（4 体力 / 蜀）
  - 义继：可将一张红色牌当【杀】使用或打出（`registerSlashConversion` + 出牌侧 `extra.yiji`）。
  - 龙吟：一名角色使用或打出【杀】时可弃一张牌令此【杀】不计入次数；红色【杀】则关平于回合结束摸一张，弃牌与【杀】同色则使用者再摸一张。欠账记在 `longyinSpEndDraws`，结束阶段一次结算。

#### 修改

- 界关平【龙吟】：去掉「弃同色牌让使用者摸牌」，改为「若此【杀】为红色，你（关平）摸一张牌」；并限定在「其出牌阶段内使用【杀】」。旧上下文键 `guanping_jie_longyin_color` / `_userIndex` 一并删除。
- 乱斗池加入 `caochong_sp` / `guanping_sp`；界面补 `guanping_sp_yiji` 的转化开关，AI 出牌候选与权重同步。

#### 验证

- 新增 `checks/engine/_checks-b22.ts`（已登记 manifest，14 条）：义继红牌当杀计入次数并离手 / 黑牌被拒 / 决斗中以红牌当杀打出；龙吟询问→自选牌→次数归零→红色与同色各记一笔→结束阶段摸两张并清空欠账；称象被指定后询问→付代价→取消目标（被取消的【杀】不再要【闪】）、净摸 2 张、唯一目标被取消时牌进弃牌堆。
- 探针：`--generals=caochong_sp,guanping_sp --games=6` 两将 0 失败（称象×56 / 仁心×16 / 龙吟×143）；`--generals=guanping_sp --games=12` 0 失败、义继×2（需红色非【杀】且本回合无真【杀】，低频属正常）。
- `npx tsc -b` 0 错误；`_wiring-gate-check`、`_context-keys-check`、`_skill-buttons-check`、`_variant-check`、`_checks-guanping-jie` 全绿；`_selfplay 20 --fast` failures=0（rejected=1，为既有 `ganning_shen_poxi_pick` AI 分支缺失，非本批）。
- 已知红：`_position-check` 的标签表缺 13 将（含本批两将）且哈希与源 xlsx 不一致——源表尚未补这 13 行，`gen-general-tags.mjs` 直接拒绝生成，未改动他人数据。

### 2026-12-14 F-411 完杀恢复“忍”消耗 + “视为使用【桃】”全部接入

#### 修复前现象

- 上一版把完杀做成免费取消，与「移去 1 枚忍发动极略」整体口径不一致。
- 只有手牌【桃】和龙魂红桃被拦，活墨、玄注、镇御、领戍、急救这些「视为使用【桃】」仍能绕过完杀。

#### 修复

- 取消一次【桃】固定移去 1 枚“忍”；没有“忍”时不弹询问、直接放行。极略说明恢复为“鬼才/放逐/集智/制衡/完杀”都需要移去 1 枚“忍”。
- 求桃分支统一接 `maybeSimayiWanshaCancel`：手牌【桃】、龙魂、领戍、活墨、玄注、镇御、急救都先问是否取消。
- 取消后：实体【桃】/龙魂牌进弃牌堆；活墨/领戍/玄注/急救不支付原牌，牌留在原区域；镇御不横置。拒绝则按原 action/cardId 原样续跑，同一张/同一次发动不二次弹窗。

#### 验证（修复前会失败）

- `_checks-simayi-shen.ts` 追加：取消后 renjieMarks 由 3→2；0 枚“忍”不弹询问且【桃】正常生效；活墨、急救的取消询问出现，取消后不回血、原牌保留、各扣 1 枚“忍”。
- `tsc --noEmit` 干净；`simayi`、`skills-2b`、`checks-core` 全绿。

### 2026-12-14 F-412 SP曹冲【称象】改为「先摸一张 + 玩家输入算式」，【仁心】改为「回复至1点」

#### 修改前

- 称象：成为目标后问「弃哪几张（预置方案）」，弃牌后摸两张再选取消目标——摸牌在弃牌之后、且与是否弃牌绑定。
- 称象的代价方案是引擎枚举好的前 8 个组合，玩家只能在里面挑，不能自己决定用几张、怎么凑。
- 仁心（SP）：回复 1 点体力。

#### 修改

- 称象文本与实现同步改为「当你成为其他角色使用牌的目标时，你摸一张牌，然后你可以弃置至少一张能四则运算出此牌点数的牌来取消任意个目标」。
  - 摸一张改成时机自带的锁定部分：一挂起就先摸，不依赖后面是否弃牌，也不可拒绝。
  - 代价改成玩家手写算式：算式里的每个数字就是一张要弃的牌（各用一次），引擎按分数精确运算校验 `+ - * / 与括号` 的结果等于此牌点数；结果不符或点数不够时询问保留、可改算式重交。
  - 校验通过后按算式里的数字**逐张**要牌：同点数有多张时由玩家自己挑，避免引擎替玩家决定弃哪张。
  - AI 没有输入框：`chengxiangAiPlan` 反解一条等价算式并连同具体牌一起提交（仍要过同一套点数对账），代价超过两张就不弃。
- 仁心（界 / SP 统一口径）：翻面并弃置一张装备牌，把濒死角色的体力**回复至 1 点**。

#### 验证

- `_checks-b22.ts` 扩到 21 条：先摸一张（净 +1）／算式结果不符被拒且询问留在队首／按 `3+4` 逐张要「点数 3」「点数 4」的牌／弃完进「取消目标」／按算式弃牌后不再额外摸牌／唯一目标被取消时牌进弃牌堆；仁心（SP）体力落到 1 点、翻面且装备已弃。
- 探针 `--generals=caochong_sp --games=6`：0 失败，称象×284、仁心×26。
- `npx tsc -b` 0 错误；`_variant-check`、`_checks-skill-text`、`_client-view-check`、`_wiring-gate-check`、`_context-keys-check` 全绿；`_selfplay 20 --fast` failures=0（rejected=1 为既有 `ganning_shen_poxi_pick`）。


### 2026-12-14 F-413 神司马懿【完杀】覆盖「视为使用【桃】」的剩余路径（嚣翻 / 奋剑②）

#### 修复前现象

- 【嚣翻】从牌堆底取出【桃】后直接按真实用牌结算，若神司马懿是当前回合角色，这张【桃】能绕过【完杀】直接救回濒死角色。
- 夏侯荣【奋剑】②自己 `recoverHp` 结算「视为使用一张【桃】」，完全不进求桃询问，因此也绕过【完杀】。

#### 修复

- 【嚣翻】：确认走 `handleRespond(..., {action:'peach'})`，与手牌【桃】共用同一条 `maybeSimayiWanshaCancel` 取消线；取消时实体牌进弃牌堆。
- 【奋剑】②：抽出 `applyFenjianPeach`；确认后若当前回合角色是带【完杀】且有“忍”的神司马懿，先把取消询问插到队首（`simayi_shen_wansha_fenjian`）。
  - 取消：移去 1 枚“忍”，移除【奋剑】确认询问，不回血，也不支付“本回合受伤+1”。
  - 不取消：按原逻辑回血并保留受伤+1代价。
- `pending-context.ts` 补 `xiahourong_fenjian_userIndex`。

#### 验证（修复前会失败）

- `_checks-simayi-shen.ts` 新增：嚣翻取出的【桃】弹取消询问；取消后不回血、牌进弃牌堆、扣 1 枚“忍”。
- 新增：奋剑视为使用【桃】时先弹取消；取消后不回血、扣 1 枚“忍”；不取消则正常回血且不扣“忍”。
- `tsc --noEmit` 干净；`simayi`、`skills-2b`、`checks-core` 全绿。

### 2026-12-14 F-414 【自守】【宗室】乱斗池新增刘表，并给牌表花色点数分布加上常驻断言

#### 修复前现象

- 刘表 `liubiao` 不在 `BRAWL_POOL_IDS`，武将表里没有 `自守` / `宗室` 这两条技能，选将池随机不到他。
- 牌表只断言了总张数（统率 161、去掉宝物 156），花色点数分布错位（某组 4 张、另一组 2 张）看不出来，直到 F-415 逐组核对才发现。

#### 新增武将

- 刘表 `liubiao`（4 体力 / 群 / 男性），加入 `BRAWL_POOL_IDS`（第二十三批）。
- **自守**：出牌阶段限一次，你使用的牌结算结束后，可获得牌堆中所有与此牌花色点数相同的牌；若如此做，本回合不能对其他角色使用牌；一张都没获得时视为未发动过。
  - 挂在 `registerCardUsedHook`（`dispatchCardUse` 结算结束后的 `runCardUsedHooks`），只对「自己出牌阶段 + 自己是当前回合角色 + 本回合未发动」发问；牌堆按 `suit + value` 整组取走，不挑单张。
  - 「本回合不能对其他角色使用牌」复用既有 `useOnlySelfTurn` 闸门，另用 `useOnlySelfSkillName` 让报错文案显示「自守」而不是「惴恐」。
- **宗室**：回合开始时，你可以防止本回合造成的伤害，且判定阶段或弃牌阶段的效果改为重铸一张牌。
  - 回合开始询问记 `zongshiTurn`（当前 `turnSerial`）与 `zongshiAskedTurn` 防重问；防伤走 `registerDamagePreventHook`，判定/弃牌两处分别插在 `continueTurnFromJudge`、`enterDiscardPhase`，用 `liubiao_zongshi_phase` 区分重铸后的收尾（判定接摸牌阶段、弃牌直接结束回合）。
  - 重铸只用 `removeCardFromHandOrEquip` 一次入弃牌堆（早先手工再 push 一次会让同一张牌在弃牌堆里出现两份）。
- AI：自守「牌堆同花色点数 ≥ 2 张就换，只有 1 张且手牌为空才换」；宗室「体力 ≤ 2 或手牌数 > 体力才发动」。

#### 牌表

- 先核对了现有牌堆的花色点数：统率 161（含 5 张宝物）为 ♠39 / ♥40 / ♣41 / ♦41，军争 165 为 ♠41 / ♥41 / ♣41 / ♦42，标准 108 恰为 27 / 27 / 27 / 27；三者每个花色 13 个点数均有牌、无缺号。
- 结构上：标准 108 的 52 组里 48 组是 2 张、4 组（♠2 / ♥Q / ♣Q / ♦Q）是 3 张；统率 161 把绝大多数组合补到 3 张，只剩 ♠A（决斗 + 古锭刀）仍是 2 张，5 张宝物把 6 组抬到 4 张；军争 165 多出的 4 张牌把 ♠A 补到 3、♥Q / ♦Q 到 4、♠2 到 5（含藤甲），因此 165 没有 2 张的组合，♠2 是唯一的 5 张。**未改动 `cards.ts`**：重排花色点数会连带改动 `_deck-check.ts` 的逐牌基准，属破坏性改动，需先定口径。
- 新增 `checks/repo/_deck-dist-check.ts` 把分布写成常驻断言：每花色 13 点数缺号 0 个；四花色张数差 ≤ 2；同花色点数份数上限 161 ≤ 4、165 ≤ 5、108 ≤ 3。

#### 验证

- 新增 `_checks-b23.ts` 16 条（自守 8：挂起、整组获得、闸门写入、对他角色用牌被拒、牌堆无匹配不问、未获得可再发动、一回合一次、放弃不消耗；宗室 8：回合开始询问、标记生效、防伤、判定重铸、重铸等于弃一摸一且不推进判定、弃牌重铸、不按手牌上限弃牌、未发动不重铸），全绿。
- `_deck-dist-check.ts` 9 条全绿；`_general-probe --generals=liubiao --games=6` 自守×126、宗室×207、失败 0。
- `_selfplay 20 --fast` failures=0、rejected=0；`_wiring-gate-check`（`PROBED_GENERALS` 补 `liubiao`）、`_archetypes-check`（流派表登记 `牌差/多摸牌`，449 条 / 牌差 105）、`_deck-check`、`_context-keys-check`、`_skill-map-check`（`map:anchors` 已刷新）、`_position-check`、`_skill-buttons-check` 全绿。
- 仍红且属素材缺口：`_images-check` / `_media-check`（`muniu_liuma`、`yuxi` 等新增宝物的插画与音效）。

### 2026-12-14 F-415 基建：统率 156 补成「52 组各 3 张」：`杀♣2` 挪到 `杀♠A`

#### 修复前现象

- 统率 161 去掉 5 张宝物后是 156 张 = 52 × 3，但实际只有 50 组正好 3 张：**♣2 有 4 张**（杀、八卦阵、仁王盾、藤甲），**♠A 只有 2 张**（决斗、古锭刀），一多一少凑出的 156。
- 根因是这 156 的标准+军争里，`杀♣2` 落在已经满编的 ♣2 上（军争 165 的 ♣2 本来就有 4 张），而 ♠A 少一张。

#### 修复

- `cards.ts` 的 `buildTongshuai161` 把 `slash(C, 2)` 改成 `slash(S, 1)`（杀♣2 → 杀♠A），其余一张不动，总数仍 156：♣2 回到 3 张，♠A 补到 3 张。
- `_deck-check.ts` 的 `TONGSHUAI_161` 逐牌基准同步把杀里的 `♣2` 改成 `♠A`；`deck-meta` 口径不用改（杀仍 30 张、仍是黑牌）。
- `_deck-dist-check.ts` 增两条常驻断言：**统率 156（不含宝物）每组合恰好 3 张**；**标准+军争 160 只有四组是 4 张（♠A / ♥Q / ♦Q / ♠2）**。

#### 附带核对（标准+军争 160）

- 160 逐张与官方「标准 108 + 军争 52」一致：无懈 7（♠J/♠K/♣K/♣Q/♥A/♥K/♦Q）、闪 24、桃 12、酒 5、火杀 5、雷杀 9、兵粮♠10/♣4、闪电♠A/♥Q、藤甲♠2/♣2、八卦♠2/♣2、骅骝♦K 都对得上；**唯一偏离是本次按指令改的杀♣2 → 杀♠A**（官方 ♠A 没有【杀】）。
- 标准 108 与官方标准包有 4 处替换（为凑 27/27/27/27）：♠A 是兵粮寸断而不是闪电、♥Q 是无懈可击而不是闪电（EX）、缺八卦阵♣2、♣Q 多一张兵粮寸断；因此切「标准 108」时同一牌名会出现不同花色点数，与 160 里标准那部分不衔接。是否按官方回填，待定。

#### 验证

- `_deck-check`、`_deck-dist-check`（11 条）、`_selfplay 20 --fast`（failures=0、rejected=0，hashAgg 因牌表变化更新为 `bc752d1f767aa754`）全绿。
- `npx tsc -b` 仍只红 `checks/repo/_skill-assert-coverage-check.ts` 的 `base`（他人未提交改动）。

### 2026-12-14 F-416 基建：主动技次数上限改由文本派生，界面计数 / 引擎裁决 / 阶段记账三处收口

#### 修复前现象

- 次数上限有三套互不相通的口径：界面只看 `general.skillsUsedThisTurn` 的条数（`view-skill-row.tsx`），引擎的规则计数写在 `skillUseCountsThisTurn`（`skill-limit.ts`，界面不读），而技能实现只有一部分会自己 `push` 到前者。
- 后果不是一个 bug，而是三个方向同时错：**发动成功但按钮永不灰**、**文本限两次而界面按 1 次灰**、**界面判定不可用而引擎照常放行**。这类问题无法靠打对局暴露——一局里同一技能自然只发动一次，「第 2、第 3 次该不该拒」几乎不出现。
- 全池探针（230 个主动技，跑通 137，其中 125 带文本静态上限）实测：界面计数缺失 **75**、按钮太灭 **8**、判灰后仍能发 **4**、上限可增长/可重置 2（非 bug）。

#### 修复

- 新增 `client/src/engine/skill-max-uses.ts`，界面与引擎共用同一个次数口径：`declaredSkillUses(description)` 从技能文本读「出牌阶段限 N 次 / 每轮限 N 次」；`hasDynamicSkillLimit` 识别「上限+1」「视为未发动」「改为“限两次”」「成功后本阶段可再次发动」「转换技」这类次数会变的写法，一律判**不确定**；`skillMaxUses` = 覆盖表 > 文本 > 99（99 = 界面不介入，交给技能自己的字段裁决）。
- `handleUseSkill` 结算成功后补记界面计数：发动前后比 `skillsUsedThisTurn` 的长度，技能实现自己记过就不补，没记才补一条原始 `skillId`。这样「限两次」的第二次仍会正常加一，不会被补记成一次就灰。
- `handleUseSkill` 入口按 `skillMaxUses` 做文本档裁决，`maxUses=99` 时跳过。文本必须按**原始 id** 取：`skillBaseId` 会把界评鉴 `xushao_jie_pingjian` 折成旧评荐 `xushao_pingjian`，按 base 取会读到旧评荐的「限一次」，把界评鉴第二次误拒。
- 计数从回合改成**阶段**（`skillUsesByPhase`，键为 `${currentPhaseKey}|${skillId}`）：文本写「出牌阶段限 N 次」是每个出牌阶段 N 次，而殿军 / 贵相 / 观微会在同一回合造出第二个出牌阶段（`currentPhaseKey` 带 `actionPhaseSerial`），按回合计数会把第二段误判成超额。`resetSkillUses` 同步清空。
- `view-skill-row.tsx` 删掉硬编码的 `MAX_USES` 表，改调 `skillMaxUses(skill.id, skill.desc)`。原表默认 1 是「文本没写次数也按一次」的根源：界刘备【仁德】只写「出牌阶段，你可以…」，按 1 灰掉后「连续给两轮牌」点不动。

#### 验证

- 新增 `checks/repo/_max-uses-sync-check.ts`（已进 `checks-manifest.json`）5 条常驻：覆盖表无死条目、界面次数不低于文本写明的次数、99 不掩盖文本上限、文本可解析出的主动技 ≥100、文本没写限次的不凭空限次。
- 探针复跑：**81 → 10** 条，剩下的是 7 条两段式技能（发动→选目标，`push` 发生在后续 action，探针只走单步）、2 条动态上限（捷思 / 盗书，非 bug）、2 条空发动（状态未变）。**真超发 0**。
- `npm run check -- checks-skills` 全绿（含怀异、荐言、评鉴、三陈、审时、扫奸、孤城、探锋这些被本轮改动直接影响的片）。
- `npx tsc -b` 全绿（顺带补了 `_skill-assert-coverage-check.ts` 里 `base` 的 used-before-assigned）。

#### 遗留

- 128 个主动技的 `maxUses=99`（文本没写次数上限），界面按钮不再变灰。其中「文本漏写次数」的那些要靠条款表逐批登记，不能靠这层兜住。
- 界面仍按**回合**读 `skillsUsedThisTurn`，引擎已按**阶段**裁决：同一回合出现第二个出牌阶段时，按钮不会重新亮（偏严，不会超发）。

### 2026-12-14 F-417 【矜谨】技能名用字与实现不一致，12 条断言被判零；卫境 / 款塞 / 陈情 补条款断言

#### 修复前现象

- 条款覆盖基线（`checks/data/skill-assert-baseline.json`）里 `qinlang_sp_jinjin`、`luzhi_weijing`、`qianzhao_kuansai`、`caiwenji_sp_chenqing` 四个技能都是「零断言」。
- 其中**矜谨其实早就有 12 条断言**：`_checks-core.ts` 4 条、`_checks-skill-asks.ts` 8 条，全部以「矜谨：」开头。但 `generals.ts` 里这个技能 `name` 写成「竲谨」——「竲」读 zēng（高也），「竲谨」不成词，而实现层注释、日志、`askSkill` 文案统一用「矜谨」。覆盖检查按「断言标签含技能名」判归属，一边「竲谨」一边「矜谨」永远对不上，于是判成零断言。
- 这不是断言缺失，而是**文本与实现不一致**本身：界面上技能名显示成生僻错字，而日志里打出来是「矜谨」，同一个技能两个名字。
- 另外三个确为零断言：卫境只有 `weijingRound` 计数、款塞只有 `kuansaiTurn` 与目标数判断、陈情只有 `chenqingRound`，都是「写了闸门但没有任何用例证明闸门真的关上」。

#### 修复

- `generals.ts` 把 `qinlang_sp_jinjin` 的 `name` 由「竲谨」改回「矜谨」，既有 12 条断言立刻被认领（id 未动，不影响存档与卡池）。
- 新增 `client/checks/engine/_checks-skills-15.ts`（已进 `checks-manifest.json`），17 条断言补四个技能真正缺的条款：矜谨每回合只问两次（第三次不问）、X ≥ 1；卫境同轮第二次被拒；款塞目标数小于体力值不问、不小于则问、同回合第二次不问；陈情濒死询问、确认后选另一名角色、被选者摸四张、随后要求弃四张、弃后手牌归零、同轮第二次濒死不问。
- `checks/data/skill-spec.tsv` 这 4 个技能的 7 条条款由 `pending` 转 `asserted`；`SPEC_UNASSERTED_BUDGET` 28 → 21。
- `skill-assert-baseline.json` 重建：零断言 93 → 87。

#### 验证

- `node scripts/run-engine-checks.mjs checks/engine/_checks-skills-15.ts` → 17 条全绿。
- `npm run check -- skill-spec` → 52 条 / 35 技能 / **已断言 31**、待补 **21**（改前 24 / 28）。
- `node scripts/run-engine-checks.mjs checks/repo/_skill-assert-coverage-check.ts --write-baseline` → 873 技能、零断言 **87**（基线 93）。

#### 遗留

- 条款表仍有 21 条待补（`partial`/`pending`），按技能逐批压，不动预算不会松。
- 同一类「name 与断言标签用字不一致」可能还有：覆盖检查只认标签里的技能名，一旦有人把 `generals.ts` 的名字改一版繁简或同音字，整片断言会集体失效。后续可在 `_skill-spec-check` 里加一条「技能名不得与代码/注释里的写法分叉」的粗检。

### 2026-12-14 F-418 基建：条款表第二批补断（革制 / 慨公 / 神速 / 赈赡），待补 21 → 17

#### 修复前现象

- 这四个技能的「XX 限一次」都只用自有字段记账（`gezhiTurn` / `kaigongTurn` / `shensuUsedRound` / `zhenshanUseTurn`），不写 `skillsUsedThisTurn`，所以界面、探针、对局三条路都碰不到闸门：按钮不看这些字段，探针只走主动技，对局里同一回合自然只发动一次。
- check 层也够不着：`dealDamage` 只扣血、不跑技能钩子；`handleUseSkill` 覆盖不到「受到伤害后 / 回合结束后 / 需要使用基本牌时」这类被动时机。条款表里这 4 条只能停在 `partial`。

#### 修复

- `game-actions/index.ts` 补几个 re-export：`triggerExpansionDamageHooks`、`maybeGezhi`、`triggerKaigong`、`maybeShensuTurnEnd`、`applyZhenshanResponse`。必须从聚合入口拿——从 `game-actions/<叶子>` 直接 import 会早于聚合入口求值，顶层 `registerAutoExecute` 踩到未初始化的 `AUTO_EXECUTE_HANDLERS`（`Cannot set properties of undefined`）。
- 新增 `client/checks/engine/_checks-skills-16.ts`（已进 manifest）9 条断言，全部做**闸门两侧**：字段未占时问、字段已占时不问。神速要额外清 `shensuAskedTurn`，否则第二次是被「本回合已问过」的防重入位挡住，而不是被「每轮限一次」挡住，会假绿。
- 条款表 4 条转 `asserted`；`SPEC_UNASSERTED_BUDGET` 21 → 17。

#### 验证

- `node scripts/run-engine-checks.mjs checks/engine/_checks-skills-16.ts` → 9 条全绿。
- `npm run check -- skill-spec` → 52 条 / 35 技能 / **已断言 35**、待补 **17**。
- `npx tsc -b` 全绿。

#### 遗留

- 待补仍有 17 条，集中在「每阶段限一次」「每种牌名限一次」「目标数/花色条件」这类多步流程，需要为各技能单独搭前置。
- 搭这些用例时踩到两个座位坑，记在这里免得重犯：`buildMatch(warmIds, coolIds)` 里 **cool 在前**，技能持有者要放第一参才是 `generals[3..]`；把持有者放第二参会让「已发动过不问」因为压根没有该技能而假绿。

### 2026-12-14 F-419 基建：技能名分叉哨 + 第三批条款补断（称贤 / 突袭 / 谦雅），待补 17 → 14

#### 修复前现象

- F-417 那类「`generals.ts` 的 name 与实现/断言里写的名字差一个字」没有任何常驻拦阻：一旦有人改一版繁简或同音字，整片断言会被覆盖检查判成零断言，而 `npm run check` 仍是绿的。
- 条款表里仍有一批「限 N 次」停在 `partial`：称贤（出牌阶段限两次）、突袭（回合内限两次）、谦雅（每阶段限一次）。三者都用自有字段（`chengxianCount`+`chengxianPhaseKey` / `tuxiMouUses`+`tuxiMouTurn` / `qianyaDrawPhase`），界面与探针都碰不到。

#### 修复

- 新增 `checks/repo/_skill-name-consistency-check.ts`（已进 manifest）3 条常驻：扫 `src/engine` 里所有 `askSkill(state, general, '<skillId>', '<显示名>', …)`，拿 `skillId` 回查 `generals.ts` 的 `name`，**等长且只差一个字**即判录错。
  判据只认「同一个技能」，所以不会像「前缀近似」那样把「合并 / 对照 / 借刀」这类普通词报出来（第一版就是这么误报一片的）。
  常量/模板拼 id 的调用（`\`${SHENSU}_ask\``）暂不覆盖：同名技能（三个「神速」）会让「显示名对不上任何名字」这条失效，宁可漏也不误报。
- 新增 `checks/engine/_checks-skills-17.ts`（已进 manifest）9 条：称贤第 1/2 次可发动、第 3 次被拒（走到引擎文本档闸门）、本阶段记账为 2；突袭 `uses=1` 问 / `uses=2` 不问；谦雅②首次确认摸一张、同阶段第二次不再摸、`qianyaDrawPhase` 落笔。
- 条款表 3 条转 `asserted`；`SPEC_UNASSERTED_BUDGET` 17 → 14。

#### 验证

- 名分叉哨做过真实验：把 `qinlang_sp_jinjin` 的 `name` 临时改回「竲谨」→ 红（`实现写「矜谨」，generals.ts 写「竲谨」`）→ 改回「矜谨」→ 绿。
- `node scripts/run-engine-checks.mjs checks/engine/_checks-skills-17.ts` → 9 条全绿。
- `npm run check -- skill-spec` → 52 条 / 35 技能 / **已断言 38**、待补 **14**。

#### 遗留

- 待补 14 条，剩下的多是「条件 / 数值 / 选项」而非纯次数：法恩「上一张牌使用者为你」、李典「三种花色」、刘备乘变「点数+X」、王元姬「上限+1」、郭照「每阶段结束时」等。
- 名分叉哨对「常量/模板拼 id」的 `askSkill` 仍是盲区；要补需先把 `export const X = 'id'` 反解成字面 id。



### 2026-12-14 F-420 基建：第四批条款补断（法恩 / 识预），待补 14 → 10

#### 修复前现象

- 法恩「上一张牌的使用者为你，每回合限两次」与识预「每轮限一次 / 本轮上限+1」都只靠自有字段（`faenShiUses`+`faenShiTurn`、`shiyuUsedRound`+`shiyuUsedCount`+`shiyuBonusRound`），条款表里一直是 `partial`，改动不会被任何断言抓到。
- 并行搬迁留下一个断点：`useCaseDongzhuoJiuse` 已从 `card-play.ts` 挪到 `card-play-tail.ts`，但 `card-play.ts` 的 re-export 列表漏了它，而 `skill-use.ts` 仍从 `./card-play` 取该符号，于是 **所有 check** 都编译不过（`No matching export in "src/engine/game-actions/card-play.ts" for import "useCaseDongzhuoJiuse"`）。这时任何断言都是红的，容易被误读成自己的改动坏了。

#### 修复

- 新增 `client/checks/engine/_checks-skills-18.ts`（已进 manifest）8 条，仍是「闸门两侧 + 字段落笔」：
  法恩的条件不满足（上一张牌使用者不是持有者）不问 / 满足则问 / `uses=1` 仍问 / `uses=2` 不问；识预本轮已发动不问 / 本轮上限 +1 后同轮仍可再发 / 旧轮的加值不计入本轮上限 / 换轮后计数清零可再发。
- `game-actions/index.ts` 补 `maybeChenqunShiFaen`、`maybeWangyuanjiShiyuTurnStart` 两条 re-export（理由同 F-418：叶子模块顶层的 `registerAutoExecute` 不能提前求值）。
- `game-actions/card-play.ts:2963` 的 re-export 列表补 `useCaseDongzhuoJiuse`，解掉上面的全量编译断点。
- 条款表 4 条转 `asserted`；`SPEC_UNASSERTED_BUDGET` 14 → 10；覆盖基线重写（873 技能 / 零断言 89）。

#### 验证

- `node scripts/run-engine-checks.mjs checks/engine/_checks-skills-18.ts` → 8 条全绿。
- `npm run check -- skill-spec` → 52 条 / 35 技能 / **已断言 42**、待补 **10**。
- `_max-uses-sync-check`（界面次数与文本一致）、`_skill-name-consistency-check` 复跑仍绿；`npx tsc -b` 只剩 `_turn-dp.ts` 两条（他人文件）。

#### 遗留

- 待补 10 条全是「条件 / 数值 / 选项」：谦雅「手牌数 ≥ 体力值」、慨公「至少三种花色」、乘变「拼点牌点数 +X」、郭照「每阶段结束时」、鲁肃谋断 / 李婉别郡 / 马良迎援 / 荀谌 …。
- 并行会话仍在改 `generals.ts`、董卓技能与 `_turn-dp.ts`，`_skill-id-check`（`simayi_shen_wansha_fenjian` 未定义）与 `_ledger-recurrence-check` 的 F-414 / F-415 恒红，属其条目，未代为修改。

### 2026-12-14 F-421 基建：第五批条款补断（偏宠 / 谦雅 / 慨公 / 乘变），待补 10 → 5

#### 修复前现象

- 剩下 10 条待补全是「条件 / 时机 / 数值」，纯次数探针和界面口径都够不着：
  偏宠「每回合限一次 / 每阶段结束时」靠 `pianchongTurn` + `pianchongPhaseKey`；谦雅「交给其他角色的手牌数大于等于你的体力值」藏在 `respond.ts` 的交牌完成分支里；慨公「至少包含三种花色」在 `applyKaigongSwap` 里按牌堆底 n 张算；乘变「点数 +X，X = 当前轮数且至多 4」是个纯函数。
- 这四处改动都不会让 `npm run check` 变红，只能靠人打局才发现。

#### 修复

- 新增 `client/checks/engine/_checks-skills-19.ts`（已进 manifest）14 条：
  偏宠：出牌阶段结束会询问 / 询问落在偏宠确认项 / 同一阶段结束只问一次 / 换阶段仍会询问 / 本回合已发动过不再询问；
  谦雅：交 1 张（< 体力 4）不问 / 交 4 张（≥）问 / 交 5 张（> 体力 3）问 / 界版走界版摸牌分支；
  慨公：牌堆底三张覆盖 3 花色给使用机会 / 只覆盖 2 花色不给；
  乘变：第 1 轮 1、第 3 轮 3、第 7 轮封顶 4。
- `game-actions/index.ts` 补 re-export `liubei_sp_chengbian_bonus`（同 F-418 的理由，叶子模块不在聚合入口求值会踩 `AUTO_EXECUTE_HANDLERS`）。
- 条款表 5 条转 `asserted`；`SPEC_UNASSERTED_BUDGET` 10 → 5。

#### 验证

- 做过真实验：把 `pianchong.ts` 的 `if (general.pianchongPhaseKey === phaseKey) continue` 注释掉 → `偏宠：同一阶段结束只问一次` 立刻红 → 复原后绿。
- 谦雅那条差点假绿：只断言「不问摸牌」时，交牌分支根本没跑也会 false。改成同时读手牌差值（1→4、4→1、5→0），并额外断言实际 pending 是 `sunqian_jie_qianya_draw`（界孙乾走 `generalId === 'sunqian_jie'` 的分支），顺带验证了 `hasSkill(界孙乾, 'sunqian_qianya')` 的别名归一成立。
- `node scripts/run-engine-checks.mjs checks/engine/_checks-skills-19.ts` → 14 条全绿。
- `npm run check -- skill-spec` → 52 条 / 35 技能 / **已断言 47**、待补 **5**；覆盖基线重写（873 / 零断言 89）。

#### 遗留

- 剩 5 条全是「限次」：鲁肃谋断「每阶段限跳过一次」、李婉别郡「每名其他角色的出牌阶段限一次」、马良迎援「每种牌名每回合限一次」、陈宫铭策「出牌阶段限一次」、荀谌英襄「每轮限一次」。可照 F-419（称贤）的手法批量做——先看是走引擎文本档还是技能自有字段，前者读 `skillUsesByPhase` 记账，后者做闸门两侧。

### 2026-12-14 F-422 【酒色】【横征】【崩坏】界董卓 8 体力三技整组重做

#### 修复前现象

- 界董卓还挂着旧「酒池」「肉林」：酒池给的是【酒】无次数限制 + 「用酒杀造成伤害后本回合崩坏失效」，肉林让董卓的【杀】需要两个【闪】。文本里没有这两条，和 8 体力版的实际口径不符。
- 文本要求的三条是：酒色（一张手牌或女性角色装备区的一张牌当【酒】）、横征（摸牌阶段没有手牌或体力为 1 时改为获得每名其他角色区域内的一张牌）、崩坏（结束阶段不是全场最低体力时二选一）。
- 横征没有实现也没有界面入口：摸牌阶段不会询问，玩家拿着 8 体力空手也摸不到别人的牌。

#### 修复

- `generals.ts` 三技改成 `dongzhuo_jiuse` / `dongzhuo_hengzheng` / `dongzhuo_banghuai`，文本照抄规则原文；旧「酒池」「肉林」连同 `banghuaiDisabledTurn`、`wineUsableThisTurn` 的免限、肉林双闪判定一起删掉。
- 酒色写在 `card-play-tail.ts` 的 `useCaseDongzhuoJiuse`：手牌走 `handleBasicCard`，女性角色装备区走 `expTakeAreaCard(..., discardIt=false)`（取走时照常触发【小计】/【逆收】）。
- 横征在新文件 `game-actions/dongzhuo-jie-skills.ts`：`askDongzhuoHengzheng` 挂在摸牌阶段「赈济」之后，确认后按 `SKILL_AREA_PICK` 逐人询问（手牌 → 装备区 → 判定区），全部问完才 `finishDrawPhaseTail`。
- 界面：新增 `ResponseType.SKILL_AREA_PICK` 与 `dock/respond/respond-skill-area-pick.tsx`（手牌随机 / 四个装备槽 / 宝物 / 判定区按钮）；酒色用 `equipSelectFilterOf` 的 `viewingGender` 特判放行女性角色装备区。

#### 验证

- `node scripts/run-engine-checks.mjs checks/engine/_checks-core.ts` 新增 12 条：三技齐备、旧两技已下掉、手牌当【酒】离手并醉酒、女性装备区牌当【酒】且离开装备区、横征无手牌时询问、确认后逐人弹取牌、取到一张进手牌、崩坏非最低体力时询问、旧失效标记不存在。
- 顺手修掉代理会话留下的真 bug：`takeFemaleEquipForJiuse` 里引用未定义的 `name`（女性装备区路径一点就 `ReferenceError`）。
- 全量 161 项跑完，仅剩 `_images-check` / `_media-check` 的素材缺口红（5 件宝物牌面与音效），其余全绿。
