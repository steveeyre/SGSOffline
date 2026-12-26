---
schema: 3
id: peixiu
name: 裴秀
status: auto-draft
sourceHash: 91e72982097f5878f99cc55c84245cf7424191629171a7a8f44e110641714422
---

# 裴秀（peixiu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：裴秀（peixiu）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：11（无检查引用：行图）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`91e72982097f`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 行图**：「行图」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **发动时机 · 爵制**：「爵制」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 爵制**：「爵制」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 裴秀（peixiu） | 3 / male / wei | `brawl` | 菜刀 / 多刀 | 行图、爵制 | auto-draft |

## 技能组与差异

### 行图（peixiu_xingtu）

- 裴秀（peixiu） · `peixiu_xingtu`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你使用一张牌时，若此牌的点数为你使用的上一张牌的点数的约数，你摸一张牌；若为倍数，你使用此牌不计入次数限制。
  - 引用：实现 4 处（`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/card-play.ts`×1、`src/engine/game-actions/expansion-cards.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 爵制（peixiu_juezhi）

- 裴秀（peixiu） · `peixiu_juezhi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以弃置至少两张牌，然后随机获得牌堆中一张点数为X的牌（X为你弃置的牌的点数之和除以13的余数，若余数为0，则X为13）。
  - 引用：实现 5 处（`src/engine/game-actions/skill-resolve.ts`×3、`src/engine/game-actions/responses/slash.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×3、`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-peixiu-juezhi.ts`×6、`checks/engine/_checks-ai.ts`×1、`checks/engine/_legal-check.ts`×1）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（裴秀）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 行图**（裴秀）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 行图**（裴秀）：注意点数条件：留牌时保留可用点数组合，避免拆散。
- **时机 · 爵制**（裴秀）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **代价 · 爵制**（裴秀）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 爵制**（裴秀）：注意点数条件：留牌时保留可用点数组合，避免拆散。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 裴秀（peixiu）

- 定位：菜刀 / 多刀
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 技能：行图（`peixiu_xingtu`）、爵制（`peixiu_juezhi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=peixiu
```
