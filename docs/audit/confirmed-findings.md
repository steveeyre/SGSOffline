# 已确认问题与处理记录

> 规则：武将技能文本以 `client/src/engine/generals.ts` 为准。本文件记录证据、处理决定与验证结果。
>
> 变体 id 决策（2026-11-15）：同名同机制的变体保留 `_jie/_jing` 归一；同名但机制不同的变体改用独立基 id，并登记到 `SEPARATE_BASE_SKILL_IDS`，不参与归一。本批只处理文聘，其余变体逐条确认。
>
> 检查脚本位置（2026-11-17）：`_checks.ts` 已拆分为 `checks/engine/_checks-core.ts`、`_checks-ai.ts`、`_checks-skills-1..4.ts`。
> 本文早期条目里的 `_checks.ts:行号` 链接对应拆分前的文件，行号已失效，请按断言名称在 `checks/` 下检索。
> 编号由 `checks/repo/_findings-check.ts` 校验（唯一且按出现顺序递增）。

## F-001 文聘【镇卫】光环挂错对象（P1，已修复）

### 文本

- 文聘-竞 `wenpin_zhenwei_jing`（原 id，已改为 `wenpin_jing_zhenwei`；[generals.ts:347](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L347)）：锁定技，对方角色计算与其他己方角色的距离时，始终 +1。
- 文聘 `wenpin_zhenwei`（[generals.ts:3177](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L3177)）：转移 / 无效版本，不是距离光环。

### 修复前现状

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

### 风险

不能只修 `skillBaseId`：修完后 `wenpin_jing` 会同时命中基 id 的转移 / 无效实现（[game-actions.ts:5815](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L5815)），把完全不同的技能串在一起。

### 处理（2026-11-15）

按作者选择“改名分离基 id”执行：

