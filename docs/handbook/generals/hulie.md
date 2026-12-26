---
schema: 3
id: hulie
name: 胡烈
status: auto-draft
sourceHash: 18686b77eb1fcd4c7399bab04e9e9bae2d3b8c9e176d5b8735d9afa207a6d168
---

# 胡烈（hulie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：胡烈（hulie）
- 定位：辅助 / 特殊辅助
- 合并形态数：1
- 审校优先级：8（长文本技能：传舆）
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`18686b77eb1f`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **定位与运行逻辑**：胡烈 的子流派是「特殊辅助」，通用模板覆盖不足：请说明核心循环与关键操作顺序。
- [ ] **给牌目标 · 传舆**：「传舆」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **转化优先级 · 传舆**：「传舆」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **给牌目标 · 倚投**：「倚投」的给牌/分配目标：给谁、给什么、自己至少留几张？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 胡烈（hulie） | 4 / male / wei | `brawl` | 辅助 / 特殊辅助 | 传舆、倚投 | auto-draft |

## 技能组与差异

### 传舆（hulie_chuanyu）

- 胡烈（hulie） · `hulie_chuanyu`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：每轮开始时，你可交给一名角色1张牌，称为“舆”。每当“舆”因使用进入弃牌堆时，你可将其交给本轮未获得过“舆”的一名角色。每轮结束时，弃置所有“舆”，你可令本轮所有获得过“舆”的角色依次视为对你指定的一名角色使用【杀】（不限距离）。
  - 引用：实现 5 处（`src/engine/game-actions/brawl-active-skills.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_checks-brawl-phase.ts`×1）；登记：否
- 文本一致性：一致

### 倚投（hulie_yitou）

- 胡烈（hulie） · `hulie_yitou`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：其他角色的出牌阶段开始时，若其手牌数为全场最多，你可将所有手牌交给该角色，直到本回合结束，该角色造成伤害后，你摸1张牌。
  - 引用：实现 10 处（`src/engine/game-actions/brawl-active-skills.ts`×2、`src/engine/game-actions/brawl-card-skills.ts`×2、`src/engine/game-actions/brawl-damage-skills.ts`×2 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_checks-brawl-phase.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（胡烈）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 传舆**（胡烈）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **代价 · 传舆**（胡烈）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 传舆**（胡烈）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 传舆**（胡烈）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 倚投**（胡烈）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 胡烈（hulie）

- 定位：辅助 / 特殊辅助
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：传舆（`hulie_chuanyu`）、倚投（`hulie_yitou`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=hulie
```
