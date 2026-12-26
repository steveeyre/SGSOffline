---
schema: 3
id: lifeng
name: 李丰
status: auto-draft
sourceHash: b6742218cc65dbe37770c4d118bfe2f802eb2018b14548d7649843350afb09c2
---

# 李丰（lifeng）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：李丰（lifeng）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：9（无检查引用：输粮；长文本技能：输粮）
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`b6742218cc65`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 输粮**：「输粮」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 李丰（lifeng） | 3 / male / shu | `brawl` | 牌差 / 多摸牌 | 屯储、输粮 | auto-draft |

## 技能组与差异

### 屯储（lifeng_tunchu）

- 李丰（lifeng） · `lifeng_tunchu`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：出牌阶段结束时，你可以将若干张手牌置于你的武将牌上，称为“粮”。
  - 引用：实现 9 处（`src/engine/game-actions/skill-hooks.ts`×4、`src/engine/game-actions/responses/card-advantage.ts`×3、`src/engine/activation-preselect.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-45.ts`×4）；登记：否
- 文本一致性：一致

### 输粮（lifeng_shuliang）

- 李丰（lifeng） · `lifeng_shuliang`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：一名其他角色的摸牌阶段开始时，若你有“粮”，你可以令其改为获得X张“粮”（X为你的体力值且至多为5，不足则全获得）。一名角色的结束阶段，若该角色的手牌数小于体力值，你可以移去一张“粮”，令其摸两张牌。
  - 引用：实现 4 处（`src/engine/game-actions/skill-hooks.ts`×3、`src/engine/game-actions/responses/card-advantage.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（李丰）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 屯储**（李丰）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **时机 · 输粮**（李丰）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 李丰（lifeng）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：屯储（`lifeng_tunchu`）、输粮（`lifeng_shuliang`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lifeng
```