1. 文聘-竞镇卫改为独立 id `wenpin_jing_zhenwei`（[generals.ts:347](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L347)），并登记到 `SEPARATE_BASE_SKILL_IDS`（[generals.ts:4291](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L4291)）；普通文聘保留 `wenpin_zhenwei`。
2. 距离管线查询新 id（[game-state.ts:569](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-state.ts#L569)）；普通文聘不再提供光环，竞版只提供光环。
3. 在 `skillBaseId` 中为该 id 增加独立基 id 例外，不全局取消 `_jing_` 归一（否则会影响 `zhugejin_jing_huanshi` 等共用实现的变体）。新增断言覆盖：竞版光环 +1、竞版自身不受光环、竞版拥有独立 id、id 不参与归一、竞版不拥有转移镇卫、普通文聘无光环、普通文聘保留转移镇卫、普通文聘不拥有竞版镇卫。
4. 验证：`npm run check` 全通过；`npx tsc -b` 通过；3v3 selfplay 20 局 0 失败。

## F-002 缓释日志写成鬼道（P2，已修复）

[turn-manager.ts:2296](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L2296) 的 `judgeInterveneSkillName` 返回类型包含 `'缓释'`，但函数体没有该分支，诸葛瑾-竞发动缓释时返回 `'鬼道'`。

只读探针：

```json
{ "skillName": "鬼道" }
```

### 处理（2026-11-15）

在鬼道分支后补 `zhugejin_huanshi` → `'缓释'`（[turn-manager.ts:2300](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L2300)）。新增断言覆盖：诸葛瑾/诸葛瑾-竞的介入名、实际判定日志含 `【缓释】`。技能机制未改。

## F-003 同 id 重复定义导致文本遮蔽（P3，已修复）

以下技能 id 被多个武将重复定义，且描述不同；`getSkillDefById` 只取第一个命中：

- `lvbu_wushuang`：吕布、界吕布。
- `ganning_qixi`：甘宁、界甘宁、甘宁-竞。
- `zhaoyun_longdan`：赵云-竞、SP 赵云。

### 处理（2026-11-15）

作者确认这三组变体“文本和实现没有区别”，差异只是措辞（例如“你可将” vs “你可以将一张”），实现共用同一段代码。因此不拆 id，按 `getSkillDefById` 的“取第一个定义”语义统一文本：

1. `lvbu_wushuang`：吕布为首定义，界吕布改用吕布文本（[generals.ts:3537](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L3537)）。
2. `ganning_qixi`：甘宁为首定义，甘宁-竞改用甘宁文本（[generals.ts:3582](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L3582)）；界甘宁原本已一致。
3. `zhaoyun_longdan`：赵云-竞为首定义，SP 赵云改用赵云-竞文本（[generals.ts:2421](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L2421)）。

实现代码、技能 id、归一规则均未改。新增 6 条断言：三组同名变体的 `{name, description, type, trigger}` 完全一致，且 `getSkillDefById` 返回首定义文本。`npm run audit:inventory` 的同 id 重复定义冲突从 3 组降为 0。

## F-004 变体实现核对队列（尚不是 bug）

首轮盘点列出 23 个“没有字面实现引用、只靠基 id 或武将 id 分支”的变体，文聘修复后剩 22 个，已在 [findings.md](file:///C:/Users/ASUS/MyProjects/SGSOffline/docs/audit/findings.md) 第 2 节逐条列出变体文本与基 id 文本。

反例说明为什么必须逐条确认：界张飞【咆哮】② 虽然搜不到 `zhangfei_jie` 分支，但实际由 `paoxiaoBonus` 实现（[game-actions.ts:23212](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L23212)），不是 bug。

## F-005 镇卫光环未校验攻击者阵营（P3，已修复）

[game-state.ts:569](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-state.ts#L569) 只校验“光环拥有者与目标同阵营”，没有校验攻击者是否为目标/光环拥有者的敌方。技能文本是“对方角色计算与其他己方角色的距离时”，同阵营角色互相计算距离时不应 +1。

### 处理（2026-11-15）

距离管线补 `attacker.faction !== target.faction`（[game-state.ts:570](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-state.ts#L570)）。新增断言：同阵营距离无“镇卫”、跨阵营仍有 +1。

## 第二批（F-006 ~ F-011，已修复）

### F-006 孙乾【说盟】文本写错（P1，已修复）

- 作者确认正确逻辑：赢 → 视为使用【无中生有】并按全场人数摸 2/3 张，触发谦雅；没赢 → 视为其对你使用【过河拆桥】，触发谦雅。对方无手牌不能作为拼点对象。
- 代码原本已按上述逻辑实现（[game-actions.ts:21223](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L21223) 起），错的是基础孙乾文本 [generals.ts:857](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L857)。
- 原“对方无手牌自动视为赢”的分支也删除：改为在消耗孙乾拼点牌前校验目标，目标无手牌/已阵亡则取消说盟并继续回合，避免白弃一张牌。

### F-007 庞德【鞬出】（基础版）封锁【闪】的条件写错（P1，已修复）

- 文本与作者口径：弃到的牌“不为基本牌”即封锁【闪】。
- 基础庞德原本用 `category === EQUIPMENT`，现与界版统一为 `!== BASIC`（[game-actions.ts:20821](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L20821)）；界版仍额外获得【杀】次数上限 +1。
- 询问文案统一改为“若此牌不为基本牌则其不能出闪”（[game-actions.ts:6933](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L6933)）。
- 新增断言覆盖基础庞德弃非基本牌封锁 / 弃基本牌不封锁并交还【杀】。

### F-008 凌统【旋风】缺少失去装备与一次失去多张的触发（P1，已修复）

- 基础文本：弃牌阶段弃置至少两张，**或失去装备区的牌后**；界文本：失去装备区的牌后，**或一次性失去至少两张牌后**。
- 原实现只在弃牌阶段触发，且没有 `lingtong_jie` 分支。
- 处理：
  1. 新增 `triggerXuanfeng`（[game-actions.ts:1663](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L1663)）统一发起询问，弃牌阶段与失去牌检测共用。
  2. `syncCardState` 增加 `syncXuanfengLosses` 差集检测（[game-actions.ts:2465](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L2465)）：装备区任意牌离开即触发；界凌统额外支持一次失去 ≥2 张（手牌 + 装备）。
  3. 弃牌阶段走原有入口，触发后推进旋风基线，避免同一次弃牌被差集重复询问。
- 作者确认“可重复选同一角色”是正确规则，选目标循环未改。
- 新增断言：基础失去装备触发、基础非弃牌阶段失去两张手牌不触发、界一次失去两张触发。

### F-009 界夏侯渊【神速】三项偏差（P1，已修复）

文本见 [generals.ts:2149](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L2149)，实现见 [game-actions.ts:12538](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L12538)：

1. ② 成本校验：询问时若无装备区牌且无手牌装备，不再提供任何含②的选项（[turn-manager.ts:1103](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L1103)）；结算时通过 `removeCardFromHandOrEquip` 弃置，装备区离场会走 `clearEquipSlot`、白银狮子回复、枭姬等联动，手牌装备也可作为成本。
2. 每项视为的【杀】改为逐张弹出 `SKILL_SHENSU_TARGET` 让玩家选目标（[game-actions.ts:21652](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L21652)），不再自动选体力最低的敌人。
3. 作者确认 ③ 翻面后**仍要执行弃牌阶段**，因此不补 `skipDiscardPhase`；修正技能文本为“3.翻面”，选项文案同步（[generals.ts:2149](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L2149)）。
4. 未选①只选②时，出牌阶段跳过标记原会随后续【杀】的响应丢失；改为暂存 `shensuSkipActionPending`，由 `beginActionPhase` 入口消费并直接进入弃牌阶段。
- 新增断言：无装备不提供②、手牌装备可作为②成本、只选②仍跳过出牌阶段、③只翻面、逐张选杀目标、文本不再写跳过弃牌阶段。

### F-010 基础程普【醇醪】只能用一次（P2，已修复）

- 文本要求“若你的武将牌上没有‘醇’”才能放置；原实现用永久布尔 `chunlaoPlaced`，首次放置后不再询问。
- 删除该标记，改为 `(general.generalPile?.length ?? 0) === 0`（[turn-manager.ts:3390](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L3390)），并从 `shared` 的 `GeneralInstance` 移除 `chunlaoPlaced`。
- 新增断言：武将牌上无“醇”时询问、已有“醇”时不询问。

### F-011 界程普【醇醪】用疠火 id 识别界形态（P3，已修复）

- 原在 [game-state.ts:721](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-state.ts#L721)、[game-actions.ts:20954](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L20954)、[turn-manager.ts:3391](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L3391) 用 `chengpu_jie_lihuo` 判断界/基础醇醪。
- 统一改为 `chengpu_jie_chunlao`；失去【疠火】不再影响醇醪形态。
- 新增断言：界程普失去疠火后不进入基础版结束阶段放置，且弃置【杀】仍按界版收集“醇”。

### F-012 诸葛瑾【缓释】误加同阵营限制（P2，已修复）

[turn-manager.ts:2338](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L2338) 原限定 `g.faction === judgingGeneral.faction`，但基础与竞版文本均为「一名角色的判定牌生效前」，作者确认可对任何角色发动。已删除阵营限制，保留「只能用手牌」。
- 新增断言：可介入其他阵营角色的判定。

作者随后补充：基础与竞版缓释均可选择**装备区**的牌。处理（2026-11-15）：
- 两次改判统一改用 `removeCardFromHandOrEquip`（[game-actions.ts:21153](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L21153)），装备离场走 `clearEquipSlot` 及枭姬等联动；`findJudgeIntervenor` 的候选条件本就允许装备区有牌。
- 文本补「你的手牌和装备区」（[generals.ts:62](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L62)、[generals.ts:2957](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L2957)），询问文案同步。
- AI 候选池与界面选牌池加入装备区（[local-ai.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts)、[GamePage.tsx](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx)）。
- 顺带修正：缓释交出的红牌属于「出牌阶段外失去红色牌」，现在会触发基础诸葛瑾【明哲】（锁定技）摸牌；旧实现手牌分支直接 `splice`，漏掉了该联动。
- 新增断言：装备区有牌时仍可介入、装备区的牌可作为替换牌并从装备区移除、缓释后明哲触发。

## F-013 夏侯惇-竞【刚烈】重复询问（P2，已修复）

[game-actions.ts](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts) 的伤害结算会同时命中基础刚烈与竞版刚烈两个分支（基础分支查询基 id 时被归一命中），实测排队 `["xiahoudun_jing_ganglie","xiahoudun_ganglie"]`；濒死救回后的 `triggerDamagePassiveSkills` 又只补基础刚烈。

处理（2026-11-15，作者确认「其他按你说的来」）：新增 `queueGangliePrompts`（[game-actions.ts:5144](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L5144)），`dealDamage` 与 `triggerDamagePassiveSkills` 共用：
- 竞版优先：拥有 `xiahoudun_jing_ganglie` 时只排队竞版询问（不要求伤害来源）。
- 基础版需实际拥有 `xiahoudun_ganglie` 且存在伤害来源才排队，避免对无此技能的角色误弹询问。
- 每受 1 点伤害排队一次。
- 新增断言：竞版仅一条竞版询问且不叠基础版、基础版仅一条基础询问。

## F-014 界姜维【挑衅】目标【杀】未计入【无双】（P2，已修复）

界姜维挑衅令目标出的【杀】固定 `requiredDodges: 1`，未计入目标【无双】（乱武分支已计入）。

处理（2026-11-15）：改为 `hasSkill(targetGeneral, 'lvbu_wushuang') ? 2 : 1`（[game-actions.ts:21863](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L21863)）。
- 新增断言：无双目标出杀后，姜维侧【闪】要求为 2。
- 后续（P2）已把该【杀】接入完整用牌管线，详见「第七批（P2）」。乱武分支仍保持简化结算。

## F-015 预算基准从未真正测到搜索决策（P3，已修复）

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

## 附：F-004 核对结果（已确认无需修改的变体）

界孙乾谦雅、界陈宫明策/智迟、界黄月英集智/奇才、界贾诩完杀/帷幕、界貂蝉闭月、界诸葛亮观星、界王异秘计、界庞德鞬出（+1 次数部分）、界大乔流离、界华佗青囊、界张飞咆哮②（`paoxiaoBonus`）。

第三批核对（2026-11-15）确认无需修改：界姜维【挑衅】【志继】、界孙权【制衡】、界曹操【奸雄】、界张辽【突袭】、界大乔【国色】、界孙坚【英魂】、界孙策【魂姿】、界周瑜【英姿】【反间】、司马懿-竞【鬼才】、界郭嘉【遗计】【天妒】。

### 待确认线索（尚未改动）

1. 张虎乐綝【袭爵】触发【突袭】的询问文案写“代替摸牌”（[turn-manager.ts:1379](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L1379)），但结算按张虎乐綝自身【突袭】的“少摸”口径补摸 `2 - 目标数`（[game-actions.ts:17048](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L17048)）。机制与技能文本一致，仅提示文案不准确，待作者决定是否改文案。
2. 界姜维【挑衅】目标出的【杀】不进入常规用牌管线（F-014 已对齐【无双】，武器/用牌类技能是否接入待定）。

## 第五批（P0，已修复）

作者确认「先P0」后处理，五项均按 `generals.ts` 文本实现，未新增武将/模式。

### 界沮授【渐营】②（P0）

- 文本：主动用法“将一张牌当任意基本牌使用”，花色视为与本阶段上一张牌相同，出牌阶段限一次。
- 问题：`jushou_jie_jianying` 归一后折叠为被动基础技 `jushou_jianying`，主动用法走不到 `switch`，实际不可用。
- 处理：在 id 归一之后、`switch` 之前用原始 `requestedSkillId` 提前分派（[game-actions.ts:11673](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L11673)，实现见 [game-actions.ts:9935](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L9935)）。视为【杀】时先按“移除代价牌后的攻击范围”筛目标；结算后调用 `triggerJianying` 并沿用上一张牌花色。
- 断言（8 条）：询问、选目标、代价牌进弃牌堆、计入【杀】次数、继承花色、触发渐营①、阶段限一次。

### 界甘宁【奋威】目标范围与无效对象（P0）

- 文本：“一张锦囊牌指定至少两个目标后，你可以令此牌对其中任意名目标角色无效。”
- 问题：① 只统计显式 `targets`，桃园结义/五谷丰登（目标由引擎展开）不触发；② 只允许令己方目标无效。
- 处理（[game-actions.ts:7820](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L7820)）：与甘宁-竞共用“按牌名展开 AOE 目标”的接收者列表；去掉阵营过滤；逐目标选择、可令任意名（含敌方）目标无效；为 `PEACH_GARDEN_HEAL` / `HARVEST_PICK` 补 `sourceCardId` 以便移除被选中目标的效果。
- 断言（5 条）：桃园触发、提示、可选敌方、仅取消所选目标、限定技消耗。

### 虞翻【直言】装备替换（P0）

- 文本：摸牌后若为装备牌，须“使用此牌”。
- 问题：直接写入装备区，旧装备未进弃牌堆，也不触发枭姬/逆首。
- 处理（[game-actions.ts:19241](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L19241)）：按正常装备替换流程结算（`clearEquipSlot` → `pushReplacedEquip` → `triggerXiaoji` → `triggerNishou`），再回血。
- 断言（4 条）：结束阶段询问、新装备进入装备区、旧装备进弃牌堆、使用装备后回血。

### 伏完-竞【谋溃】只对【杀】触发（P0）

- 文本：“每当你使用牌指定一名其他角色为目标后……”——任意牌，不只【杀】。
- 处理：
  - 新增 `triggerMoukuiJingOnUse` / `moukuiJingUseTargets`（[game-actions.ts:14131](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L14131)），在 `handleTrickCard` 末尾按牌名展开 AOE 目标后逐目标询问；同一张牌重复结算（和衷/舍宴恢复）按目标去重。
  - 普通锦囊用 `pushMoukuiJingSettle`（[game-actions.ts:14191](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L14191)）在队列尾部压入自动检查帧；延时锦囊在判定结算后（`continueDelayedTrickJudge` / `continueJudgePhase`）检查。
  - `didDamage` 依赖伤害牌 id：火攻此前传 `undefined`，已补传火攻牌 id，否则谋溃会把造成伤害的火攻误判为未伤害。
  - 询问与牌结算之间目标可能已无牌（如先被过河拆桥拆光），强制技能降级为“摸一张”而不是放弃。
- 断言（16 条）：普通锦囊询问/摸牌/结算检查/未伤害自罚/清标记、决斗造成伤害后不自罚、延时锦囊判定后自罚、群体锦囊按展开目标逐名询问、只指定自己的牌不询问。

### 验证

`npx tsc -b`、`npm run check --workspace=client` 全部通过；`_checks.ts` 全绿；40 局 selfplay 0 失败、0 拒绝操作。

## 第六批（P1，已修复）

作者确认「然后P1」后处理；文本仍以 `generals.ts` 为准，未新增武将/模式。

### 界黄月英【奇才】②形态与「弃置」限定（P1）

- 文本：②当其他角色弃置你装备区里的防具牌时，取消之。
- 问题：拆/顺/寒冰剑三处只查基础 id，标黄月英也被保护；且顺手牵羊（获得）同样被取消，超出“弃置”范围。
- 处理（[game-actions.ts:21054](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L21054)）：统一 `armorCancel = trickType === 'dismantle' && generalId === 'huangyueying_jie' && hasSkill(...)`，装备分支复用同一判定；寒冰剑补形态判断（[game-actions.ts:22759](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L22759)）。
- 断言（3 条）：界黄月英防具不可被弃、标黄月英无保护、顺手牵羊可取走界黄月英防具。

### 界许劭【评鉴】可授予技能范围（P1）

- 文本：“发动‘访客’的一个锁定技或无类型标签技能”。
- 问题：过滤条件用 `SkillType.LOCKED || trigger === ACTIVE`，把主动技当成“无类型标签”，真正的被动/触发技反而拿不到。
- 处理（[game-actions.ts:3948](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L3948)）：改为 `SkillType.LOCKED || SkillType.PASSIVE`。
- 断言（2 条）：不提供主动技、提供被动技（曹操【奸雄】）。

### 孙乾【谦雅】触发范围与界版摸牌（P1）

- 文本：“当你成为锦囊牌的目标后，你可以将任意张手牌交给一名其他角色。”
- 问题：① 只对“唯一且非自己”的即时锦囊触发，无中生有（自己）、延时锦囊、南蛮/万箭/五谷/桃园均不触发；② 界孙乾的额外摸牌是自动执行，“可以摸一张牌”没有询问；③ 单目标锦囊延迟结算时，谦雅被效果询问挤到队尾。
- 处理：
  - 即时锦囊改为遍历全部 `targets`（含自己），四个展开目标的群体锦囊在各自分支内按名义目标（帷幕过滤后、藤甲/智迟之前）逐名询问（[game-actions.ts:7615](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L7615)、[game-actions.ts:7661](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L7661)、[game-actions.ts:8155](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L8155)、[game-actions.ts:8221](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L8221)）；延时锦囊放置前触发（[game-actions.ts:7807](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L7807)）。
  - 界版额外摸牌改为可选询问 `sunqian_jie_qianya_draw`（[game-actions.ts:18299](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L18299)），确认后才写 `qianyaDrawPhase`，AI 在有牌堆时确认（[local-ai.ts:1495](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L1495)）。
  - 无懈窗口结算后把已入队的谦雅提回队首（[game-actions.ts:643](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L643)）。
- 断言（9 条）：无中生有指定自己、延时锦囊、南蛮逐目标、桃园逐目标、决斗触发、交光手牌后询问、确认摸牌、拒绝不摸牌。

### 洛神判定介入文案（P1）

- 问题：缓释可用装备区的牌，提示写“一张手牌”。
- 处理：`turn-manager.ts` 提示改为“一张牌（手牌或装备区）”（[turn-manager.ts:933](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L933)）。
- 断言（1 条）：拦截日志包含该文案。

### 界张飞【咆哮】②形态判断（P1）

- 文本：②【杀】被【闪】抵消后，本回合下一次【杀】伤害+1。
- 问题：条件误写成“拥有基础咆哮 + 替身”，界张飞失去替身后②失效；标张飞若临时获得替身反而会误触发。
- 处理：改为 `hasSkill(attacker, 'zhangfei_jie_paoxiao')`（[game-actions.ts:23611](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L23611)）。
- 断言（2 条）：界张飞失去替身后【杀】被闪仍记加成、下一次【杀】伤害+1。

### 界黄盖【苦肉】形态判断（P1）

- 问题：界版分支用“拥有诈降”识别，失去诈降后掉进基础版（不弃牌、摸 2 张）；标黄盖若获得诈降会被误判。
- 处理：引擎改用 `hasSkill(general, 'huanggai_jie_kurou')`（[game-actions.ts:9351](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L9351)），AI 同步（[local-ai.ts:4773](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L4773)）。
- 断言（2 条）：失去诈降后仍须弃牌、且不再摸牌。

### 上游核对：确认无需修改

- 界张角【鬼道】：无名杀 `guidao` / `xinguidao` 的牌源为 `"hes"`（手牌+装备+特殊区）；本项目“手牌或装备区”一致，不改。
- 界姜维【志继】：无名杀 `ol_jiangwei` 的 `olzhiji` 授予 `reguanxing`，观星数为 5/3 且回合结束阶段可再次观看；与项目现有实现一致，不改。

### 验证

`npx tsc -b`、`npm run check --workspace=client` 全部通过；`_checks.ts` 全绿（P1 新增 18 条断言）；40 局 selfplay 0 失败、0 拒绝操作。

## 第七批（P2，已修复）

作者确认「然后P2」后处理；文本仍以 `generals.ts` 为准，未新增武将/模式。上一轮 12 条清单中的 P2 第 11、12 条（洛神文案、咆哮②/苦肉识别）已在 P1 批次落地，本批只剩 F-014 的后半段。

### 界姜维【挑衅】目标出的【杀】接入完整管线（P2）

- 问题：目标响应挑衅出的【杀】走手写简化结算，只补了【无双】的【闪】数，武器（雌雄双股剑、青釭剑、仁王盾等）与铁骑/烈弓/龙吟/贞烈等用牌类技能都不触发。
- 处理：
  - `handleSlashUse` 新增可选参数 `{ skipAttackLimit }`（[game-actions.ts:6451](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L6451)）：回合外响应出的【杀】不受出牌阶段次数限制，也不增加 `attackUsedThisTurn`。
  - 挑衅响应直接调用 `handleSlashUse`（[game-actions.ts:22166](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L22166)），【杀】离手、进弃牌堆、距离/防具/【闪】/伤害与后续技能全部复用常规结算；管线返回错误时恢复挑衅的待响应项，允许目标改选放弃。
  - 乱武与借刀杀人仍使用原有简化结算，不在本批范围。
- 断言：无双仍需两张【闪】、回合外【杀】不受次数限制且不计入次数、【杀】进弃牌堆、界黄忠响应时触发【烈弓】。

### 验证

`npx tsc -b`、`npm run check --workspace=client` 全部通过；`_checks.ts` 全绿（本批新增/改写 4 条挑衅断言）；40 局 selfplay 0 失败、0 拒绝操作。

## 第八批（P1，已修复）：装备离场联动

### 问题

【枭姬】与【泥首】都以“装备区的牌离开装备区”为触发点，但引擎里装备离场分散在 40 余处，只有一部分显式调用了联动：

- 直接写 `general.equip[slot] = undefined` 或 `delete`，绕过 `clearEquipSlot`（白银狮子回复也不会触发）。
- 装备替换只把旧牌推进弃牌堆，不触发【枭姬】/【泥首】（替换同样属于失去装备）。
- 【强袭】既在 `detachCardFromHandOrEquip` 里触发一次【枭姬】，又在外层补了一次，弃置装备时摸四张。
- 【宴诛】一次失去多张装备只询问一次【枭姬】；上游 `xiaoji` 的 `getIndex` 返回 `evt.es.length`，应按张触发。
- 弃置类路径（狞恶、飞军、麒麟弓、寒冰剑、谋溃、拆/顺、神速、英魂、借刀、倾袭、追击、雄乱、解烦、献州、定州、自固、途绝、涅槃等）漏掉【泥首】；替换类路径（巧变、尊嫡、直谏、结姻、动虚、据守、慷忾、窃听、安国、箜声等）旧装备未进弃牌堆或未触发联动。

### 处理（2026-11-15）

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

### 断言

新增 `[装备离场联动]` 段（[game-actions.ts:9041](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L9041)），6 条：

- 狞恶弃装备触发枭姬询问
- 狞恶弃装备触发泥首询问
- 直谏替换的旧装备进入弃牌堆
- 直谏替换装备后询问泥首
- 强袭弃武器只触发一次枭姬
- 雄乱废除装备区时每张装备各触发一次枭姬

### 验证

`npx tsc -b`、`npm run check --workspace=client` 全部通过；`_checks.ts` 全绿；40 局 selfplay `failures=0 rejected=0`。

## 第九批（P1，已修复）：伤害恢复重复结算

### 问题

`dealDamage` 在遇到需要询问的技能时会先 `return`，玩家响应后再从函数开头重新调用。原实现只靠 `skipXxx` 标记阻止同一个技能再次询问，但**询问点之前的静态伤害修正**会在每次恢复时重新执行：

- 骄恣 / 链祸 / 公清 / 战神② / 潜袭等只要条件仍成立就再次 +1；
- 例如小乔有♥时放弃【天香】：第一次已按骄恣把 1 点加到 2 点，恢复时又加到 3 点；
- 【恪守】放弃同理：询问前已结算的公清会再加一次；
- 天香的两处恢复还直接丢弃了 `opts`，导致恢复后的伤害失去 `nature` / `fromSlash`，【悲歌】等“受到【杀】伤害后”的技能不再触发；
- 【竭缘】选牌结算后没有把 `jieyuanResumeOpts` 传回，除失去上述字段外，还可能重复触发已放弃的询问。

### 处理（2026-11-15）

- `DamageOpts` 新增 `staticApplied: string[]`（[damage-opts.ts:40](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/damage-opts.ts#L40)）。`dealDamage` 内维护 `staticDone`，每个静态修正用唯一键标记一次；所有恢复入口统一通过 `resumeOpts()` 把已结算集合带回（[game-actions.ts:4061](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L4061)）。
- 已加键的修正：`qianxi`、`gongqing`、`zhanshen2`、`lianhuo`、`jiaozi_atk`、`jiaozi_def`。
- 天香询问时保存 `tianxiangResumeOpts`（放弃路径）并保留原始 `opts` 的 `nature` / `fromSlash` / `chainTransmit` 等字段；确认结算与放弃结算共用同一份恢复参数（[game-actions.ts:4389](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L4389)、[game-actions.ts:15365](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L15365)、[game-actions.ts:17595](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L17595)）。
- 【竭缘】选牌结算补回 `jieyuanResumeOpts + skipJieyuan`（[game-actions.ts:26025](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L26025)）。
- 同时发现防御半段 `lingju_jieyuan_def` 的确认/选牌询问没有登记任何响应处理器，界面上根本无法完成结算；已把攻防两半提取为共用的 confirm / pick 处理器并分别登记。
- `pending-context.ts` 的 `zhimanResumeOpts` 改为复用 `DamageOpts`，并新增 `tianxiangResumeOpts`，避免字段形状继续手写漂移。

### 断言

新增 `[伤害恢复不重复结算]` 段（[game-actions.ts:9290](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L9290)），8 条：

- 天香放弃前已询问
- 天香放弃后骄恣只结算一次（1+1=2，而非 3）
- 天香放弃后仍按【杀】触发悲歌（`fromSlash` 未丢失）
- 恪守放弃前已询问
- 恪守放弃后公清只结算一次
- 竭缘受伤时提供发动窗口
- 竭缘选牌后伤害-1
- 竭缘结算后仍按【杀】触发悲歌

### 验证

`npx tsc -b`、`npm run check --workspace=client` 全部通过；`_checks.ts` 全绿；200 局 selfplay `failures=0 rejected=0`。

### 备注

`_checks.ts` 的「弘援：不拆空手空城的队友」在多次运行中偶发失败（`hand=0`，AI 选择发动），20 次连续复跑未再出现；暂未定位到随机源，先记录，后续单独排查。

## 第十批（P1，已修复）：技能询问缺少响应处理

### 问题

用“询问产生点 × 响应注册表”做静态对照，并按 `askChooseTarget` / `askPickCard` / `askSkill` 的实际响应类型复核，发现四处询问没有对应处理器：

- 集智②（界黄月英）：询问没有 `options`，走不到 `SKILL_OPTION_HANDLERS`；确认后只落到通用分支记一条“发动了集智”日志，摸到的基本牌不会弃置，手牌上限也不增加。
- 天命（刘协）：自己结算后给体力最高的另一名角色压入 `liuxie_tianming_other` 确认，但该 skillId 没有确认处理器，也缺少后续选牌处理器；对方点确认后直接跳过，无法弃牌摸牌。
- 毅谋（鲍信）：交牌目标选定后压入 `SKILL_PICK_CARD|baoxin_yimou_give`，但选牌分支只落入 `respondSkillPickCard` 的通用“弃牌”尾部；牌被弃掉而不是交给目标，也不摸牌。
- 拾昔（族陆郁生）：目标选择用的是 `askChooseTarget`（产生 `SKILL_CHOOSE_TARGET`），处理器却登记在 `SKILL_ACTIVATE_CONFIRM` 下；选择目标后得到“未知技能”，AI 兜底放弃，技能白丢。

### 处理（2026-11-15）

- 集智②：在确认响应表登记 `SKILL_ACTIVATE_CONFIRM|huangyueying_jizhi`，直接执行“弃置 jizhiCardId、手牌上限+1”（[game-actions.ts:26817](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L26817)）。
- 天命：抽取 `handleLiuxieTianmingPick`，同时登记 `SKILL_PICK_CARD|liuxie_tianming` 与 `SKILL_PICK_CARD|liuxie_tianming_other`；新增 `SKILL_ACTIVATE_CONFIRM|liuxie_tianming_other`，确认后压入选牌询问（[game-actions.ts:26025](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L26025)、[game-actions.ts:26832](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L26832)）。
- 毅谋：新增 `SKILL_PICK_CARD|baoxin_yimou_give`，把手牌交给 `yimouToIndex` 指定的角色，然后摸一张（[game-actions.ts:26314](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L26314)）。
- 拾昔：登记键改为 `SKILL_CHOOSE_TARGET|luyusheng_zu_shixi_target`（[game-actions.ts:30975](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L30975)）。

### 断言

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

### 验证

`npx tsc -b`、`npm run check --workspace=client` 全部通过；`_checks.ts` 全绿；200 局 selfplay `failures=0 rejected=0`。

## 第一批修改状态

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

## 第十一批（P1，已修复）：卑势文本 / 毅谋自伤 / 恃才装备 / 引兵误报

### 1. 族荀谌【卑势】文本与实现口径

**文本**（[generals.ts:4122](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L4122)）：改为「锁定技，当你第一次发动“三恇”选择的角色失去最后的手牌后，你回复 1 点体力。」

**修复前**：`maybeBeishi` 用 `beishiRound` 按轮校验，触发一次后立即清空 `beishiChosenIndex`（一次性）；记录条件用 `sankuangFirst`（本大回合第一种类别的三恇），与「第一次发动」不符。

**上游依据**：QSanguosha `olclan.lua` 的 `ny_sankuang` 用 `ny_beishi_used` 只挡后续点名（1367-1372 行），被点名者永久带 `ny_beishi_from` 标记；`ny_beishi` 每次该角色失去最后手牌都触发回血（1396-1402 行）。Noname `clanbeishi` 同构。

**修复**：`shared` 用 `beishiDesignated` 取代 `beishiRound`；`resolveSankuang` 首次三恇时永久点名（[game-actions.ts:3645](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L3645)）；`maybeBeishi` 触发后不清除点名，跨轮持续观测，目标阵亡只停止观测、不重新点名（[game-actions.ts:3621](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L3621)）。

### 2. 鲍信【毅谋】自己受伤不询问

**修复前**：`triggerYimou` 用 `owner === damaged` 跳过自己。文本为「一名角色受到伤害后」，无「其他角色」；Noname 手杀版 filter 为 `get.distance(event.player, player) <= 1`，自己距离 0 也包含。

**修复**：删除自身排除，保留距离 ≤1（[game-actions.ts:27636](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L27636)）。

### 3. 许攸【恃才】装备牌不询问

**修复前**：`dispatchCardUse` 用 `card.category !== CardCategory.EQUIPMENT` 跳过装备；即使询问，确认分支也只在弃牌堆找牌，而装备牌此时已在装备区。

**修复**：去掉装备排除（[game-actions.ts:6108](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L6108)）；确认时依次从弃牌堆、手牌/装备区取牌，装备区经 `detachCardFromHandOrEquip` 卸下后置于牌堆顶，再摸一张（[game-actions.ts:16869](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L16869)）。

### 4. 祖茂【引兵】0 张仍显示可发动

**结论**：出牌阶段结束的引擎入口本身只在非基本牌 >0 时询问（[turn-manager.ts:2617](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L2617)），问题来自三处外围：

- 主动技按钮无条件渲染，没有非基本牌时仍可点击，随后才被引擎拒绝（[GamePage.tsx:2559](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L2559)）；
- 主动发动后只记 `zumao_yinbing`，阶段结束检查只看 `zumao_yinbing_asked`，若手里还有非基本牌会再次询问；
- AI 确认只看手牌，漏算装备区（[local-ai.ts:1874](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L1874)）。

**修复**：无手牌/装备区非基本牌时禁用按钮并提示；阶段结束检查同时排除已主动发动的 `zumao_yinbing`；AI 候选同时包含手牌与装备区。

**备注**：`a48` 的具体触发点需要对局日志（浏览器 `localStorage` 的 `sgsoffline.matchLogs.v1`）最终确认；上述三种来源已全部覆盖。

### 断言

新增/调整 8 条：

- 卑势：三恇目标失去最后手牌后回复体力（改为校验 `beishiDesignated`，[_checks.ts:7800](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L7800)）
- 卑势：点名跨轮永久保留并再次回复（[_checks.ts:7834](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L7834)）
- 卑势：后续三恇仍会询问目标（[_checks.ts:7847](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L7847)）
- 卑势：点名角色保持首次选择（[_checks.ts:7849](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L7849)）
- 恃才：首次使用装备牌后询问（[_checks.ts:7865](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L7865)）
- 恃才：装备牌置于牌堆顶并摸一张（[_checks.ts:7870](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L7870)）
- 毅谋：自己受到伤害后也询问（[_checks.ts:9488](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L9488)）
- 主动引兵后阶段结束不再二次询问（[_checks.ts:4742](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L4742)）

### 验证

`npx tsc -b` 0 错误；`npm run check --workspace=client` 全部通过；20 局 selfplay `failures=0 rejected=0`；`npm run audit:inventory` 正常输出（`zeroImpl=0`）。

## 第十二批（P1，已修复）：虚拟属性杀 / 基本牌原始牌名 / 善刀 / 峻攻 / 尊嫡·巧变

### 1. 虚拟属性【杀】伤害恒为普通

**修复前**：`slashDamageOpts` 只认 `fanFire`（裸衣/烈弓等加成）与牌名，忽略 `attackCard.nature`。`useVirtualSlash(..., { nature: 'fire' | 'thunder' })` 生成的虚拟杀因此造成普通伤害：界沮授【渐营】②、族王凌【驳龙】以及本批【执义】的视为火杀/雷杀全部失效。

**修复**：`slashDamageOpts` 依次读取 `attackCard.nature` 与火杀/雷杀牌名（[game-actions.ts:3291](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L3291)）。

### 2. 基本牌只记录范式名，火杀/雷杀被并入【杀】

**修复前**：`markBasicUsed` 只记录 `attack`，【克己】在【杀】已用过后响应火杀仍会误判“本回合未使用过【杀】”；【执义】也永远看不到火杀/雷杀。

**修复**：新增 `basicUsedActualThisTurn`（[shared/src/index.ts:73](file:///C:/Users/ASUS/MyProjects/SGSOffline/shared/src/index.ts#L73) 附近），`markBasicUsed` 同时写范式名与原始牌名（[game-actions.ts:25503](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L25503)）；回合开始一并清空（[turn-manager.ts:501](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L501)）。

### 3. 【执义】选项与目标口径

- 选项改读原始牌名并去重：只使用过火杀时不再冒出普通【杀】（[turn-manager.ts:3072](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L3072)）。
- 【酒】在已饮酒或本回合已用过【酒】时不再提供（【酒池】不受限）。
- 视为【杀】的目标改用 `virtualSlashTargetIndices` 再筛攻击范围，排除空城/智迟（[game-actions.ts:30104](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L30104)）。
- 目标阵亡或视为使用失败时改为摸一张牌，不再静默丢失收益。

### 4. 【峻攻】不允许混合支付

**修复前**：X=2 时可弃 1 张牌再失去 1 点体力，等于少付代价。

**修复**：弃牌分支必须恰好交 X 张手牌/装备牌，否则报错；只接受全弃牌或全失去体力（[game-actions.ts:29779](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L29779)）。没有合法【杀】目标时直接拒绝发动，避免先付代价后空放。

### 5. 【善刀】改为逐目标明确选牌

**修复前**：引擎自动取每名目标“价值最低”的一张牌，玩家无法选择；且判定区的牌被当作角色牌。

**修复**：每个目标出现一次 `tianchou_shandao_pick` 询问：装备区按具体牌、手牌随机一张；目标资格与来源都只认手牌/装备区，判定区不算（[game-actions.ts:29630](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L29630)）。随后按座次翻五谷、对剩余角色发万箭（排除藤甲/智迟）。失去装备触发枭姬、失去牌触发屯田/连营。

### 6. 【尊嫡】/【巧变】移动场上一张牌

**修复前**：来源只列装备区；未让玩家选具体牌（自动取第一个槽位）；目标同槽有装备时直接替换并走弃置结算。

**修复**：来源包含装备区与判定区；新增 `cuiyan_zundi_move_card` / `zhanghe_qiaobian_move_card` 选牌步骤；目标过滤按 `noReplace` 语义——装备只能进空槽、判定区不能已有同名延时锦囊；移动不触发被替换装备的弃置结算，但来源失去装备仍触发枭姬、失去牌触发屯田（[game-actions.ts:29849](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L29849)）。AI 会优先搬走价值最高的装备。

### 断言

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

### 验证

`npx tsc -b` 0 错误；`npm run check --workspace=client` 全部通过；200 局 selfplay `failures=0 rejected=0`。

## 第十三批（P1，已修复）：崔琰【雅俊】/ 谋溃弃牌自选 / 斗地主座次 / 补牌·过牌

本批来自作者按随机种子 `2262895278`（`mmwhv948l-11f9p66.l16`）反馈，四项均已处理。

### 1. 崔琰【雅俊】改为“摸牌阶段多摸一张 + 出牌阶段拼点”

【雅俊】②原先要求“本回合获得过牌”才能发动，且拼点只能用本回合获得的牌，与文本不符。现改为：出牌阶段开始时，只要手牌不为空且存在有手牌的其他角色即可询问（[turn-manager.ts:1754](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/turn-manager.ts#L1754)）；拼点选牌放开为全部手牌，删除 `validatePindianPick`（[game-actions.ts:30314](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L30314)）。胜/负结算不变：赢可把一张拼点牌置于牌堆顶，没赢本回合手牌上限 -1。文本见 [generals.ts:3665](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/generals.ts#L3665)。

### 2. 谋溃的弃置牌由玩家自己选择

- 经典伏完：两项都选且【杀】被【闪】抵消时，目标须弃置伏完一张牌。原实现按保留价值自动弃；现压 `TRICK_TARGET_CARD_PICK`（`label: '谋溃'`），由目标选择手牌区（随机一张，隐藏信息）或装备区的具体牌（[game-actions.ts:23754](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L23754)）。
- 伏完-竞：摸一 / 两项都选且此牌未造成伤害时，须弃置自己一张牌。现压 `SKILL_PICK_CARD`（`fuwan_jing_moukui`，`mode: 'discard'`，候选为全部手牌 + 装备），由伏完选择（[game-actions.ts:14458](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L14458)）。

### 3. 斗地主地主位于下方时的农民座次

对手行原先统一反转，导致首先行动的一号位农民出现在左上方。现地主视角改为 `[二号位农民, 一号位农民]`，一号位农民在右上方（[GamePage.tsx:962](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.tsx#L962)）。

### 4. 赛后统计拆分“补牌 / 过牌”

- 补牌：交给队友的牌（同阵营手牌/装备转移），或当前回合的队友技能令其从牌堆获得的牌。
- 过牌：自身因技能从牌堆获得的牌。摸牌阶段保底 2 张（`base`）与无中生有/五谷丰登等牌本身效果获得的牌（`cause: 'card'`）不计入。
- 实现：`drawCards` 记牌 id，`noteGainedHandCards` 用牌区差集结算归属；当前回合角色与获得者同阵营且不是本人时计补牌，否则计过牌（[game-actions.ts:2426](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/game-actions.ts#L2426)、[combat-stats.ts:159](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/combat-stats.ts#L159)）。旧存档 `draws` 字段读入时迁移为 0。

### 断言

新增/调整 11 条：

- 谋溃-竞：延时锦囊自罚先询问弃哪张牌（[_checks.ts:6559](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L6559)）
- 谋溃（伏完）：使用【杀】后询问、都选先弃目标牌（[_checks.ts:6425](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L6425)）
- 谋溃（伏完）：被抵消后由目标选择弃伏完的牌（[_checks.ts:6434](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L6434)）
- 摸牌阶段保底 2 张不计入过牌（[_checks.ts:8986](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L8986)）
- 牌效果摸到的牌不计入过牌、队友摸牌计补牌且不计入自己的过牌（[_checks.ts:8994](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L8994)）
- 交给队友的牌计补牌、从敌方获得的牌两项都不计（[_checks.ts:9010](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L9010)）

### 验证

`npx tsc -b` 0 错误；`npm run check --workspace=client` 全部通过。

## 第十四批（P1，已修复）：AI 李肃【巧言】免伤 / 行动单元选择面板无按钮

本批来自作者按随机种子 `3727365513`（`mmwhwhvgs-1pn6dmx.a25` / `.a56`）反馈。未改动技能实现与 `generals.ts` 文本。

### 1. AI 李肃面对南蛮应放弃出【杀】，利用【巧言】免伤

【巧言】在回合外且武将牌上没有“珠”时防止受到的伤害，仅获得 1 个“珠”。AI 的【杀】/【闪】响应分支原先只要手里有牌就交，白白消耗一张【杀】，也浪费了回合内【献珠】所需的虚拟【杀】。

现新增判定 `qiaoyanWillPrevent`（[local-ai.ts:82](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L82)）：目标拥有【巧言】、当前不是其回合、`generalPile` 为空时，在闪避分支（[local-ai.ts:1169](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L1169)）与【杀】响应分支（[local-ai.ts:1291](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/local-ai.ts#L1291)）直接记 84 分选择放弃。有“珠”时不走此分支：此时受伤会把珠交给伤害来源，交【杀】抵挡仍然值得。

### 2. “选择本回合先行动的武将”对话框无按钮可点

`needChooseUnit` 为真时，`GamePage` 在 `.game-center.ask-overlay` 内渲染 `.action-unit-choice`。该浮层带 `transform`，因此成为内部包含块；面板自身的 `position: fixed`（窄屏为 `absolute`）使其脱离文档流、不贡献高度，浮层高度按内容算得 0，`overflow-y: auto` 随后把面板裁成不可见，只留下行动栏里常驻的引导文字“选择本回合先行动的武将”，看起来像卡死。

现让面板在浮层内回到文档流：`position: static`、清除 `transform` 与百分比 `max-height`（[GamePage.css:2433](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/pages/GamePage.css#L2433)）。浮层恢复真实高度后按钮正常显示。

### 断言与验证

- 新增 2 条 AI 断言（[`_checks.ts:1357`](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L1357)）：回合外无珠时南蛮不交【杀】（体力不变、获得 1 珠）；有珠时交【杀】抵挡（【杀】离开手牌、珠保留）。
- `npx tsc -b` 0 错误；`npm run check --workspace=client` 全部通过。
- 浏览器中确认 `button "主帅先动"` 出现在面板内，触发后日志输出“冷色方选择主帅先行动”并进入该武将的出牌阶段。内嵌浏览器视口为 0×0，仅做了 DOM 结构验证，未做像素级截图确认。

## 第十五批（P0，已修复）：对照 text / 无名杀 的规则偏差

作者确认「先修 P0 六项」；同时确认四项待核对项：凌操【独锋】应为“至少一项”、鲁芝【清忠】最少者唯一时自动选/多名时可选、张松【强识】应由发动者选择展示牌、李通【推锋】应按每 1 点结算。

### 1. 连营（界陆逊）：只给自己摸一张牌

- 文本：当你失去最后的手牌后，你可以令至多 X 名角色各摸一张牌（X 为你此次失去的手牌数）。
- 问题：触发只压一个“摸一张”的询问，结算固定给发动者本人。
- 处理：`triggerLianying` 增加 `lostCount` 参数并给出 `targetSelectOnActivate` 候选；弃牌阶段分支（turn-manager）同样带上 `lianyingMax` 与候选；确认结算按 `data.targetIndices` 为每名所选角色各摸一张。镇骨（一次弃置 `need` 张）改为传入张数。

### 2. 品第（陈群）：横置错对象 / 摸弃不询问 / 忽略选牌

- 文本：……令其摸 X 张牌或令其弃置 X 张牌……若其已受伤，**你**横置。
- 问题：`chainGeneral` 作用在目标身上；摸/弃按目标手牌数自动二选一，不询问发动者；弃置固定取 `lowValueCard(general)`，`cardIds` 完全未使用。
- 处理：`useCaseChenqunPindi` 改为按玩家选牌弃置（支持手牌与装备区），横置自己；新增选项处理器 `chenqun_pindi_effect`（摸 X / 弃 X 由玩家选择），弃置时逐张取目标最低价值牌。

### 3. 断发（周鲂）：上限取体力值

- 文本：本阶段以此法弃置的牌的总数至多为你的**体力上限**。
- 处理：`dfLeft` 改用 `maxHp`；`local-ai.ts` 同处同步修正（AI 判断与引擎口径一致）。

### 4. 移荣（族吴苋）：计数整局不清零

- 文本：出牌阶段限两次。
- 问题：`yirongUsesPhase` 只自增，全仓无复位点，第 3 次起永久失效。
- 处理：`runTurnStart` 的回合级复位块中加 `general.yirongUsesPhase = 0`。

### 5. 审时（蒯良蒯越）：转换技只有阳面，且状态永久锁死

- 文本：阳——出牌阶段限一次，将一张牌交给除你外手牌最多的角色，对其造成 1 点伤害；若其因此死亡，你可令一名角色将手牌摸至四张。阴——受到其他角色伤害后，观看其手牌并交给其一张牌，当前回合结束时若该牌仍在其区域，你将手牌摸至四张。
- 问题：`shenshiYin` 置 true 后无任何复位，阴面未实现；阳面目标未校验“手牌最多”；“令一名角色摸至四张”由引擎自动选人。
- 处理：阳面校验目标必须是除自己外手牌最多的角色、按玩家选牌交牌并记录；死亡时推送 `SKILL_CHOOSE_TARGET`（`kuailiang_shenshi_draw4`）由玩家选人。新增阴面：`dealDamage` 的受伤后时机入队 `kuailiang_shenshi_yin`（附带对方下标与自己的手牌候选），确认后交牌、记录 `shenshiGiftCardId/ReceiverIndex/Turn` 并把转换面切回阳；`runEndPhaseSkills` 统一检查交出的牌是否仍在接收者手牌/装备区，若在则摸至四张。

### 6. 拒战（严颜，阳）：禁用目标的标记写反

- 文本：阳——与其各摸一张牌，然后**其**本回合不能再对你使用牌。
- 问题：`forbiddenTargetIndex/Turn` 写在严颜自己身上，且 `forbiddenTargetTurn` 用了严颜的下标；校验读取的是“当前行动者”的同名字段，因此限制常态无效，反过来还会在严颜自己回合误禁其对来源用牌。
- 处理：改写到来源身上（`index=严颜`、`turn=来源下标`），与界严颜的实现保持一致。

### 7. 密诏（刘协）：拼点没赢时没有结算

- 文本：赢的角色视为对没赢的角色使用一张普通【杀】。
- 问题：`won` 为假时只写一行日志，没有出杀。
- 处理：对手赢时由对手对其使用无距离限制的【杀】。

### 断言与验证

- `client/checks/engine/_checks.ts` 新增「第十五批」小节 19 条断言：连营的目标选择与 X、品第的选牌/横置/摸弃询问、断发的体力上限口径、移荣的回合复位、审时的目标校验与阳阴转换及记录、拒战阳的限制落点与后续用牌被拒、密诏拼点没赢的出杀。
- `npx tsc -b` 0 错误；`npm run check`（含上下文键读写一致性 583 键）全部通过；`npm run check:regression` 通过；`npm run check:selfplay:fast` 20 局 0 失败、0 拒绝操作。

## 第十六批（P1，已修复）：延时锦囊转换与 AI 非法动作

批量自对弈（`npm run batch:bug -- --pool=brawl`，40 局 × 2 轮种子）没有卡死/异常/超时，但把「AI 以为能打、引擎不认」的拒绝动作压出来 12 类，逐条查到以下真实缺陷。

### 1. 界陆逊【谦逊】对延时锦囊不触发（P1）

- 太阳神文本（`lang/zh_CN/Package/StandardGeneralPackage.lua` 的 `:qianxun`）：当**延时锦囊牌**或其他角色使用的非延时锦囊牌生效时，若你是此牌的唯一目标，可将所有手牌扣置于武将牌旁。
- 现状：`maybeQianxun` 只在普通锦囊分支被调用，`handleTrickCard` 的延时锦囊放置分支（`【兵粮寸断】/【乐不思蜀】/【闪电】`）完全没有询问，谦逊只在「非延时」路径生效。
- 处理：延时分支放置前同样调用 `maybeQianxun`（与谦雅的处理口径一致：延时锦囊也算「成为锦囊牌的目标」）。

### 2. SP蔡文姬【默识】把延时锦囊记成可用牌名（P1）

- 文本：结束阶段，可将一张手牌当本回合出牌阶段内使用过的第一/第二张**基本牌或普通锦囊牌**使用。
- 现状：记录条件只判 `category === TRICK`，把【乐不思蜀】【兵粮寸断】【闪电】一并记进 `moshiCards`；结束阶段再把它改成手牌的牌名时，`trickType` 仍是被当作素材的那张普通手牌的 `undefined`，于是 `handleTrickCard` 落到 default，报「尚未实现该锦囊：overindulgence」（seed 9113 复现）。
- 处理：记录时排除 `trickType === DELAYED`；转写牌名时显式设置 `trickType`（基本牌 → 无，普通锦囊 → `INSTANT`），并记下 `originalTrickType`。

### 3. 转换牌离开判定区后丢失延时锦囊类型（P1）

- 国色/立牧/默识这类「把一张牌当某张牌」的转换只保存 `originalName / originalCategory`，还原时（`TRICK_TARGET_CARD_PICK` 的取判定区牌、定州）会把 `trickType` 删掉。
- 素材本身是【乐不思蜀】时（立牧允许「将一张牌当【乐不思蜀】」，手里就有乐不思蜀是合法的），还原后得到一张名为乐不思蜀、却没有 `trickType` 的坏牌：再打出就是「尚未实现该锦囊」。
- 处理：`Card` 新增 `originalTrickType`，四处转换点（界大乔国色、大乔国色、立牧 `putDelayedTrickAs`、默识）一并记录；新增 `restoreOriginalCard()` 统一还原 name/category/trickType，`TRICK_TARGET_CARD_PICK` 与 `expDingzhouTake` 都改用它。

### 4. 【默识】视为使用自指牌/群体锦囊时强制选目标（P2）

- 【桃】【酒】【无中生有】与【南蛮入侵】【万箭齐发】【桃园结义】【五谷丰登】【铁索连环】的目标由引擎自行展开，原实现在选完牌后一律弹「为该牌选择目标（其他角色）」，导致这些牌名只能空过或被拒。
- 处理：新增 `moshiNeedsNoTarget()`，命中后直接结算并询问第二段；第二段询问抽成 `pushNextMoshiStage()` 两处共用。

### 5. 界华佗【青囊】目标名单跨回合未清零（P1）

- 引擎在「弃牌、回复体力」之后才判断 `qingnangTurn !== turnSerial` 并清空 `qingnangTargets`，而「本阶段已受到过【青囊】」的校验在那之前，于是**上一回合**被青囊过的角色，在本回合第一次青囊时仍被判为「本阶段已经加过」（seed 9106/9110 稳定复现）。
- 处理：把「换回合则清空名单」的步骤提到校验之前；AI 侧 `pickQingnangPlan` 同步排除本回合已治疗的目标。

### 6. 界孙尚香【结姻】始终按基础版结算（P0）

- `handleUseSkillImpl` 会把 `sunshangxiang_jie_jieyin` 归一成基础 id `sunshangxiang_jieyin`（基础版技能存在时统一按基础 id 分派），但 `useCaseSunshangxiangJieyin` 里没有界版分支 —— 界孙尚香整局都在用「弃 2 张手牌」的基础结姻，界版「弃 1 张牌 / 置入装备」永远执行不到。
- 处理：基础分支按 `general.generalId === 'sunshangxiang_jie'` 转交 `useCaseSunshangxiangJieJieyin`。
- AI 侧同步修正：`knowsSkill` 按基础 id 匹配，界孙尚香也会命中经典【结姻】分支，两个分支都出价就会拿两张牌撞界版的单牌校验，现在经典分支排除界版。

### 6b. 界大乔【国色】缺少「摸一张牌」与限一次（P0）

- 同一个归一化问题：`daqiao_jie_guose` 被折成 `daqiao_guose`，基础版结算只把♦牌当【乐不思蜀】，界版的「选择结束后你摸一张牌」和「出牌阶段限一次」都没有生效，界大乔可以无限次放【乐不思蜀】且不摸牌。
- 处理：基础分支在 `hasSkill(general, 'daqiao_jie_guose')` 时转交 `useCaseDaqiaoJieGuose`（拆乐分支 `daqiao_jie_guose_discard` 本来就能命中，未受影响）。

### 7. 神刘备【龙怒】把自指红牌也当火【杀】（P1）

- 转换条件是 `targets.length > 0`，而 AI/界面给【桃】与装备牌传的是 `[自己]`，于是【桃】被当成火【杀】打自己、装备牌被当成火【杀】并被【杀】次数上限拒绝（seed 9229 两次，`used=1` 仍报「每回合最多使用 1 张【杀】」）。
- 处理：转换要求「目标中存在其他角色」（`targets.some(t => t !== general)`）；`legal-actions.ts` 补上龙怒阳形态的说明：红牌视为火【杀】且仍计次数，次数用完时不能再按原牌名出牌。

### 8. 限次判断口径不一致（P2）

- 引擎按 `skillBaseId` 记「本回合已发动」（`consumeSkillUse` 用归一后的 `skillKey`），AI 的 `onceUsed` 却按原样 id 比对，界/竞形态的技能（如界周瑜【反间】、界孙尚香【结姻】）会被重复报价。
- 处理：`onceUsed` 改用 `skillBaseId` 比对。

### 8b. 龙怒阴形态（锦囊→雷【杀】）未进入出牌合法性查询（P2）

- 阴形态下神刘备的所有锦囊牌都视为雷【杀】，但 `legal-actions.ts` 只按原牌名判断：【铁索连环】仍按多目标锦囊推荐、远距离【过河拆桥】仍算合法，实际到引擎里变成单目标【雷杀】，于是报「【杀】需要指定一个目标」「距离太远」（seed 9302 10 次、9323 3 次）。
- 处理：`cardUseInfo` 增加龙怒阴分支——锦囊牌一律按【杀】给出「攻击范围内的单一其他角色」候选，范围外与多目标锦囊自然被排除。

### 8c. AI 的基础版【国色】分支也命中界大乔（P2）

- 同「knowsSkill 按基础 id 匹配」的老问题：`knowsSkill(active,'daqiao_guose')` 对界大乔同样成立，基础分支没有 `onceUsed`，于是界大乔国色用完后仍被反复报价，撞上界版的「本回合已使用过此技能」（seed 9326）。
- 处理：基础版分支加上 `!knowsSkill(active, 'daqiao_jie_guose')`。

### 8d. 智迟免疫未进入目标候选（P2）

- 【智迟】（陈宫）生效期间【杀】与普通锦囊牌对其无效，`legal-actions.targetAllowed` 没有这一条，AI 仍会拿【决斗】指过去（seed 9502，balance_ext）。
- 处理：`legal-actions` 抽出 `zhichiImmuneNow()` 并接进 `targetAllowed`（杀类与普通锦囊）；同样地，判定区已废除（雄乱）的角色不再出现在延时锦囊候选里；AI 的【借刀杀人】选人（持刀者与被杀者）也跳过智迟角色（seed 9600/9738）。

### 8e. 伏骑 / 惴恐的响应与目标限制未进 AI 候选（P2）

- 【伏骑】（麹义）令距离 1 的其他角色不能打出【无懈可击】，AI 的 `negateOptions` 没有读 `negateWindow.fuqiBlockedIndices`（seed 9929）；【惴恐】/【龙临】要求本回合只能指定自己，引擎对群体锦囊会整张拒绝，而 AI 仍会出牌（seed 9959）。
- 处理：`negateOptions` 过滤伏骑名单；`legal-actions.useBlockReason` 在「只能指定自己」时禁掉群体锦囊（南蛮/万箭/桃园/五谷/铁索）。

### 8f. 玄注（陆凯）没有可用牌时仍被报价（P2）

- 阳形态可视为【杀/桃/酒】，阴形态为单目标锦囊：满血、已饮酒、次数用完或没有合法目标时，引擎会直接拒绝「没有可以视为使用的牌」，而 AI 只看「手里有 2 张牌、场上有敌人」（seed 99512）。
- 处理：引擎把可用性抽成 `lukaiXuanzhuUsable()`（阳/阴两套判定，与结算共用），AI 报价前先查。

### 9. AI 侧非法动作（P2）

统一到 `legal-actions.ts` 与各技能的相位标记，避免「报价 → 引擎拒绝 → 整阶段空过」：

- 出牌通行判断补上【止息】【屯储】【佐军】与【燃己】的回复限制（此前只有革制/复难/潜袭/雄乱/穆穆/巧说）。
- 【驳龙】按 `bolongPhaseKey`（本阶段）、【捷悟】按 `jiewuTurn`（本回合）、【极奢】按手牌上限 > 0、【品第】按已用类别与已选目标、【青囊】按本回合已治疗名单过滤。

### 断言与验证

- `client/checks/engine/_checks.ts` 新增：谦逊对延时锦囊触发、默识不记录延时锦囊/仍记录普通锦囊、转换牌还原后保留延时锦囊类型、普通锦囊还原不残留延时标记、界孙尚香结姻（单牌发动 + 体力低者回复）、龙怒阳形态不把自指【桃】当火【杀】、界华佗青囊换回合后不被旧名单拦截、界大乔国色摸一张牌且限一次。
- 复现种子全部转为 0 拒绝：9104/9105/9106/9110/9111/9116/9121/9128/9130/9138（第一批）、9113（默识）、9210/9230（结姻）、9216/9226（青囊）、9229（龙怒阳）、9208（归一 id 限次）、9326（国色重复报价）、9302/9323（龙怒阴）、9502/9600/9738（智迟）、9929（伏骑）、9959（惴恐）、99512（玄注）。
- 最终回归（收尾版本）：`npx tsc -b` 0 错误；`npm run check` 13 个套件全绿；`check:regression`、`check:selfplay:fast`（20 局）、`check:selfplay-pair`（20 局）、`check:selfplay-ddz`（20 局）、`check:audit` 全部通过。
- 批量自对弈（`--profile=bug`，搜索关闭，单局 30s）：brawl 40+30+30+30+30+30+40+30 局（seed 30000/30200/30300/30400/30500/30600/30900/30800 起）、balance_ext 30+20+20 局（seed 30100/30350/30960 起）、classic2013 20 局（seed 31000 起），卡死/异常/超时/崩溃/协议错误均为 0，**拒绝动作为 0**，各批退出码均为 0（中途出现的 30517/30529/30904/30911/30930 拒绝见 1d、1e，修复后重跑均为 0）。
## 第十七批（2026-11-17）：对照太阳神 / 无名杀复核族·谋·神系列

复核方式：逐将读 `client/src/engine/generals.ts` 的描述，与太阳神 `lang/zh_CN/Package/*.lua`、无名杀 `apps/core/character/**/skill.js` 的口径比对，再回到引擎实现核对时机、目标、数量、可选项与状态重置。批量自对弈（`--profile=bug`，brawl/classic2013 各 60 局）本轮**没有**拒绝动作，问题全部属于「规则口径」而非非法动作。

### 1. 已修复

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

### 1b. 误报更正

- 放逐（神司马懿·极略）曾被记为「`Math.max(1, …)` 让满血也摸 1 张」。放逐的时机是「当你受到伤害后」，结算时体力必然已经减少，已损失体力至少为 1，`max(1, …)` 只是把这一点写明，不是缺陷。已恢复原实现。

### 1c. 阶段键：给「出牌阶段」加实例序号（系统性修复）

`state.turnPhase` 在一回合的多个出牌阶段里取值相同（殿军、贵相、观微、整兵都会 `beginActionPhase`），凡按 `${turnSerial}:${turnPhase}` 记「本阶段限一次」的技能，在额外出牌阶段一律失效。改法：

- `GameState.actionPhaseSerial`（新增）：`beginActionPhase()` 进入时自增；`currentPhaseKey()` 只在出牌阶段拼上该序号，其他阶段保持原格式。
- 把 15 处手写的 `` `${state.turnSerial}:${state.turnPhase}` ``（`game-actions/index.ts` 11 处、`responses/slash.ts` 2 处、`damage.ts` / `responses/card-advantage.ts` 各 1 处、`local-ai.ts` 3 处）统一改为 `currentPhaseKey(state)`，避免写键与读键口径分叉。
- 移荣（族吴苋）：`beginActionPhase()` 里清零 `yirongUsesPhase`，「每阶段限两次」在新出牌阶段重新计数。
- 离论（族王广）：`skillsUsedThisTurn` 换成 `lilunPhaseKey`（本阶段键），「每种牌名每回合限一次」仍按回合；AI 同步改用 `lilunPhaseKey !== currentPhaseKey(state)`。
- 受益者还包括渐营、崇信、博龙、探锋、孤城、佚典、缚地等所有以阶段键记次数的技能。

### 1d. 阶段键统一后的残留：AI 侧 5 处手写旧键（P1）

把引擎里的阶段键统一到 `currentPhaseKey()` 时，`local-ai.ts` 里还有 5 处写成 `${state.turnSerial ?? 0}:${state.turnPhase}`（多了 `?? 0`，批量替换没命中）：刚鲠（`ganggengPhaseKey`）、崇信（`chongxinPhaseKey`）、夙仇（`scKey`）、秉纪（`bjKey`）、独守（`dsKey`）。引擎写新键、AI 读旧键，两边永远不相等 —— AI 以为本阶段还没发动过，于是重复报价，被引擎以「本阶段已发动过【技能】」拒绝。

- 复现：brawl seed 30517 / 30529，均为 `use_skill` 被拒：`本阶段已发动过♥花色的【秉纪】`。
- 处理：5 处全部改为 `currentPhaseKey(state)`；两个种子重跑 `rejected=0`。
- 防回归：`_import-guard-check.ts` 新增规则 C「阶段键统一由 currentPhaseKey 生成」，扫描 `src/**` 里手写 `${…turnSerial…}:${…turnPhase…}` 的文件（`base.ts` 自身除外），一旦再出现直接失败。

### 1e. AI 在「锦囊视为【杀】」形态下按锦囊的方式选目标（P2）

`local-ai.ts` 的 `use()` 只用 `info.targets.some(...)` 校验目标——目标数组为空时 `some` 恒为 false，等于放行；计划层 `applyPlayAction` 更是直接派发。真正的触发点是**龙怒（神刘备）阴形态**：普通锦囊视为雷【杀】，只能指定一名攻击范围内的角色，而 AI 仍按【铁索连环】的规则选了 `[1,0]` 两个目标，引擎转成【杀】后目标数不合法，回「【杀】需要指定一个目标」。

- 复现：brawl seed 30911（`rejected=3`）、30904 / 30930（各 1~2 次）。
- 处理：`use()` 与 `applyPlayAction()` 增加三条前置校验——①需要目标的牌（【杀】/伤害锦囊）目标为空直接不报价；②`info.targets` 非空时目标必须全在其中；③`active.longnuThunderPhase` 下的普通锦囊必须恰好一个目标。重铸（`extra.recast`）不是「使用」，三条校验都放行——否则【铁索连环】在无属性伤害时的重铸会被误拦。
- 结果：三个种子重跑均 `rejected=0`。

### 1f. 连破的「放弃」分支必须自己接回收尾（P2）

`advanceAfterTurn` 是被 `finishTurn` 同步调用的，把连破改成询问后它只能 `return`，回合就停在 `TURN_END`。改动只做了一半时（询问已加、响应处理器没加），确认会落到通用确认分支（未知技能 → 什么都不做），只有 `resumeStalledTurn` 的兜底会把回合推走 —— 表现是「连破问了、也确认了，但没有额外回合」。

- 处理：`turn-manager.ts` 把连破之后的收尾拆成导出的 `resumeAdvanceAfterTurn(state)`；`responses/special.ts` 新增 `SKILL_ACTIVATE_CONFIRM|simayi_shen_lianpo`：确认 → `activeGeneralIndex` 指向神司马懿并 `runTurnStart`，否则 `resumeAdvanceAfterTurn`。
- 断言：`_checks-skills-2.ts` 三条（询问而不自动执行 / 确认后由神司马懿持有额外回合 / 放弃后标记清空且回合继续推进）。

### 1g. 伏骑只挡住【杀】，普通锦囊牌的目标照常响应（P2）

伏骑的实现只挂在【杀】的逐目标结算（`fuqiSlash` → `DODGE.unavoidable`）与无懈窗口上，【决斗】【南蛮入侵】【万箭齐发】的目标仍被正常询问出牌。

- 处理：新增 `fuqiBlocksResponse(state, sourceIndex, targetIndex)`（同场存活、非自己、拥有 `quyi_fuqi`、攻击范围距离 = 1）。
  - 决斗：`executeDeferredTrickEffect` 的 `duel` 分支直接造成 1 点伤害，不再压 `ATTACK_DUEL`。
  - 南蛮 / 万箭：AOE 询问带上 `fuqiNoRespond`；`processAutoExecutePending` 在「无懈窗口已关闭」后直接结算 1 点伤害（与桃园结义同一时机口径），既保住逐目标的无懈询问，也不给目标一个无法提交的出牌提示。
- 【借刀杀人】不在此列：其目标「使用【杀】」是使用而非响应，无名杀的 `directHit` 同样只封响应。
- 断言：`_checks-skills-2.ts` 新增「伏骑令距离1的目标不能响应【决斗】，直接受到1点伤害」「伏骑给距离1的【南蛮入侵】目标标记不可响应」「无懈窗口关闭后直接受到1点伤害」。

### 1h. 爬塔模块遗留的未定义调用（编译失败）

`modes/Roguelike/roguelike-battle.ts`（新增未提交目录）里 `settleStep` 调用了不存在的 `applyTurnStartRules`，`npx tsc -b` 直接报 TS2304；同文件还有 `onBeforeAct` 里 `settleStep` 被调用两次、以及一条注释与 `reviveResting` 的函数声明粘在同一行（上一轮并发编辑合并留下的）。删掉未实现的调用，`onBeforeAct` 改为「先记录阵亡 → 再结算轮次规则」，注释换行。

### 2. 待修复（已定位，尚未动手）

- 无。金烬（谋戏志才）的口径差异已按「转化使用」改造：`use_skill` 一次动作即可声明牌名（`extra.jinjinName`）、支付本回合弃牌堆中花色互异的牌（`cardIds`）并直接给出目标（`targetIndices`），由 `applyJinjinCards` → `promptVirtualTrickTargets` 的直结算分支完成结算；界面与规则 AI 仍走原有的分步询问，两条路径并存。

### 3. 断言与验证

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

## 第十八批（2026-11-18）：规则电脑决策链路缺陷清单（AI 决策）

> 范围：选将 → 战略目标 → 集火目标 → 技能发动 → 手牌管理 → 出牌顺序。
> 不含技能结算实现本身（那部分见前十七批）。
> 状态：**P0-1 ~ P0-8 已修复并验证**；P0-7 的出牌段 if 链迁移列为后续（见该条末）。
> 本节编号 AI-P0-x 只在本节内引用，不占用 `F-xxx` 台账编号。

### 1. 决策链路与配置位置

| 环节 | 主要实现 | 数值/名单表 |
|------|----------|-------------|
| 选将/布阵 | `local-ai.ts` 的 `aiDraftRaw`、`draftScore` | `local-ai.ts` 的 `SKILL_SCORE`/`COMMANDER_FIT`；`general-meta.ts` 的 `GENERAL_ROLES`/`synergyWeight`；`position-score.ts` 的 `POSITION_WEIGHTS`/`POSITION_BASE`；`position-roles.ts` 的 `SLOT_OVERRIDE`/`ROLE_SLOT_BIAS` |
| 战略/预测 | `ai-strategy.ts`、`ai-memory.ts`、`ai-taunt.ts` | `ai-taunt.ts` 的 `GENERAL_TAUNT`；`deck-meta.ts` 的 `KEY_CARD_COUNTS` |
| 目标层 | `ai-objective.ts`、`ai-policy.ts` 的 `targetScore` | 目标序列与优先级写在 `ai-objective.ts` |
| 技能 | `local-ai.ts` 出牌段 + `pickSkillOptionRaw` | 分数为分支内常量，无独立表 |
| 手牌 | `local-ai.ts` 的 `keepValue`/`KeepContext`、`ai-keep.ts`、`ai-synergy.ts`、`hand-tendency.ts` | 同上，均为手写常量 |
| 出牌顺序 | `local-ai.ts` 的 `offer`/`ranked`、`ai-policy.ts`、`ai-pimc.ts`、`ai-value.ts` | `BASE_SCORE`/`EQUIP_BASE`/`PASS_SCORE`；`MACRO_MARGIN`；`VALUE_WEIGHTS` |

### 2. P0

#### AI-P0-1 暖色方选将顺序没有判定（已修复）

- 引擎已支持让先：`shared/src/index.ts` 的 `PICK_SEQUENCE` 是 `1-2-2-…`（16 抓），`local-match.ts` 的 `pickSequenceFor` 在 `yieldedPick` 时冷暖对调。
- 修复前：`local-ai.ts` 的 `aiDraftRaw` 固定 `handlePickYield(state, Faction.WARM, false)`，永远先选。
- 正确口径：池里**只有一个核心**时先选（否则白送）；**两个以上核心**时让先——对手只能拿第 1 抓，己方连拿第 2、3 抓。
- 修复：新增 `coreScoreOf` 与 `decidePickYield`（`local-ai.ts`）：
  - `coreScoreOf = scoreGeneral + 强协同邻居数×4 + Σ协同权重×0.5`（权重 ≥5 记为强协同）；
  - 核心线 = 池内最高分 −12，且最高分需 ≥60；核心数 ≥2 时让先。
- 断言（`_checks-ai.ts`）：唯一核心先选 / 两个以上核心让先 / 让先后序列为 `COOL,WARM,WARM` / 选将入口真的写入 `yieldedPick`（两个方向各一条）。
- 验证：`_checks-ai.ts` 全部通过。

#### AI-P0-2 目标层的 `targetIndex` 不落地（已修复）

- 修复前：`detectObjective` 产出的座位全仓唯一使用点是 `PlayTrace`；`offer` 只用 `sequence` 给 key 加分，战略目标只影响“用哪类牌”，不影响“打谁”。
- 修复：`ai-objective.ts` 新增 `objectiveFocusIndex(plan, enemies)`——保护队友 / 解队友延时这两类打的是自己人，返回 `-1`；座位不在敌方名单里也返回 `-1`。`local-ai.ts` 据此得出 `preferredTarget`，取代原先只看 `strategy.focusIndex` 的口径：
  - `terms()` 的目标评分加 `OBJECTIVE_TARGET_BONUS = 8`（覆盖杀/决斗/火攻/拆/顺等全部带目标动作）；
  - `focusBias()` 的集火加权改为 `preferredTarget`；
  - 目标层失效时自动退回战略层集火目标。
- 断言（`_checks-ai.ts` 的「目标层」块）：威胁更高的敌人被改选为目标 / 该座位成为动作目标 / 解队友延时不算敌方目标 / 座位不在敌方名单时不生效 / 无目标时不加权。
- 验证：`_checks-ai.ts` 全部通过，`tsc --noEmit` 0 错误。

#### AI-P0-3 三套目标公式并存（已修复）

- 修复前：`ai-strategy.focusScore`、`ai-policy.targetScore`（`clamp(-10,28)`）、`ai-taunt.tauntScore` 各排各的；`rankEnemies` 的 `+10`、`slashTargetValue` 的 `+35/+50/+70` 与 `targetScore` 的主帅 100（再乘 0.15）量纲互不相通。
- 修复：新增 `ai-policy.enemyRankScore(g, terms)` 作为“打谁”的唯一排序口径：
  主帅 40、威胁 12×0..3、失血 6/点、`hp≤1` 斩杀窗口 35、空手 4/张、已投入火力 4/次、集火 10、卖血 `backfire` 扣分。
  - `ai-strategy` 的 `focusScore` 改为调用它（传入 `threatLevel`、`damageBackfire`、本回合命中数）；
  - `local-ai` 的 `rankEnemies` 与 `enemyTargetScore` 改为调用它，删掉 `tauntScore*0.25 + identity*0.55` 的独立公式；
  - `ai-taunt.threatLevel` 去掉 identity 分量：身份一律由调用方单独计价，避开“主帅 40 + 威胁里的身份加成”双重计数；
  - `slashTargetValue` 保留杀特有项（必中、斩杀、八卦、铁索传导），基础分改用同一函数。
- 断言（`_checks-ai.ts`「目标层」块）：主帅优先于同条件边锋 / 威胁度拉高排序 / 集火加权只差 10 分 / 卖血将被压低；原有「集火目标优先敌方主帅」「残血目标优先于满血主帅」继续通过。
- 验证：`_checks-ai.ts` 全部通过，`tsc --noEmit` 0 错误。

#### AI-P0-4 排序不筛可达性（已修复）

- 修复前：`enemies = rankEnemies(...)` 含攻击范围外的角色，`inRangeFoes` 直到出杀前才过滤；`focusBias` 对够不着的集火目标照样 `+12`，伤害摊薄在打不到的人身上。
- 修复：新增 `ai-policy.reachableFocus(preferred, inRange)`——首选在可达名单里就用它，否则退到名单首位（调用方已按威胁排序），无可达目标返回 `-1`；`local-ai` 的 `focusBias` 改用该结果。
  拆 / 顺 / 决斗 / 火攻等不吃距离的动作仍走 `terms()`（`preferredTarget`），不受影响。
- 断言（`_checks-ai.ts`）：够得着保持首选 / 够不着退到可达首位 / 无可达目标不加权 / 无首选时用可达首位。
- 验证：`_checks-ai.ts` 全部通过，`tsc --noEmit` 0 错误；同批 `check:regression` 20 局、`check:selfplay:fast` 20 局（`failures=0 maxSteps=799 rejected=0`）通过。

#### AI-P0-5 候选门槛与执行门槛不一致（已修复）

- 修复前：`viable = candidates.filter(score > 0)`，而执行门槛是 `PASS_SCORE = 20`；0~20 分的动作进入 `choosePlan` 与 `turnValueOf` 的 `peers` 参与折算，之后又被 `break` 拦下——用不会执行的动作给别的动作抬分。
- 修复：新增 `ai-policy.viableActions(candidates, threshold)`，执行门槛先于计划评分；`local-ai` 把 `handOverflow` / `slackBias` / `kongchengPressure` / `passScore` 的计算整体前移到过滤之前，`viable` 改为 `viableActions(candidates, passScore)`；`noteThresholdDecision` 改按候选最高即时分判断门槛是否改变结论。
- 断言：低于门槛的动作不参与评分。

#### AI-P0-6 计划评分偏爱“候选多”的线（已修复）

- 修复前：`turnValueOf` 把同计划的全部同伴（含比自己高分的）都当作“后续”折算，两个候选互相把对方当后续，分数一起被抬高；候选多的线因此系统性占优。
- 修复：`turnValueOf` 只累计**比当前动作更低**的同计划同伴（高分同伴是前置，在它自己那一轮计价）；跨计划仍只取最高一项的 0.5。
- 断言：回合总收益只计更低的同计划后续 / 更高分的同伴不当作自己的后续 / 同分同伴不互相抬分。
- 验证：`_checks-ai.ts` 全部通过，`tsc --noEmit` 0 错误。

#### AI-P0-7 技能发动没有四维决策（已修复，选项/目标/时机三维落地）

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

#### AI-P0-8 抓将/布阵缺少对手建模（已修复）

- 修复前：`counterBonus` 只吃 `rivalPicked`，没有“对手下一抓会拿谁”的前瞻；`positionFit` 的 `matchup` 用对手平均能力向量；部署阶段只按自己的 `positionScore.total` 排序。
- 修复：
  - `predictRivalPick(pool, rivalPicked, myPicked)`：对手视角的一步预测（强度 + 与对手已选的配合 + 拆我方搭档），不跑 336 种布阵枚举，避免抓将阶段成倍变慢；
  - 抓将评分加反事实项：`denialStep = rivalNow.score - rivalAfter.score`（我拿走该候选后对手最佳分下降多少），乘 `RIVAL_STEP_WEIGHT = 0.4` 计入；**对手还没选人时不启用**——否则会把“已有两输出时补辅助”压成抢输出（实测出手）。
  - `PositionContext.matchupModel: 'average' | 'worst'`：`worst` 对对手每项能力取最大值（公式里除己方 offense 外都是减项，最大值就是最不利的一手），部署阶段改用 `worst` 做 minimax。
- 断言（5 条）：预测对手首选＝池内强度最高者 / 预测结果只来自候选池 / 抢走对手搭档后对手下一抓分数下降 / worst 对位不高于平均对位 / worst 对位影响位置总分。
- 实测：郭嘉+华佗+张飞+马超池里预测郭嘉（base 88 最高）；对手已抓郭嘉时，抢走黄月英使其下一抓从 79 降到 75；郭嘉坐冷主帅对吕布+华佗，平均对位 0.30、worst 对位 -0.24。

### 3. P1

1. ~~`useSkill` 没有 `cardUseInfo` 式预检~~（已修复，见 3.1）
2. ~~弃牌只用 `keepValue + suitAffinity`，不含队友需求、下回合行动顺序与距离~~（已修复，见 3.1）
3. ~~`guessHand` 的留牌权重是手写启发式，未校准；`evidenceFactor` 只覆盖闪/杀/桃~~（证据覆盖已补齐，见 3.1；权重仍为启发式）
4. ~~宏 PIMC 只取 4 条线、每线 2 个动作，`macroScore` 把中位数截到 ±20，`MACRO_MARGIN=8`；叶评估 `leafScore` 与 `valueOf` 是两套量纲~~（量纲已对齐并具名化，见 3.1；搜索宽度未动）
5. ~~`VALUE_WEIGHTS` 中 `commander_hp_diff`/`equip`/`delayed` 近零，`tempo` 为负；训练集为 300 局自对弈，存在自举偏差~~（方向已加守卫断言，见 3.1；权重未重新拟合）
6. ~~`aiRespond` 4681 行 switch，闪/无懈/部分拼点有前瞻与 trace~~（技能类分支的 trace 已统一兜底，濒死救桃补了可选前瞻，见 3.1；switch 未拆分）
7. ~~`analyzeStrategy` 依赖最近 48 条日志的中文正则，日志文案或同名武将会让统计静默失效~~（已改为读结构化事件，见 3.1；写日志侧的座位归属仍待补）
8. ~~数值配置分散在 6+ 文件，无单一来源与 schema 校验~~（已建 `ai-config.ts` 登记表与校验，见 3.1；hand-tendency 与 local-ai 的评分数值未纳入）

### 3.1 P1 进度

#### P1-1 `useSkill` 补上合法性预检（已修复）

- 修复前：`local-ai.ts` 的 `use()` 有 `cardUseInfo` 双保险，`useSkill()` 直接打到引擎；引擎一次拒绝就让候选整条作废，高价候选被拒还会把出牌阶段拉空。AI 各分支各写一份 `onceUsed`/`limitedUsed`，漏判无从发现。
- 修复：`legal-actions.ts` 新增 `skillUseInfo(state, active, skillId)`，与 `cardUseInfo` 同层同口径，只回答三类：
  - 次数：`skillUseBlocked`（限五次规则，键为 `skillBaseId`）；
  - 限定技：`usedLimitedSkills` 同时比完整 id 与基础 id（引擎写限定技时两种都有）；
  - 失效：`skillBlockedReason`（失去技能 / 势力不符 / 本回合或本阶段失效 / 完杀）。
  形态合成出来的伪 id（`xxx_mod1`）在武将定义里查不到，此时不拦持有性，避免误杀。
- 接线：`aiPlayOne` 的 `useSkill` 先过 `skillUseInfo`，不可用直接 `return false`。
- 断言（9 条）：持有且未失效可用 / 合成伪 id 不被误杀 / 已失去技能不可发动 / 本阶段失效不可发动 / 失效标记清除后重新可用 / 已发动限定技不可再发动 / 限定技标记不牵连其它技能 / 达到回合上限后不可发动 / 未达上限仍可发动。
- 验证：`_checks-ai.ts` 全部通过，`tsc --noEmit` 0 错误。

#### P1-2 弃牌模型补上下回合视角（已修复）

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

#### P1-3 手牌推断的证据覆盖补上无懈（部分修复）

- 修复前：`evidenceFactor` 只认 `dodge` / `slash` / `peach`；无懈窗口的“放弃”是一条完全公开的观察，却从来没进过推断。
- 修复：
  - `public-events.ts` 的 `DeclinedKind` 加 `'negate'`；
  - `handleNegateRespondImpl` 的放弃分支记 `noteDecline(state, passerIndex, 'negate', 0.45)`（取该玩家第一名存活武将）；
  - `ai-memory.ts` 把白名单改成 `EVIDENCE_KINDS`（闪/杀/桃/无懈），读取逻辑不变（同轮内、手牌没变多才生效，摸牌即作废）。
- 断言（2 条）：没打无懈会压低对手无懈估计 / 手牌变多后证据作废。
- 未解决：`hand-tendency.ts` 的留牌权重（1.35 / 1.3 / 1.15 等）仍是手写启发式，没有统计拟合；本次只补了证据覆盖，没有动权重本身——改动它需要可复现的样本集与对比指标，并入 P1-5 的数值校准一起做。
- 验证：`_checks-ai.ts` 全部通过，`tsc --noEmit` 0 错误（首次报 `keyof KEY_CARD_COUNTS` 不可赋给 `DeclinedKind`，收窄后通过）。

#### P1-4 宏搜索的量纲与轴制具名化（已修复，宽度未动）

- 修复前：`ai-pimc.ts` 的 `macroScore` 与 `sequentialStop` 各自写一份 `Math.max(-20, Math.min(20, median / 10))`，`local-ai.ts` 的 `play_rollout` 路径再写一份——三个魔法数没人对得一起。
- 修复：抽出 `MACRO_UNIT = 10`（10 叶分 = 1 规则分）与 `MACRO_CLAMP = 20`（半格），`macroScore` 成为唯一合成入口，`sequentialStop` 与 `play_rollout` 的 `bonusOf` 都改调它；函数注释直接给出“`MACRO_CLAMP × MACRO_UNIT = LEAF_SCALE / 2`”的量纲关系。
- 断言（5 条）：正向微调被钳在半格 / 负向同样钳制 / 未触钳制时按 1:10 折算 / 钳制与叶分同量纲 / 无样本时保持先验。
- 未解决：`pickMacroReps` 仍是 `topK ? 4 : 3` 线、每线最多 2 个动作。改宽会直接抬高单次决策的推演步数，属于行为/性能权衡，必须按 AGENTS.md 用 `check:swing` 做 A/B 再动，不在本次范围内。
- 验证：`_checks-ai.ts` 全部通过，`tsc --noEmit` 0 错误。

#### P1-5 价值先验加方向性守卫（部分修复）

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

#### P1-6 响应决策的可观测性与救桃前瞻（已修复，switch 未拆）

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

#### P1-7 `analyzeStrategy` 改读结构化事件（已修复）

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

#### P1-8 数值配置建登记表与 schema 校验（已落地）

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

### 4. P2

1. ~~没有联合行动规划（暖二连/冷四连的队友配合），只有 `teamView` 的粗加成~~（已补本回合接力账本，见 4.1；整回合规划器仍未做）
2. ~~审计补丁层（`beginDecision`/`thresholdFor`/`forcedPlayRule`）可在运行时改写决策，行为由“代码默认 + 补丁”两层决定~~（改写已可追溯，见 4.1；补丁仍在运行时生效）
3. ~~选将几张表（`GENERAL_ROLES`、`POSITION_ROLE_BY_ID`）独立维护，新增武将需多处手改~~（已建一致性审计与缺口守卫，见 4.1；缺口数据仍需人工补）

### 4.1 P2 进度

#### P2-1 联合行动的接力账本（部分落地）

- 修复前：`analyzeStrategy` 的 `ourHits` 是全窗口累计，不区分回合；`StrategyView` 也不暴露「本回合队友打了谁」。暖二连/冷四连里第二个出手者看不到第一个人的投入，只能靠 `teamView` 的剩余行动数粗估。
- 修复：
  - `LogMeta` 加 `round`，由 `addLog` 统一写入——这是「同一回合内谁打过谁」的唯一可靠来源；
  - `analyzeStrategy` 的集火接力只统计**本回合**出手：上回合打过的人不再被算成本回合进度，否则第二个出手者会一直叠同一个目标而不去补刀；
  - `StrategyView` 新增 `teamCommitment`（本回合我方对每个敌方座位的出手次数），供出牌层直接读；
  - 旧日志没有 `round` 时退回旧口径，不把接力一刀切掉。
- 断言（2 条）：接力账本只统计本回合 / 没有回合号的旧日志仍计入。
- 未解决：这是「账本」而不是「规划器」。真正的联合规划（暖二连两人分工：一人压血、一人收割）需要跨角色的动作序列搜索，属于新模块；本次只把「第二个人不知道自己人做过什么」这个信息缺口补上了。
- 验证：`_checks-ai.ts` 全绿（`[战略]` 共 10 条），`tsc --noEmit` 对本批 0 错误。

#### P2-2 补丁改写可追溯（已修复）

- 修复前：补丁层只有 `counters`（命中几次），没有记录「把谁从多少改成多少」。行为出问题时无法快速判断是代码默认变了还是补丁改写导致的，A/B 结论也难归因。
- 修复：
  - `ai-variant.ts` 新增 `PatchChange` 与 `takePatchChanges()`；
  - `applyPatchToOptions` / `applyChoicePatches` 在**真正改动候选**时记录 `hook` / `ruleId` / `target` / `kind` / `before` / `after`（否决记 `after = null`）；
  - 推演期间（`muted`）不记，避免假设性改写混进对局记录。
- 断言（7 条，`[补丁可追溯]`）：无补丁时不产生改写记录 / 优先级改写可追溯到具体规则 / 改写记录含改前改后 / 候选分真的被改 / 否决记录标记为删除 / 被否决的候选确实消失 / 卸载补丁后回到零改写。
- 踩到的坑（已记账）：首轮断言全红，原因是测试里的规则没写 `hook: 'respond'`，缺省被归入 play 阶段，`applyChoicePatches` 直接跳过。说明补丁规则的 `hook` 缺省值容易踩——写响应阶段规则时必须显式声明。
- 验证：`_checks-ai.ts` 全绿，`tsc --noEmit` 对本批 0 错误。

#### P2-3 选将表一致性审计（已修复；梯度表已于 2026-11-22 删除）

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

### 5. 下一步

P0 已全部落地。下一步按 P1 顺序推进：`useSkill` 预检 → 弃牌模型 → `guessHand` 校准；每项单独提交，并按 AGENTS.md 用 `check:swing` 做方向初筛、`check:regression` 防漂移。

---

## 第十九批（2026-11-18）：技能规则口径补正（高视 / 渐专 / 龙临 / 节钺）

> 对照太阳神三国杀（`lang/zh_CN/Package/*`）与无名杀（`apps/core/character/**`）的同名实现逐条比对后确认的四处偏差。
> 状态：**四条均已修复并验证**。

### 1. 高视（族杨修）：可用牌被白名单砍掉，目标也无法选择（P2）

- 修复前：`game-actions/index.ts` 的 `canGaoshiUse` 只放行「装备 / 桃 / 无中生有」三类，亮出的【杀】【决斗】【过河拆桥】等一律被当成“用不了”跳过；即使放行，`useGaoshiCard` 走的是 `tryFreeUse`，没有目标选择入口，带目标的牌必然打不出去。
- 参考：无名杀 `huicui/skill.js` 的高视对亮出的牌逐张给出 `chooseToUse`，目标由玩家点选。
- 修复：
  - `legal-actions.ts` 抽出 `cardUseInfoOutsideAction(state, active, card)`（与出牌阶段同一套次数 / 目标 / `useBlockReason` 规则），`cardUseInfo` 改为「阶段校验 + 该函数」，`state.activeGeneralIndex` 换成 `generals.indexOf(active)`；
  - 高视改用该函数判定可用性，`useGaoshiCard` 返回 `'deferred' | 'used' | 'failed'`：需要目标的牌先压入 `SKILL_CHOOSE_TARGET|yangxiu_zu_gaoshi_target`，选定后再经 `dispatchCardUse` 使用（群体锦囊与装备 / 桃 / 酒仍按原路径直接结算）；
  - 新增 `SKILL_CHOOSE_TARGET|yangxiu_zu_gaoshi_target` 响应与 AI 分支（优先残血敌人）。

### 2. 渐专（谋曹爽）选项 3：重铸仍只认手牌（P2）

- 修复前：`recastLowestCards` 只遍历 `owner.hand`，装备区的牌无法参与重铸。
- 参考：无名杀 `huicui/skill.js` 的 `dcjianzhuan` 用 `chooseCard(..., "he", ...)` 选牌重铸。
- 修复：`recastLowestCards` 合并手牌与装备区，仍按 `cardKeepValue` 取最低的 X 张。

### 3. 龙临（闪赵云）：“只能指定自己”的时机与主体都不对（P2）

- 修复前：`confirmCaseShanzhaoyunLonglinDuel` 在【决斗】尚未结算时就给杀的使用者置 `onlySelfTargetPhase = true`，一旦决斗没造成伤害也会锁死其目标。
- 参考：无名杀 `jsrg/skill.js`、`onlyOL/skill.js` 由“造成伤害后”的子技能施加限制。
- 修复：`useVirtualDuel` 增加 `longlin` 参数，把这次虚拟【决斗】的牌 id 记在杀的使用者身上（`longlinDuelCardId`）；`damage.ts` 在该牌真正造成伤害时清标记并给**受伤者**置 `onlySelfTargetPhase`。

### 4. 节钺（谋于禁）：谁获得护甲由引擎代选，交牌只认手牌（P2）

- 修复前：`options.ts` 用 `jyPool.find(g => g.faction === general.faction && g.hp < g.maxHp) ?? ...` 自动挑目标；交牌候选只列 `jyTarget.hand`，装备区的牌交不出去。
- 参考：无名杀 `sb/skill.js` 的节钺由发动者选目标，目标用 `chooseCard(..., "he")` 自己决定交哪张。
- 修复：确认发动后先压入 `SKILL_CHOOSE_TARGET|yujin_mou_jieyue` 选目标（`index.ts` 结算），交牌候选改为手牌 + 装备区，`yujin_mou_jieyue_give` 用 `detachCardFromHandOrEquip` 结算；AI 分支给最需要的己方（已受伤优先）。

### 5. 断言与验证

- `_checks-core.ts`：节钺 4 条（由发动者选目标 / 目标获得护甲 / 目标决定交不交牌 / **可以交出装备区的牌**）；龙临 3 条（可发动 / **决斗未造成伤害前不限制使用者目标** / **因决斗受到伤害后受伤者本阶段只能指定自己**）。
- `_checks-skills-2.ts`：渐专补「**选项 3 可以重铸装备区的牌**」。
- `_checks-skills-3.ts`：高视补「亮出的【杀】进入使用询问」「使用【杀】时先询问目标」「目标只给出攻击范围内的角色」「【杀】被真正使用出去」四条。
- 验证：`npx tsc -b` 0 错误；`npm run check` 全绿（含询问覆盖检查、依赖方向检查、技能 id 契约检查）；`selfplay:bug` brawl 50 局（seed 40000 起）+ classic2013 40 局（40100 起）共 90 局，卡死/异常/超时/崩溃/协议错误均为 0，**拒绝动作为 0**。

## 第二十批（2026-11-18）：觉醒技时机 / 跳过摸牌阶段的联动 / 延时锦囊移交

复核方式：以 `generals.ts` 文案为裁决口径，对照无名杀 `apps/core/character/**/skill.js` 与太阳神 `lang/zh_CN/Package/*.lua` 文案，再回到引擎核对实现。本轮批量自对弈（`--profile=bug`）无拒绝动作，问题均在“规则口径”一侧。

### 1. 勤学（界吕蒙）：只在结束阶段觉醒，且没有「回复1点体力」分支（P1）

- 修复前：`turn-manager.ts` 的觉醒判定只写在结束阶段（`finishTurn` 内），且确认处理器恒 `drawCards(state, 2)`；文案是「准备阶段或结束阶段……减1点体力上限并选择一项：1.摸两张牌；2.回复1点体力」。
- 参考：无名杀 `refresh/skill.js:15988-16008`（`trigger: { player: ['phaseZhunbeiBegin','phaseJieshuBegin'] }`、`chooseDrawRecover(2, true)`）；太阳神 `OLStrengthenPackage.lua:64-66`（「准备阶段或结束阶段……回复1点体力或摸两张牌，然后获得“攻心”」）。
- 修复：抽出 `maybeQinxue(state, general)`，在准备阶段与结束阶段各判一次；确认改为**带选项**的 `SKILL_ACTIVATE_CONFIRM`（`draw` / `recover`，不再 `autoExecute`），结算移到 `options.ts` 的 `lvmeng_jie_qinxue` 条目，选完再授予【攻心】。

### 2. 截輜（界徐晃）：只有兵粮寸断会触发（P2）

- 修复前：摸牌写死在 `resolveJudge` 的兵粮寸断生效分支里，巧变 / 奋励 / 整论 / 宽释（以及任何以 `skipDraw` 进入 `finishJudgePhaseAndContinue` 的路径）都不触发；文案是「锁定技，当一名其他角色跳过摸牌阶段后，你摸一张牌」，与“为什么跳过”无关。
- 参考：无名杀 `refresh/skill.js:5423-5446`（`trigger: { global: ['phaseDrawSkipped','phaseDrawCancelled'] }`）；太阳神 `TenyearStrengthenPackage.lua:314`（十周年口径与本项目文案一致）。
- 修复：新增导出函数 `notifyDrawPhaseSkipped()`，在 `finishJudgePhaseAndContinue` 收到 `skipDraw = true` 时统一触发（覆盖兵粮寸断、巧变、奋励、神速等），宽释与整论这两条直接 `beginActionPhase` 的路径各自显式调用；`resolveJudge` 里的内联循环删除。

### 3. 闪电移交：按下标 +1，且不校验接收方的判定区（P2）

- 修复前：`nextAliveAfter()` 取 `state.generals[(idx + step) % n]` 第一个存活者，判定区已废除（雄乱）或已有【闪电】的角色照样会被置入。
- 参考：太阳神 `StandardPackage.lua:113`「否则将此牌移至其下家判定区」；无名杀 `library/element/player.js:9774-9789`（沿 `getNext()` 找第一个 `lib.filter.judge` 通过者，判定区废除者与已有同名判定牌者跳过，无人可接收时不再置入）。
- 修复：改用 `nextJudgeReceiver(state, fromIdx, cardName)`：跳过判定区已废除、已有同名延时锦囊的角色；无人可接收时走原有的“置入弃牌堆”分支。未使用的 `nextAliveAfter` 一并删除。

### 4. AI 的觉醒就绪阈值与引擎不一致：武继 / 凿险 / 自立（P3）

- 引擎侧阈值分别是 `damageDealtThisTurn >= 3`（武继，`turn-manager.ts`）、`田 >= 3`（凿险）、`权 >= 3`（自立）；`ai-taunt.ts` 的 `awakenReady` 三处都写 `>= 2`，AI 会提前把觉醒技当“就要成了”抬高仇恨。
- 参考：太阳神 `SPPackage.lua:470`（武继「至少3点伤害」）、`MountainPackage.lua:28`（凿险「至少三张“田”」）；无名杀 `sp/skill.js:44743-44767`（`player.getStat('damage') >= 3`）。
- 修复：三处阈值改为 `>= 3`，与引擎同一口径。

### 5. 缔盟 / 界缔盟：AI 选出的两名目标差值超过自己的手牌（P2）

- 修复前：`local-ai.ts` 的候选写死「队友手牌 ≤1、敌人手牌 ≥3」，两者之差（= 需要弃置的牌数）常常大于鲁肃自己的手牌数，引擎以「需要弃置 X 张牌」拒绝。
- 复现：brawl seed 60068，`use_skill` 被拒 2 次（`rejected=2`）。
- 修复：新增 `pickDimengPair(allies, enemies, self, handCount)`——在「队友少、敌人多」的方向上枚举组合，只保留 `0 < 差值 ≤ 自己手牌数` 的组合并取差值最大者，没有可用组合就不报价；标版与界版共用。
- 结果：seed 60068 重跑 `rejected=0`；brawl 100 局（60000 起）重跑 `rejected=0`。

### 6. 断言与验证

- `_checks-core.ts` 新增：勤学「准备阶段也能觉醒」「准备阶段觉醒后进入结算询问」「觉醒时给出摸牌/回复两个选项」「选择回复时体力+1且不摸牌」「选择回复同样获得攻心」，并把原有用例改为按 `draw` 结算；截輜 3 条（宽释跳过摸牌阶段时摸一张 / 兵粮寸断跳过摸牌阶段时摸一张 / 自己跳过摸牌阶段不触发）；闪电 3 条（跳过判定区已废除者 / 跳过已有闪电者 / 移交给下一个可以接收的角色）。
- `npx tsc -b` 0 错误；`npm run check` 全绿。
- 批量自对弈（`--profile=bug`，搜索关闭）：brawl 100 局（seed 60000 起）+ classic2013 100 局（60100 起）共 200 局，卡死/异常/超时/崩溃/协议错误均为 0，**拒绝动作为 0**；修复缔盟后同段重跑仍 0 拒绝，另加 brawl 100 局（70000 起）+ balance_ext 60 局（70100 起）共 160 局，同样全部为 0。

## 第二十一批（2026-11-18）：限定技的消耗时机 / 良助与返乡的记录口径

### 1. 良助（SP孙尚香）：选项一也被记成“令其摸牌”，返乡条件失真（P1）

- 生效实现是 `game-actions/options.ts` 的选项处理器（技能注册表先于 `handleSkillActivateConfirm` 的 switch 命中），它**完全不记录**`liangzhuHelped`；另外 `index.ts` 的 `confirmCaseSpSunshangxiangLiangzhu` 则在选择前无条件记录一次。
- 后果：走生效路径时【返乡】永远无法满足「场上有已受伤且你发动过“良助”令其摸牌的角色」；若走到兜底路径，则选选项一（自己摸一张）也会被记上，反而是误触发。
- 参考：太阳神 `SPPackage.lua:207` 与项目文案一致——只有选项二的「令其摸两张牌」才是“令其摸牌”。
- 修复：`options.ts` 的 `'sp_sunshangxiang_liangzhu'` 只在 `action === 'target'` 分支记录 `healer.generalId`；`index.ts` 的兜底分支同样把记录移进选项二分支。

### 2. 焚城（李儒）：先消耗限定技再校验目标（P2）

- 修复前：`markLimited('liru_fencheng')` 写在 `fcOrder.length === 0` 的检查之前，只剩自己存活时返回错误却已经把限定技用掉。
- 修复：把 `markLimited` 移到目标序列构建与校验之后。

### 3. 解烦（韩当）：没有任何角色攻击范围含目标时白耗限定技（P2）

- 修复前：`markLimited('handang_jiefan')` 在 `jfSeq` 构建之前，`jfSeq` 为空时直接 `return`，限定技已消耗但没有任何结算。
- 修复：`jfSeq` 为空时返回「没有攻击范围内含该角色的其他角色」，`markLimited` 移到校验之后；AI 侧 `pickJiefanTarget` 本来就要求 `enemies >= 2`，不会因此被拒。

### 4. 收尾 `dodge-response` 抽取（并发会话遗留的半成品，P0 构建）

- `game-actions/dodge-response.ts`（新增文件）里的 `handleDodgeResponse` / `handleDodgeSucceeded` / `dodgeDeclineWeight` / `hasBaguaArmor` / `isCardUsableAsDodge` / `jianECannotNegate` / `markJianENegate` 没加 `export`，而 `index.ts` 已经删掉本地副本并改成从这里导入；同时该文件用到了 `calcKillDamage` 但 `DodgeResponseDeps` 里没有，`discardRandomHandCardOf` 的依赖签名被写成 `(state, owner, count)` 与实现 `(state, picker, victim)` 不符。`npx tsc -b` 因此报 11 个错误。
- 修复：补齐 7 个 `export`；`DodgeResponseDeps` 增加 `calcKillDamage` 并在 `initDodgeResponse` 注入，三处调用改为 `deps.calcKillDamage(...)`；依赖签名改成与实现一致。

### 5. 追忆（界步练师）：目标不可选 + 缺「死亡时再次发动」（P1，已修复）

- 修复前：`confirmCaseBulianshiZhuiyi` 直接取「已损失体力最多」的其他角色结算，人类玩家没有选择权；文案后半句「然后你死亡时，可以对其再次发动本技能」完全缺失，`handleDeath` 里没有对应分支，也没有记录上一次的目标（`GeneralInstance.zhuiyiUsed` 声明了却从未被读过）。
- 参考：`generals.ts:1976` 文案「限定技，结束阶段，你可令一名其他角色摸三张牌并回复1点体力。然后你死亡时，可以对其再次发动本技能。」——① 目标是「你令」的选择项；② 死亡时的对象就是结束阶段选定的那个「其」。
- 修复：
  - 结束阶段的询问改为 `targetSelectOnActivate: true, maxTargets: 1`；`game-state.ts` 的 `activationInputsFor` 补 `bulianshi_zhuiyi` 分支（候选＝除自己外的存活角色），界面据此先点角色再点「发动」。
  - `confirmCaseBulianshiZhuiyi` 读 `data.targetIndices` / `data.targetIndex`，校验「存在 / 存活 / 非自己」后结算；只有未传目标（旧界面）才退化为「损失体力最多」的自动选择。实际结算抽成 `settleZhuiyi()` 供两处复用，并把座位写进 `zhuiyiTargetSeat`（`shared` 里从未被读过的 `zhuiyiUsed?: boolean` 换成座位号）。
  - `damage.ts` 的 `handleDeath` 增补分支：`zhuiyiTargetSeat` 存在且该角色仍存活时，用 `askSkill(dead, 'bulianshi_zhuiyi_die', …)` 询问；`index.ts` 新增 `confirmCaseBulianshiZhuiyiDie` 复用 `settleZhuiyi()`。未发动过追忆就阵亡时不询问，因为没有「其」可选。
  - AI 侧：`bulianshi_zhuiyi` 从 `aiAutoConfirm` 移出，改在 `SKILL_ACTIVATE_CONFIRM` 分支按「已损失体力×10 − 手牌数」挑己方（无己方时挑损失最多的人）报价，不再留空目标；`bulianshi_zhuiyi_die` 加入 `aiAutoConfirm`（纯收益）。

### 6. 断言与验证

- `_checks-skills-1.ts` 新增：华佗回血时询问良助、选项一不记录“良助令其摸牌”、未令他人摸牌时 SP孙尚香不发动返乡、选项二记录该角色且其受伤后返乡觉醒（并失去良助、获得枭姬）、无人攻击范围内含目标时解烦报错且不消耗限定技。
- `_checks-skills-1.ts` 追忆 11 条：询问声明可提前选目标且候选不含自己／令指定角色摸三张并回复1点体力／不再自动改成「损失体力最多」的角色／记录死亡时可再次发动的对象／标记限定技已用／不能指定自己／被拒时不消耗限定技／阵亡时询问再次发动／再次发动时目标摸三张并回复1点体力／未发动过时阵亡不询问／AI 会指定目标并发动。
- 验证：`node scripts/run-engine-checks.mjs checks/engine/_checks-skills-1.ts` 全部通过；`npx tsc -b` 0 错误；`npm run check` 全绿；`npm run selfplay:bug` brawl 60 局 + classic2013 40 局，0 拒绝、0 卡死/异常/超时/崩溃/协议错误。

---

## 第二十二批（2026-11-18）：「由你指定」的玩家选择权 / 苦渡不再自动发动

> 排查方法：`confirmCase*` 里「有 `.sort()` 选人、却没有任何询问」的一类逐条对照 `generals.ts` 文案与参考实现；
> 另按技能类型扫了「限定技未记录消耗」「锁定技仍发可选询问」两组（后一组多为合法的二选一，未立案）。

### 1. 诱敌（周鲂）：目标从「由你令一名其他角色」变成引擎自选（P2，已修复）

- 文本（`generals.ts:2106`）：「结束阶段，你可以令一名其他角色弃置你的一张手牌，若此牌不为【杀】，你获得其一张牌；若为黑色牌，你摸一张牌。」
- 参考：无名杀 `apps/core/character/yijiang/skill.js` 的 `youdi` 用 `player.chooseTarget({ filterTarget: lib.filter.notMe })` 由周鲂选目标；随后是 `target.discardPlayerCard({ target: player, position: 'he', forced: true })`，即由**该角色**弃置周鲂的牌。
- 修复前：`confirmCaseZhoufangYoudi` 直接取「手牌最多的其他角色」；弃牌走的是 `lowValueCard` + 手动 `hand.splice` + `discard.push`，等于周鲂自己挑最差的牌，且绕过了醇醪 / 明哲 / 屯田 / 奋激 / 缑德这些弃牌钩子。
- 修复：
  - 结束阶段询问加 `targetSelectOnActivate: true, maxTargets: 1`，并在 `game-state.ts` 的 `activationInputsFor` 增补 `zhoufang_youdi`（候选＝除自己外的存活角色，与无名杀的 `notMe` 一致）。
  - `confirmCaseZhoufangYoudi` 读 `data.targetIndices` / `data.targetIndex` 校验后结算；未传目标（旧界面）才退化为「手牌最多者」。
  - 弃牌改走 `discardRandomHandCardOf(state, 该角色, 周鲂)`：手牌对它是暗牌取随机一张，并补齐弃牌钩子。
  - AI：`zhoufang_youdi` 从 `aiAutoConfirm` 移出，改在 `SKILL_ACTIVATE_CONFIRM` 分支优先挑手牌最多的敌方。

### 2. 断肠（界蔡文姬）：「你指定一名角色」成了「自动挑敌方最强者」（P2，已修复）

- 文本（`generals.ts` 界蔡文姬断肠）：「锁定技，当你死亡时，你指定一名角色，其选择失去一个武将技能。」
- 修复前：`handleDeath` 里按 `traitsOf` 算能力分，自动选敌方能力最强者，蔡文姬本人没有任何指定权；且没有任何询问，玩家看不到「指定了谁」。
- 修复：
  - `damage.ts` 抽出 `duanchangSkillOptions(victim)`（可失去的技能项：排除锁定 / 限定 / 觉醒技与已失去的），并在 `handleDeath` 用它筛候选，改成 `askChooseTarget(dead, 'caiwenji_jie_duanchang_target', …)`。
  - `responses/card-advantage.ts` 新增 `SKILL_CHOOSE_TARGET|caiwenji_jie_duanchang_target`：校验后按被指定者的技能项生成原来的 `SKILL_ACTIVATE_CONFIRM`（选项由**被指定者**选）。
  - AI：`caiwenji_jie_duanchang_target` 在 `SKILL_CHOOSE_TARGET` 分支挑手牌最多的敌方。

### 3. 苦渡（族杨众）：限定技全自动发动，目标可能是敌人（P1，已修复）

- 文本（`generals.ts:1797`）：「限定技，结束阶段，你可以重铸两张牌，令一名角色于其回合结束时摸一张牌直到其以此法获得了X张牌（X为你重铸的牌的点数之差且至多为5），然后其于最后一个以此法获得牌的回合结束后执行一个额外的回合。」
- 修复前：`finishTurn` 直接调 `triggerKudu(state, general)`：只要手牌 ≥ 2 就**自动**消耗限定技（`kuduUsed = true`），自动挑最不值钱的两张重铸，自动把「后续摸 X 张 + 一个额外回合」送给**手牌最多的人**——完全可能是敌人，且玩家没有任何拒绝的机会。
- 修复：
  - `triggerKudu` 增加可选参数 `picks` / `target`（不传时保留原来的自动选择，供 AI 旧报价兜底）。
  - `finishTurn` 改为压入 `SKILL_ACTIVATE_CONFIRM`（`endPhaseSkill`，带 `targetSelectOnActivate` + `cardSelectOnActivate`，2 张、候选为自己手牌），由 `confirmCaseYangzhongKudu` 校验后结算；放弃则不消耗。
  - `game-state.ts` 的 `activationInputsFor` 增补 `yangzhong_zu_kudu`（目标＝其他存活角色，牌＝自己手牌）；界面一次提交「选牌 + 选人」。
  - AI：新增分支挑「最废的两张 + 手牌最多的己方」，没有己方时退到任意其他角色。

### 4. `shared/src` 拆分成 `types/*` 后的漏 import（构建修复，非技能缺陷）

- 工作区里 `shared/src/index.ts` 已改为 `export * from './types/*'`，其中 `types/general.ts` 自带 `./cards` 的 import，但 `types/state.ts` 与 `types/protocol.ts` 没有任何 import：`npx tsc -b --force` 报 666 个错误（`Cannot find name 'Faction'` 等 95 处集中在 types，其余是 `{}`/`unknown` 的连锁），`run-engine-checks` 也会在 `Faction.WARM` 处抛 `ReferenceError`。
- 修复：按符号归属补两块 import（`state.ts` 引 `./cards` / `./general` / `./protocol`，`protocol.ts` 引 `./cards` + `type` 引 `./state`，后者用 `import type` 断开运行时环）。`npx tsc -b --force` 归零。

### 5. 待修（已定位，未动手）

> 第二十三批已把下面三条全部修掉（诫训 / 荐降 / 绝途），保留本节作为修复前记录的原文。

- **诫训（薛综）**：`turn-manager.ts` 里 `xuezong_jiexun` 的「令一名其他角色摸场上♦牌数张，再弃此前发动次数张」由引擎按「首次给队友、之后给敌人、取牌最多者」自动选人，文案是「一名其他角色」，应改成由薛综指定（同诱敌的改法：`targetSelectOnActivate` + 确认分支读 `data.targetIndices`）。
- **荐降（蒯良蒯越）**：「令全场手牌数最少的一名角色摸一张牌」在并列最少时由引擎取数组第一个，应由持有者选择并列者之一（候选＝手牌数最少者）。
- **绝途（族杨众）**：「令一名角色弃牌」同样由引擎取手牌最多者，文案未限定「最多」，应改为选择。
- 说明：同类扫描里的`弼政`（孙邵）、`星卜`（谯周）、`镇骨`（郝昭）、`兴学`（孙休）、`秉壹`（顾雍）、`眩惑`（法正）、`决讨`（曹髦）都已有 `SKILL_CHOOSE_TARGET` 或 `askChooseTarget`，不是缺陷。

### 6. 断言与验证

- `_checks-skills-1.ts` 新增 15 条：
  - 诱敌 5 条：询问声明可提前选目标且候选不含自己／由指定角色弃置你的一张手牌／非杀的黑色牌则获得其一张牌并摸一张／弃置的是【杀】则不获得也不摸牌／不能指定自己。
  - 断肠 4 条：阵亡时由蔡文姬指定角色（不再是自动选最强者）／候选有技能可失去且不含自己／被指定者选择失去一个技能／所选技能进入 `lostSkills`。
  - 苦渡 6 条：结束阶段先询问不自动消耗限定技／询问声明可选牌与目标／按选定牌重铸且其余手牌不动／目标为指定角色／摸牌次数为点数之差且至多5／标记限定技已用。
- 原有的 `_checks-skills-3.ts` 苦渡用例（直接调 `triggerKudu`）仍通过：新参数缺省时保持原来的自动选择。
- 验证：`npx tsc -b --force` 0 错误；`node scripts/run-engine-checks.mjs checks/engine/_checks-skills-1.ts` 全部通过；`npm run check`、`check:regression`、`check:selfplay:fast`、`selfplay:bug`（brawl 60 + balance_ext 40）全绿。


---

## 第二十三批（2026-11-18）：诫训 / 荐降 / 绝途——「由你指定」「由你选择」落到实现

> 排查方法：收口第二十二批 `### 5. 待修` 的三条，全部按参考实现（无名杀 `apps/core/character/clan/skill.js`、`yijiang/skill.js`）
> 与 `generals.ts` 文案重写为「先问、再结算」；顺带修掉绝途的一条规则错误（目标没手牌不该改判伤害）。

### 1. 诫训（薛综）：目标由引擎按「先队友后敌人」自动挑（P2，已修复）

- 文本（`generals.ts:2179` 段）：薛综「结束阶段，你可以令一名其他角色摸场上♦牌数张，然后其弃置此前发动次数张牌」。
- 参考：无名杀 `apps/core/character/refresh/skill.js` 的 `jiexun` 里由持有者 `chooseTarget` 指定受牌者，弃牌数取 `getHistory('useSkill')` 的发动次数。
- 修复前：`turn-manager.ts` 直接压入 `endPhaseSkill` 询问，`confirmCaseXuezongJiexun` 在没收到目标时按「首次己方、之后敌方、取区域牌最多者」自动选人，玩家与 AI 都没有指定权。
- 修复：
  - 询问补 `targetSelectOnActivate: true, maxTargets: 1`；`game-state.ts` 的 `activationInputsFor` 增补 `xuezong_jiexun`（候选＝除自己外的存活角色）。
  - `confirmCaseXuezongJiexun` 读 `data.targetIndices` / `data.targetIndex`，校验「存在 / 非自己 / 存活」，被拒时不结算；未传目标（旧界面）才退化为原来的自动选择。
  - AI：`SKILL_ACTIVATE_CONFIRM` 新增 `xuezong_jiexun` 分支——首次发动给己方，此后（目标要弃牌）改给手牌最多的敌方。

### 2. 荐降（蒯良蒯越）：并列手牌最少时引擎取数组第一个（P2，已修复）

- 文本：「当你是其他角色使用牌的目标后，你可以令全场手牌数最少的一名角色摸一张牌」。
- 参考：无名杀 `apps/core/character/yijiang/skill.js` 的 `jiandjiang` 只给出候选集，仍由持有者 `chooseTarget` 决定并列者。
- 修复前：`confirmCaseKuailiangJiandjiang` 用 `sort(hand.length)[0]` 取并列中的第一个，持有者没有选择权。
- 修复：抽出 `resolveJiandjiangTarget()` 校验「存活 + 手牌数确实是最少」；`confirmCaseKuailiangJiandjiang` 在并列时压入 `SKILL_CHOOSE_TARGET|kuailiang_jiandjiang_target`（候选＝并列最少者），唯一候选才直接给牌。
- AI：`SKILL_CHOOSE_TARGET` 新增 `kuailiang_jiandjiang_target` 分支，优先选己方。

### 3. 绝途（族杨众）：保留花色与弃牌者都被引擎包办，且无手牌目标改判伤害（P1，已修复）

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

### 4. 断言与验证

- `_checks-skills-1.ts` 新增 10 条：
  - 诫训 3 条：询问声明可提前选目标且候选不含自己／按指定目标摸♦数张后弃此前次数张／发动次数递增。
  - 荐降 2 条：并列最少时由持有者选择（不再是数组第一个）／摸牌的是被选中的那名角色。
  - 绝途 5 条：同花色多出来的牌交给族杨众自己选／只保留选定牌其余置入弃牌堆／随后由族杨众指定弃牌角色／由被指定者自己决定弃哪一张／弃置花色不在其手牌中则造成1点伤害；另 2 条覆盖「没有同花色重复时不问保留」与「弃置花色手上有则不受伤」。
- `_checks-skills-3.ts` 里原来的绝途用例（直接断言引擎自动结算）已改写为按新流程三段响应：选保留牌 → 指定弃牌者 → 被指定者弃牌，并保留「异花色受伤」断言。
- 另补一条锁定技用例：在保留询问上点「放弃」也照样每种花色留一张并继续问弃牌者（`handleConfirmDecline` 对 `yangzhong_zu_juetu_keep` 直接转入结算），避免人类玩家误点后把整个弃牌阶段卡在队列里。
- 验证：`npx tsc -b` 0 错误；`_checks-skills-1.ts` / `_checks-skills-3.ts` 全部通过；`npm run check`（23 个套件，含 prompt 覆盖、context 键、findings 台账）、`check:regression`、`check:selfplay:fast` 全绿；`npm run selfplay:bug` brawl 40 局 + balance_ext 40 局，`rejected=0`、卡死/异常/超时/崩溃/协议错误均为 0，两个批次退出码 0。

## 第二十四批（2026-11-19）：可选技被引擎代劳（涅槃 / 激昂 / 复难 / 坚白 / 捷悟）

排查方式：把 `generals.ts` 里带「你可以」的技能与引擎的询问点（`askSkill` / `askChooseTarget` / `SKILL_PICK_CARD`）逐一对表，再按无名杀与太阳神的对应实现核「哪些决定必须由玩家做」。确认 5 处「该问却自动执行」。

### 1. 涅槃（谋庞统）：限定技在濒死时被强制花掉（P1，已修复）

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

### 2. 激昂（孙策 / 界孙策）：使用或被指定为目标后自动摸牌（P2，已修复）

- 文本：「每当你使用或被指定为【杀】或【决斗】的目标后，**你可以**摸一张牌。」无名杀 `jiang` 为 `locked: false`，人类玩家会被询问。
- 修复前：`index.ts` 三处（红色【杀】指定目标后、武圣转化的【杀】、使用【决斗】）直接 `drawCards(1)` 并写日志，使用者与每个目标都被强制摸牌。
- 修复：抽出 `askJiang()`（同一次事件内同一角色只问一次），三处改为对「使用者 + 各目标」逐个压 `SKILL_ACTIVATE_CONFIRM`；`handleSkillActivateConfirm` 新增 `sunce_jiang` / `sunce_jie_jiang` 两个 case 结算摸牌。AI 侧列入纯收益自动确认。
- 断言：`_checks-skills-1.ts` 5 条——红色【杀】触发询问 / 未确认时不摸牌 / 确认后摸一张 / 结算不报错。

### 3. 复难（薛综）：响应后自动交换两张牌（P2，已修复）

- 文本：「其他角色使用或打出牌响应你使用的牌后，**你可以**令其获得你使用的牌，然后你获得其使用或打出的牌。若该角色以此法获得的牌本回合无法使用或打出…」（`generals.ts` `xuezong_funan`）。
- 修复前：`maybeTriggerFunan` 在 `handleRespond` 成功返回后无条件从弃牌堆取两张牌交换并封印，没有任何询问。
- 修复：`maybeTriggerFunan` 只做前置校验后压 `SKILL_ACTIVATE_CONFIRM|xuezong_funan`（上下文带响应者下标与响应牌 id）；新增 `resolveFunan()` 按 id 重新取牌结算（询问期间牌被移走则整段作废并清空 `funanLastCard`）；`handleSkillActivateConfirm` 新增对应 case。放弃时不清空 `funanLastCard`，之后仍可再发动。
- 断言：手工对局难以稳定构造「对方响应后用牌」链路，改由「询问入口 + 结算函数」的可重入性与自对弈批量覆盖。

### 4. 坚白（族陆郁生）：保留花色与交付对象都由引擎代挑（P2，已修复）

- 文本：「锁定技，每回合每种类别限一次，当你使用一种类别的牌后，**你**保留手中一个已有花色的所有牌并重铸其余牌。每回合结束时，若你本回合发动过此技能，**你**交给一名其他角色一张牌并摸X张牌（X为此牌本回合被保留的次数）。」
- 参考：无名杀 `apps/core/character/clan/skill.js:708` `clanjianbai` 用 `chooseControl`（提示「坚白：请选择要保留的花色」）选花色，交给谁、给哪张也由玩家选；锁定只锁「必定发动」，不替玩家做选择。
- 修复前：`maybeJianbai` 取「手牌最多的花色」自动保留；`maybeJianbaiEnd` 自动挑「保留次数最多的牌」交给「手牌最多的角色」。
- 修复：
  - `maybeJianbai` 改为压 `SKILL_ACTIVATE_CONFIRM|luyusheng_zu_jianbai`，`options` 为每种花色的 `keep:<suit>`（文案带张数）；只有一种花色时无牌可重铸，直接按该花色结算。
  - 新增 `settleJianbaiKeep()`（`expansion-cards.ts` 导出）执行保留与重铸；`options.ts` 注册同名处理器。
  - `maybeJianbaiEnd` 改为 `askChooseTarget(... 'luyusheng_zu_jianbai_end' ...)` 由玩家选交付对象，再压 `SKILL_PICK_CARD|luyusheng_zu_jianbai_end_card` 让玩家选自己的哪张手牌；`respondSkillChooseTarget` / `respondSkillPickCard` 各新增一段结算（摸 X 张按该牌的 `jianbaiKept` 计数）。
  - AI：`pickSkillOptionRaw` 新增分支按「该花色手牌总保留价值」选花色；`SKILL_CHOOSE_TARGET` 优先交给队友（无队友时才交给敌方，锁定技不可放弃）；`SKILL_PICK_CARD` 先比保留次数再挑价值最低的牌（多摸优先）。
- 断言：`_checks-skills-1.ts` 5 条——按手牌花色给出 ≥2 个选项 / 选花色结算成功 / 保留所选花色 / 其它花色被重铸。

### 5. 捷悟（族杨修）：随机展示、自动挑置顶牌（P2，已修复）

- 文本：「出牌阶段开始时，你可以令一名角色的手牌于本阶段始终对你可见，然后你可以于本阶段使用牌指定其他角色为目标后展示该角色的一张手牌。若两张牌花色相同…你摸一张牌；若此牌于本回合以此法被展示过，将你与其之中手牌较多的角色的一张手牌置于牌堆顶。」
- 参考：无名杀 `apps/core/character/clan/skill.js:3178` `clanjiewu` 用 `choosePlayerCard` / `chooseCard` 由玩家指定。
- 修复前：`maybeJiewu` 用 `randomInt(target.hand.length)` 随机挑要展示的牌；重复时用 `cardKeepValue` 升序自动挑一张置顶。
- 修复：`maybeJiewu` 改为压 `SKILL_PICK_CARD|yangxiu_zu_jiewu_show`（`candidateCardIds` 为目标手牌）；新增 `settleJiewuShow()`（含同花色摸牌、重复判定），重复时再压 `SKILL_PICK_CARD|yangxiu_zu_jiewu_top` 由玩家选置顶牌，`settleJiewuTop()` 结算。AI 侧：优先展示与所用牌同花色的手牌，否则挑最没用的；置顶挑最没用的。

### 6. 断言与验证

- `_checks-skills-1.ts` 新增两组共 15 条（涅槃 9、激昂 5、坚白 5 中的交叉计数按实际输出为准），`_checks-skills-1.ts` 全绿、0 FAIL。
- `npx tsc -b` 0 错误。
- 说明：复难与捷悟的完整链路（对方响应 / 出牌阶段开始选人）难以在单元检查里稳定构造，改由 `npm run selfplay:bug` 批量对局覆盖（0 拒绝动作即可证明询问点可被 AI 正常回答）。


---

## 第二十五批（2026-11-20）：`pages/GamePage.tsx` 拆解（四刀）

- 背景：`client/src/pages/GamePage.tsx` 4827 行，其中 `GamePage` 单函数占 4200 行（逻辑约 1300 行 + JSX 约 2900 行）。JSX 与页面状态（选牌、拖拽、询问队列、特效层）高度耦合，整块拆分需透传 20+ props/callback 且等价性只能靠人工视检；因此按「纯展示 / 纯数据 / 纯副作用」三类切口分刀，`GamePage` 保留为编排层。所有迁移都是行区间整体切片（只加 `export` 前缀与模块头 import），不改函数体。

- 第一刀：展示组件下沉到 `src/pages/game/display-parts.tsx`（324 行）：`HpGems`、`GeneralPanel`（206 行：体力血珠、装备区双字简称、判定区、牌堆标记、翻面/烈/橘/爵等状态徽章）、`PlayingCard`、`highlightLogText`，以及 `GENERAL_NAMES` / `GENERAL_NAME_SET` / `isRedSuit` / `equipShortName` / `equipTooltipContent`。`GamePage` 侧删同名定义并改为 `import { GENERAL_NAMES, GeneralPanel, PlayingCard, equipTooltipContent, highlightLogText } from './game/display-parts'`；顺带清掉因此失效的 `CARD_TOOLTIP` / `GENERALS` 引用。

- 第二刀：技能按钮表下沉到 `src/pages/game/skill-buttons.ts`（223 行）：`SkillDef` 接口、`ACTIVE_SKILL_IDS`（各武将出牌阶段主动技映射）、`EXTRA_SKILL_ACTIONS`（授予技 / 附加动作按钮）、`BUTTON_REQUIRES_ACQUIRED`、`ACTIVE_SKILLS_FOR`、`HIDDEN_ACQUIRED_SKILLS`、`acquiredSkillDefs`。纯静态表 + 纯函数，只依赖 `getSkillDefById` 与 `SkillType`；抽离后 `GamePage` 不再需要这两个 import。

- 第三刀：特效播放下沉为 hook `src/pages/game/use-play-fx.ts`（184 行）：`castVisual`（面板间引导线 + 飞牌）与三段 `useEffect`（结构化事件 `gameState.fx` 优先、日志 `meta` 兜底、900ms 自动清除），以及连斩计数的 `killTurn` ref。入参 6 个（`fxRef` / `gameState` / `generals` / `log` / `sfx` / `setPlayBanner`），返回 `fx` 供 `GeneralPanel` 的 `fx` prop。`lineToneOf` 随之下沉（外层已无引用）。三段 effect 的依赖数组原样保留（`[gameState.fx]` / `[log]` / `[fx?.key]`），hook 调用顺序与拆前一致。

- 第四刀：棋盘动画下沉为 hook `src/pages/game/use-board-anims.ts`（115 行）：`useHandCardAnims`（手牌 FLIP 收拢 + 新牌从牌堆飞入 + 首张摸牌音效）与 `useHpFloatAnims`（体力 / 护甲变动飘字）。`useLayoutEffect` 依赖数组原样保留。

- 结果：`GamePage.tsx` 4827 → 4065 行（-762），新增 4 个模块共 855 行。

- 停在 4065 行的原因：剩余部分无法安全机械切分——(1) JSX 主体约 2600 行，各区块（询问面板、手牌区、AOE 方向选择、观星/罪论排列面板、弃牌堆与记牌器弹窗、日志侧栏）依赖 15–30 个页面状态与 handler，抽成子组件要透传大量 props/callback，等价性只能人工视检；(2) `startCardDrag`（252 行）是闭包工厂，内部引用 `selectedTargets` / `activeGeneralIndex` / `tooltipLeave` / `setDragVisual` / store setter 等十余个外部符号；(3) `handleCardClick` / `toggleTarget` / `autoTargetIndexFor` 交织「选中态 → store 写入 → 引擎校验」的时序，抽纯函数要重排调用点。

- 验证：`npx tsc -b . --force` 0 错误；`npm run build`（tsc -b + vite build）成功，193 模块、产物 JS 2.10MB；`npm run check:selfplay:fast` 20 局 `hashAgg=61c99b41ec4b19ce`、`failures=0 rejected=0 maxSteps=1561`，与拆解前同一时刻基线完全一致（前端不在引擎路径上，哈希相等即引擎无回归）。`npm run check` 23 套件全绿、0 FAIL（退出码 0）；上一批遗留的 `_legal-check`「主动技全部可查（37 个）」缺 `chentai_zu_dongxu` 已由并行会话补齐注册，本轮复跑通过。

---

## 第二十六批（2026-11-20）：族陈泰【士则】/【动虚】、界徐庶【潜心】、制衡选牌

来源：作者按对局种子（1083176847、3897820919）回报的四处错手。四处都是「技能时机/询问点缺失」，但根因分属两类：引擎触发点漏挂（士则、潜心）与前端交互未开放（动虚、制衡）。

### F-016 族陈泰 / 族陈群【士则】只在「杀被闪」「锦囊被无懈」两处触发（P2，已修复）

- 文本：「锁定技，你于回合内使用牌首次被响应后，你令一名同族角色攻击范围+1，直到其下次受到伤害。」
- 修复前现象：`maybeShize` 只在 `resolveNegateWindow`（锦囊被无懈）、`handleDodgeSucceededAfterRemoval`（杀被闪）、刺【杀】未弃牌三处调用；AOE（南蛮/万箭）被基本牌响应、决斗被出杀响应、借刀杀人被出杀响应都不触发。
- 只读探针（`.batch/probe-fix.ts`，修复前）：南蛮逐目标出杀后 `shizeBonus=undefined`；决斗出杀后 `shizeBonus=undefined`；万箭出闪后 `shizeBonus=undefined`。
- 改动位置：
  - `game-actions/index.ts`：`AOE_DODGE`（正常出闪、娴婉、视为使用闪三处）、`AOE_ATTACK`（玄注/卫境/娴婉/镇胆/正常出杀五处）、`BORROW_SWORD_RESPONSE`（出杀）补 `maybeShize`。
  - `game-actions/judge.ts`：八卦阵判定成功抵挡万箭齐发时按 `sourceGeneralIndex` 触发（`JudgeDeps` 新增 `maybeShize`）。
  - `game-actions/duel-response.ts`：任一一方出杀响应决斗后触发（`DuelResponseDeps` 新增 `maybeShize`）。
- 断言：`checks/engine/_checks-skills-3.ts` 两条——「士则：南蛮入侵被【杀】响应后触发」「士则：决斗被响应后触发」；修复前两条均失败。

### F-017 界徐庶【潜心】只有在目标濒死被涅槃救回时才检查（P2，已修复）

- 文本：「觉醒技，当你造成伤害后，若你已受伤，你减1点体力上限，然后获得技能“荐言”。」
- 修复前现象：潜心判定只写在 `triggerDamagePassiveSkills` 里，而该函数仅由 `resolvePangtongNiepan` 调用（濒死被涅槃救回）。常规伤害结算走 `triggerExpansionDamageHooks`，从不检查潜心，所以界徐庶受伤后造成伤害永远不觉醒。
- 只读探针（修复前）：`xs.hp = maxHp-1` 后 `dealDamage(s, xs, foe, 1)`，`awakened=false`、`maxHp` 不变。
- 改动位置：`game-actions/damage-triggers.ts` 抽出 `maybeXushuQianxin()`，在 `triggerExpansionDamageHooks`（常规伤害后）与 `triggerDamagePassiveSkills`（濒死补触发）各调用一次，`awakened` 标记防重复。
- 断言：`checks/engine/_checks-skills-2.ts` 两条——「潜心：造成伤害后已受伤即觉醒（不必等到目标濒死）」「潜心：觉醒后获得【荐言】」；修复前第一条失败。

### F-018 【动虚】出闪窗口由引擎自动挑装备与目标，玩家无法指定（P2，已修复）

- 文本：「转换技，当你需要使用【闪】时，或你的【杀】被抵消后，你可以将：阳：你装备区里的一张牌置于其他角色装备区（替换原装备）；阴：你可以将手牌摸至攻击范围（至多为5）。」
- 修复前现象：`GamePage` 的「动虚（视为使用闪）」按钮只 `emit.respond({ action: 'dongxu_dodge' })`，不带牌与目标；引擎 `applyDongxuForm` 在缺参时按保留价值自动挑一张装备、取第一个其他存活角色。AI 侧本来就带 `cardId`/`targetIndex`，所以只有人类操作会「被替玩家决定」。
- 改动位置：`pages/GamePage.tsx`——DODGE 响应阶段为族陈泰（阳形态）开放装备区点选（`equipSkillFilter` 之外的响应分支），按钮改为携带 `cardId`/`targetIndex`，阳形态未选齐时禁用；阴形态不需要选择。
- 断言：`_checks-skills-3.ts` 两条锁定引擎契约——「动虚：按指定的装备与目标移动装备区牌」「动虚：响应后视为使用【闪】」。UI 交互本身无法在引擎检查里构造，复现条件见本节。

### F-019 制衡的多选与装备区选牌只认标孙权 id（P3，已修复）

- 文本：孙权/孙权-竞/极略（神司马懿）的【制衡】均可「弃置任意张牌」。
- 修复前现象：`GamePage.tsx` 的 `handSelectionLimit` 与 `equipSkillFilter` 只写了 `sunquan_zhiheng`；孙权-竞（`sunquan_jing_zhiheng`）与极略·制衡（`simayi_shen_zhiheng`）发动时被当成单选、装备区也不显示可选牌，表现为「选不了多张、选不了装备」。
- 改动位置：`pages/GamePage.tsx` 两处 id 列表补 `sunquan_jing_zhiheng` / `simayi_shen_zhiheng`。
- 断言：`_checks-skills-3.ts` 两条锁定引擎契约——「制衡：可同时弃置手牌与装备区的牌」「制衡：按弃置张数摸等量牌」（引擎侧本就支持，UI 侧缺陷无法在单元检查里构造）。

### 验证

- `npx tsc -b` 0 错误（含 `GamePage.tsx`）。
- `npm run check` 全绿（含台账编号检查：F-001…F-019 递增无重复）。
- `npm run check:selfplay:fast` / `npm run check:regression` 见提交前记录。

---

## 第二十七批（2026-11-23）：自对弈复盘——`missed-kill` 误判「无刀可斩」

来源：按 `npm run selfplay:review` 的失误榜逐条复现（`npm run repro -- --seed=<n> --pool=classic2013 --focus-step=<step>`），确认有一类 `missed-kill` 是统计层的误报而非 AI 真的漏刀。

### F-020 斩杀线判定与候选池口径不一致，`missed-kill` 误报（P2，已修复）

- 现象：`seed=3022` 的一局记出 `missed-kill 2`，但回看 `step=196` 的候选池只有 `skill:kurou`（苦肉换牌）一个选项，手里没有任何伤害牌，不存在「该杀没杀」。
- 根因：`missed-kill` 分支只读 `play.objective.reason` 里的「斩杀」二字，而这个 reason 由 `lethal.ts` 产出；`lethal.ts` 只看手牌、攻击配额与距离，候选池组装时还额外剔除空城、陷阵落败、超出范围等目标。两层口径不一致时就会出现「目标层说已进斩杀线、候选层一张伤害牌都报不出来」，判定照样记一次漏刀。
- 改动位置：`checks/engine/_mistakes.ts` 的 `missed-kill` 分支加 `hasCandidate(play, KILL_KEYS)` 前置条件——候选池里真的存在伤害键，才谈得上「该杀不杀」。与同函数 `focus-drift` 分支的既有口径保持一致。
- 断言：`checks/engine/_checks-ai.ts` 新增 `[失误判定]` 一节三条——「斩杀线但无伤害候选不算漏刀」「斩杀线有伤害候选却摸牌算漏刀」「斩杀线有伤害候选且已出杀不算漏刀」。第一条在修复前失败、修复后通过，另外两条锁住「不能为了消误报把真漏刀也放过」。
- 复盘验证：发现时 `seed=3022` 修复前 `missed-kill 2`、修复后 `失误：无`。注意这条 seed 复盘现在已不可复现——工作区里并行的 AI 改动改变了该局走法，当前代码下带不带本修复跑 `seed=3022` 都是 0 次。能长期锁住该缺陷的是上面的单元断言，不是这条 seed。
- 覆盖缺口：`check:regression` 的六个固定局面都不含该形态——把本修复临时回退后重跑，六个局面的输出与修复版逐字节相同（SHA256 `8A5D8A59…`），即回归基线发现不了这个 bug。它只能靠单元断言锁定。
- 顺带记录：同一时刻 `check:regression` 与 `scripts/baselines/selfplay.json` 有 12 处漂移（6 个局面全部选将不同、2 处胜方翻转、4 处失误数变化），与本节无关——`checks/engine/_mistakes.ts` 只被 `checks/` 下的文件引用，引擎源码零引用，改动不可能影响胜负与选将；这些漂移来自工作区里其余未提交的 AI 改动，基线待那些改动定型后整体重写。

### F-021 `landlord-passive` 只看首手，把「重铸后连出杀」判成消极（P2，已修复）

- 现象：`ddz-landlord seed=8000` 记出 `landlord-passive 1`，位置是 `step=0`。回看整回合：地主首手 `iron_chain_recast`（重铸铁索，150 分）之后 `step=1` 就出了【杀】，整回合 3 张杀 + 1 张顺手牵羊，压制非常充分。
- 根因：该分支判的是「地主首回合有没有做压制」，但实现只检查 `firstOfTurn` 那一手的选择。重铸【铁索】不消耗出杀次数（`local-ai.ts` 铁索重铸的报价处有明确注释：「重铸不消耗出杀次数，所以在出杀之前先过掉」），AI 先过一张未知牌再出杀是正确打法，却被按首手记成消极。
- 改动位置：`checks/engine/_mistakes.ts`——`classifyMistake` 新增 `turnKeys` 选项，`landlord-passive` 改为「整回合所有选择里都没有压制键」才成立；新增 `classifyTraces(traces)` 统一做「先按回合汇总选择、再逐决策分类」，`_regression.ts` 与 `_batch-game.ts` 两处调用点都改为走它（两处本来就持有整局 trace，不受影响）。
- 断言：`checks/engine/_checks-ai.ts` 的 `[失误判定]` 新增两条——「地主首回合先重铸随后出杀不算消极」「地主首回合全程摸牌上装备算消极」。第一条在修复前失败、修复后通过；第二条锁住「不能为了消误报把真正的消极开局也放过」。
- 验证：`ddz-landlord seed=8000` 修复前 `landlord-passive 1`，修复后 `失误 0 次`；`pair seed=7001`、`ddz-farmers seed=8000` 保持 0。
- 注意：`classifyTraces` 是行为契约——以后新增「要看整回合才能下结论」的失误类型，都应放进这里而不是在 `collect` 里边跑边判。

---

## 第二十八批（2026-11-23）：SP庞统【展骥】开局即拥有

### F-022 【展骥】被登记成 SP 庞统的原生技能，送丧反而不授予（P2，已修复）

- 文本：「锁定技，当你于出牌阶段内不因此技能摸牌时，你摸一张牌」（展骥）；「限定技，当其他角色死亡时，若你已受伤，则你可以回复1点体力，否则你可以加1点体力上限。若如此做，你获得技能“展骥”」（送丧）。
- 修复前现象：`generals.ts` 把 `pangtong_sp_zhanji` 写进 `pangtong_sp` 的 `skills[]`，`generalHasSkill(pt, 'pangtong_sp_zhanji')` 从开局就为真；`confirmPangtongSpSongsang` 里反而留了一句「展骥是原生技能，不能再写进 acquiredSkills」的注释——等于送丧不授予，与文本的「若如此做，你获得技能展骥」相反。SP 庞统开局就带着展骥多摸牌，强度与文本都对不上。
- 只读探针（修复前）：`build(['pangtong_sp', ...])` 后 `generalHasSkill(pt, 'pangtong_sp_zhanji') === true` 且 `pt.acquiredSkills` 里没有该 id；送丧确认后 `acquiredSkills` 仍为空。
- 改动位置：
  - `shared/src/types/cards.ts`：`GeneralDefinition` 新增可选 `grantedSkills?: SkillDefinition[]`，注明「觉醒/转化获得、开局不拥有」。
  - `client/src/engine/generals.ts`：`pangtong_sp` 的 `skills[]` 删掉展骥，改为 `grantedSkills: [展骥]`；同时把原先集中在文件末尾 `GRANTED_SKILL_DEFS` 里的各武将衍生技搬到对应武将条目下方（`lvbu_jing` / `sunquan_shen` / `guanqiujian` / `yanghu` / `xunyou_zu` / `duyu` / `lvmeng_mou` / `jiangwei_mou` / `diaochan_jie` / `simayi_shen` / `caoshuang_mou` / `zhonghui_jie`），`GRANTED_SKILL_DEFS` 改为 `GENERALS.flatMap(grantedSkills)` + 斗地主模式技，导出名与查询语义不变。
  - `client/src/engine/game-actions/index.ts`：`confirmPangtongSpSongsang` 在回复体力/加体力上限后写入 `acquiredSkills`（去重）并记日志。
  - `client/src/engine/skill-state.ts`：`isNonLockedSkill` 同时查 `grantedSkills`。展骥是锁定技，移出 `skills[]` 后如果只查原生技能，会被义绝/反间/完杀当成非锁定技失效——这是搬迁后才暴露的连带缺陷。
- 断言：`_checks-skills-1.ts` 三条——「SP庞统开局没有展骥」「过论交换前点数小的一方摸一张（未获得展骥不加摸）」（修复前手牌数 3，修复后 2）「送丧确认后回复体力并授予展骥」；`_checks-skill-text.ts` 三条——「送丧：发动前没有展骥」「确认后写入展骥且只有一份」「确认后拥有展骥」。修复前这几条均失败。

### F-023 一批「觉醒/发动后获得」的技能被登记成原生技能（P2，已修复）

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

### F-024 界孙坚【英魂】另立了不存在的变体 id（P3，已修复）

- 文本依据：英魂没有「界」版本——界孙坚的英魂与标孙坚是同一个技能（作者确认），按 `AGENTS.md` 的变体规则「基武将有同名技能 ⇒ 复用基 id 共享实现」应写 `sunjian_yinghun`。
- 修复前现象：`generals.ts` 给界孙坚单独登记了 `sunjian_jie_yinghun`（描述措辞不同、类型写成 PASSIVE）；`skillBaseId` 会把它归一成 `sunjian_yinghun`，实现勉强共用，但数据侧多出一份不存在的变体，且 `ai-damage.ts` / `landlord-draft.ts` 都得为它并列一份分支与权重。
- 改动位置：`generals.ts` 界孙坚的英魂改为 `sunjian_yinghun`（文本与类型照抄标孙坚）；`ai-damage.ts` 的最佳体力判定只留基 id；`modes/FightTheLandlord/landlord-draft.ts` 的独战技能表删掉变体键。
- 断言：`_checks-skills-1.ts` 新增「界孙坚英魂复用标孙坚的定义（不另立变体 id）」——界孙坚技能栏里英魂只有一条、`getSkillDefById('sunjian_jie_yinghun')` 为 undefined、两条条目的描述逐字相同。`_variant-check.ts` 的「同名技能跨武将定义文本一致」同时锁住两边文本不能走样。

### F-025 乱斗池扩充：9 名新武将 + 界卧龙诸葛 / 界孙登 + 文聘调整（P2，已实现）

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

### F-026 乱斗池第二批：7 名新武将 + 阚泽【宽释】/ 界徐庶【诛害】【荐言】/ 界周妃【箜声】改写（P2，已实现）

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

### F-027 鲁肃-竞 的技能 id 前缀 `lushu_jing_*` 与武将 id `lusu_jing` 不一致（P3，已修复）

- 武将 id 早在定位表修正时就已从 `lushu_jing` 改为 `lusu_jing`，但三个技能 id 保留了 `lushu_jing_tamo/_dingzhou/_zhimeng`，于是 `skillBaseId` 归一产出 `lushu_tamo/_dingzhou/_zhimeng` 幽灵 id，`_variant-check` 的「归一到无定义的基 id」与「ALL_SKILL_IDS 幽灵 id」两项长期 FAIL。
- 修法：技能 id 统一改为 `lusu_jing_*`（引擎、响应表、按钮表、AI 选项与响应分支、检查一并替换），并在 `VARIANT_ONLY_SKILL_IDS` 登记这三个变体独有技能（基武将鲁肃没有榻谟/定州/智盟）。
- 断言：`_variant-check.ts` 全部通过（技能定义 605 个 / 武将 315 名 / 觉醒技能 32 个）。

## 第二十九批（2026-11-23）：自对弈复盘——无懈「反制」方向判反，主动把锦囊放回队友身上

### F-028 `negateScore` 在 `isCurrentlyNegated` 时把「保护队友」与「反制敌方无懈」并成一支（P1，已修复）

- 文本依据：每打出一张【无懈可击】，`negateWindow.isCurrentlyNegated` 就翻转一次（`respond-batch.ts` 三条支付路径上的 `nw.isCurrentlyNegated = !nw.isCurrentlyNegated`），`resolveNegateWindow` 以该位决定锦囊是否生效。所以「此刻已被抵消」时再打无懈，效果是**让锦囊重新生效**，而不是继续抵消。
- 修复前现象：`negateScore` 在 `isCurrentlyNegated` 分支写的是 `e.ownTrick || e.allyTarget ? 95 : 0`，把方向相反的两种情形合并——己方锦囊被敌方无懈（反制回来有利）与**敌方锦囊打在队友身上、已经被挡下**（反制等于把伤害还回去）。后者一律得 95，远高于 `NEGATE_THRESHOLD = 45`，AI 会主动再付一张无懈去自伤。
- 只读探针输出（修复前，`.batch/probe-negate-pre.ts`，关掉全部搜索只为压耗时）：seed 9000–9015 共 16 局，打出前锦囊已被抵消 474 次，其中**自伤打出 3 次**、正确反制己方锦囊 2 次。样本：`seed=9002 step=173 trick=dismantle`、`seed=9013 step=124 trick=overindulgence`、`seed=9015 step=65 trick=overindulgence`——敌方锦囊打在队友身上、已被我方无懈挡下之后，AI 又付一张无懈把它放回去。修复后同一探针：自伤 0、正确反制 6。
- 探针口径注意：`respond.meta.isCurrentlyNegated` 是**打出之后**的状态（`handleNegateRespond` 先翻转该位，`writeNegateTrace` 才记录），不能用来判「打出前是否已被抵消」。改用 `negateValue` 判别：该分支下 `negateScore` 只可能返回 95（己方锦囊）或 0，值落在这两点上即说明打出前已被抵消。最初用 `meta.isCurrentlyNegated` 写的探针把打出后当成打出前，虚报到 19 次，该版已作废。
- 改动位置：`client/src/engine/ai-policy.ts` 的 `negateScore`，`isCurrentlyNegated` 分支改为 `e.ownTrick ? 95 : 0`。
- 断言：`client/checks/engine/_checks-ai.ts` 新增 `[无懈反制方向]` 两条——「锦囊已被抵消时反制己方锦囊值得打」（`ownTrick=true, allyTarget=true` 时 `>= NEGATE_THRESHOLD`）与「锦囊已被抵消时把敌方锦囊放回是自伤」（`ownTrick=false, allyTarget=true` 时 `< NEGATE_THRESHOLD`）。A/B 验证：把该行退回 `e.ownTrick || e.allyTarget` 后第二条 FAIL，改回即通过。
- 复核（2026-11-24）：该分支当时只补了注释、代码仍是 `e.ownTrick || e.allyTarget ? 95 : 0`，`_checks-ai` 的「把敌方锦囊放回是自伤」因此 FAIL；现已改为 `e.ownTrick ? 95 : 0`，检查通过。
- 备注：`_mistakes.ts` 里没有对应的失误类型能发现它——`wasted-negate` / `missed-critical-negate` 都只比较 `negateValue` 与门槛，而这里规则分本身就错了。这也是 24 局 `selfplay:review` 失误统计为 0、却仍有真实错手的原因，并解释了汇总里 `negate 改写 70.8%` 的异常：规则层不断给出 95 这类虚高分，搜索层只能持续把它掰回来。

## 第三十批（2026-11-24）：乱斗池第三批——谋关羽 / SP祝融 / 刘衿刘佩 / 骆统 / 钟毓

### F-029 乱斗池第三批：5 名新武将（含骆统伤害修正接入伤害管线）（P2，已实现）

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

## 第三十一批（2026-11-24）：乱斗池第四批——谋鲁肃 / 曹婴 / 界夏侯氏 / 界陈群

### F-030 乱斗池第四批：2 名新武将 + 2 名武将升级为界版（含回合阶段重排驱动）（P2，已实现）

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
## 第三十二批（2026-11-25）：乱斗池第五批——星张郃 / 星张辽 / 张星彩 + 4 名武将改写

### F-031 乱斗池第五批：3 名新武将、4 名武将技能重写、刘禅更名与邓芝 3 上限（P2，已实现）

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

## 第三十三批（2026-11-25）：自对弈复盘——决策点录制补齐候选排序分

### F-032 决策点录制只给被选中的候选写 `final`，复盘把计划加成翻盘全报成假冲突（P1，已修复）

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

## 第三十四批（2026-11-25）：乱斗池调整——小乔 / 法正 换界版、甚贤与竭缘口径修正、界全琮 3 上限

### F-033 乱斗池名单与四名武将的技能口径调整（P2，已实现）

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

## 第三十五批（2026-11-25）：文聘镇卫统一为距离光环、两个版本各归其池

### F-034 文聘的【镇卫】被写成文聘-竞的【御守】，池里也用错了版本（P1，已修复）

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

## 第三十六批（2026-11-25）：SP许靖、摧破按 X 结算、体力调整、SP赵俨改名、四将移出乱斗池

### F-035 乱斗池第六批：新增 SP许靖（赏誉 / 才瑕）、摧破改按牌名字数、阳球与吕布-竞体力、赵俨-竞 改名 SP赵俨、四将移出（P1，已实现）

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

## 第三十七批（2026-11-26）：新增羊徽瑜（弘仪 / 劝封）、奋剑补「不计次数」、董承 4 体力

### F-036 羊徽瑜缺失与【奋剑】漏了 noLimit、董承体力上限错记（P1，已实现）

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

## 第三十八批（2026-11-26）：原画统一 webp、补齐未接线的映射

### F-037 原画格式混用、两条映射指向不存在的文件、四张已入库原画未接线（P2，已修复）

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

## 第三十九批（2026-11-26）：新增王元姬（识预 / 率俭）、SP赵云体力、三陈与戮连改写

### F-038 王元姬缺失与【三陈】“视为未发动”实现偏差（P1，已实现）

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

## 第四十批（2026-11-26）：关银屏体力上限/初始体力、马谡升级为界马谡并重做散谣

### F-039 关银屏体力与【散谣】口径（P2，已实现）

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

### F-040 自对弈复盘：AOE 斩杀保底误判与捷思清空手牌（P1，已修复）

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

### F-041 探乱拿超出额度的【杀】/【酒】被引擎拒绝（P2，已修复）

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

### F-042 飞军的次数口径不一致导致 AI 重复发动被拒（P2，已修复）

来源：乱斗池重排后 `check:selfplay:fast` 的 seed 1007（王平进入该局）。

- **症状**：同一出牌阶段 AI 第二次报价【飞军】，引擎以「本阶段已发动过【飞军】」整张拒绝。
- **原因**：引擎按 `feijunPhaseKey`（`currentPhaseKey`，带出牌阶段实例序号）记录次数，
  AI 却只看 `skillsUsedThisTurn`；引擎发动时不写后者，AI 便以为还能再发动一次。
- **修复**：`local-ai.ts` 的飞军报价改为 `active.feijunPhaseKey !== currentPhaseKey(state)`，
  与引擎同一口径（额外的一个出牌阶段可以再用一次）。
- **验证**：seed 1007 复跑 rejected 1 → 0；`check:selfplay:fast` games=20 failures=0 rejected=0。

### F-043 谋弈盲选只数手牌，缺收益估值与对手建模（P2，已修复）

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

## 第四十一批（2026-11-27）：shared 包更名 sgsoffline-shared、2013 池按统率三军名单重排

### F-044 2013 分段混入界小乔、张辽归错组；shared 包仍用旧名 sgs3v3（P2，已实现）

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

## 第四十二批（2026-11-27）：徐晃-竞改名徐晃、伏完-竞改名界伏完

### F-045 两个「竞」版武将改名后 id / 技能 id 需整体同步（P2，已实现）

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

## 第四十三批（2026-11-27）：荀攸拆分本体/界版、夏侯惇-竞【刚烈】改为自选目标

### F-046 界荀攸占用了本体 id、刚烈把判定对象写死成伤害来源（P2，已实现）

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

## 第四十四批（2026-11-30）：离间决斗的队友一侧省【杀】，结算页/选将页与反制无懈表现层

### F-047 离间把两名队友放进【决斗】时，被决斗方仍按“有杀就出”白搭一张【杀】（P2，已实现）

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

### 同批（非台账条目，界面表现）

- **反制无懈可击的动效**：无懈响应此前只写日志、舞台没有任何特效。`respond-batch.ts` 的四个
  无懈入口（穷途 / 承启 / 据守 / 实体牌）统一经 `noteNegateFx` 发一条 `FxEvent`（`cardName = negate`，
  新增 `counter` 标记本次是反制），`use-play-fx.ts` 交给 `FxLayer.negateCast`：冷青贯穿光带
  （`canvas-fx.ts` 新增 `surge`）＋飞牌；反制时再加全屏闪白（`.fx-screen-flash`）、震屏与
  40px「反制」大字（`.fx-combo-tag.negate`）。
- **换边再战沿用种子**：`GameOverPage.tsx` 的「换边再战」改为 `startRematch({ swapSide: true, seed })`，
  同一副牌序只交换冷暖方，胜负差别可归因到座位。
- **统率三军选将可中断**：`GeneralPickPage.tsx` 的四处分区（先选/让先、选将、部署、观战部署）
  标题后新增 `ExitHomeButton`，确认后 `exitLocalMatch()` + 回 `/`。

## 第四十五批（2026-11-30）：界刘备激将、界张辽突袭改机制、奋威一次豁免己方、选将页退出口

### F-048 界张辽突袭仍是「少摸牌」旧机制、界刘备缺激将、奋威逐个点目标会漏掉队友（P2，已实现）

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

## 第四十六批（2026-11-30）：关羽武圣/忠义重做、界甘宁奋威改每轮、乱斗池换界甘宁

### F-049 关羽【忠义】是旧「全队伤害+1 至本轮结束」、武圣缺方块杀无距离、界甘宁奋威仍是限定技（P2，已实现）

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
