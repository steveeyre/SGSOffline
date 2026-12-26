---
schema: 3
id: sunluyu
name: 孙鲁育
status: auto-draft
sourceHash: a40ecda9e1c139414bd9b688e3c0baadb14bf290636f62192cf7e413b5ac3852
---

# 孙鲁育（sunluyu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：孙鲁育（sunluyu）
- 定位：控制 / 限制出牌
- 合并形态数：1
- 审校优先级：11（无检查引用：☆止息）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`a40ecda9e1c1`
- 同族其他技能组（技能组不同，不合并）：[SP孙鲁育（sunluyu_sp）](../generals/sunluyu_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 魅步**：「魅步」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **代价取舍 · 魅步**：「魅步」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **代价取舍 · 穆穆**：「穆穆」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 孙鲁育（sunluyu） | 3 / female / wu | `brawl` | 控制 / 限制出牌 | 魅步、穆穆、☆止息 | auto-draft |

## 技能组与差异

### 魅步（sunluyu_meibu）

- 孙鲁育（sunluyu） · `sunluyu_meibu`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：其他角色的出牌阶段开始时，若你在其攻击范围内，你可以弃置一张牌，令该角色本阶段视为拥有技能“止息”。若你以此法弃置的牌不为【杀】或黑色锦囊牌，其本阶段计算与你的距离视为1。
  - 引用：实现 7 处（`src/engine/game-actions/responses/control.ts`×3、`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/activation-preselect.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-zero-assert.ts`×3）；登记：否
- 文本一致性：一致

### 穆穆（sunluyu_mumu）

- 孙鲁育（sunluyu） · `sunluyu_mumu`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以选择一项：1.弃置场上的一张装备牌；2.获得场上的一张防具牌且你本阶段不能使用或打出【杀】。
  - 引用：实现 11 处（`src/engine/game-actions/responses/control.ts`×4、`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/game-actions/sunluyu-skills.ts`×2 等 6 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-zero-assert.ts`×6、`checks/engine/_checks-spec-optional-16.ts`×2）；登记：否
- 文本一致性：一致

### ☆止息（sunluyu_zhixi）

- 孙鲁育（sunluyu） · `sunluyu_zhixi`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你的出牌阶段内使用第X张牌后，或使用锦囊牌结算结束后，你本阶段不能再使用牌（X为你的体力值）。
  - 引用：实现 2 处（`src/engine/game-actions/expansion-cards.ts`×1、`src/engine/game-actions/skill-side-effects.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（孙鲁育）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 魅步**（孙鲁育）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **代价 · 魅步**（孙鲁育）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 魅步**（孙鲁育）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 魅步**（孙鲁育）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 魅步**（孙鲁育）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 穆穆**（孙鲁育）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 穆穆**（孙鲁育）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **机制 · ☆止息**（孙鲁育）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。

## 通用逻辑

- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 孙鲁育（sunluyu）

- 定位：控制 / 限制出牌
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：无
- 技能：魅步（`sunluyu_meibu`）、穆穆（`sunluyu_mumu`）、☆止息（`sunluyu_zhixi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunluyu
```
