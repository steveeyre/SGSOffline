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

- 新增 2 条 AI 断言（[_checks.ts:1357](file:///C:/Users/ASUS/MyProjects/SGSOffline/client/src/engine/_checks.ts#L1357)）：回合外无珠时南蛮不交【杀】（体力不变、获得 1 珠）；有珠时交【杀】抵挡（【杀】离开手牌、珠保留）。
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
- 复现种子 9104/9105/9106/9110/9111/9116/9121/9128/9130/9138 重跑：`rejected=0`（修复前分别为 5/1/2/2/8/1/3/4/1/1 次）。
- `npx tsc -b` 0 错误；`npm run check` 13 个套件全部通过；`npm run check:regression`、`check:selfplay:fast`（20 局）、`check:selfplay-pair`、`check:selfplay-ddz`、`check:audit` 全部通过。
