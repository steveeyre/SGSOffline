---
schema: 3
id: ganfuren
name: 甘夫人
status: auto-draft
sourceHash: 4fb4c7c77b08183287875e0249d9319b7d4b955f39f64a2ac92abaaec8dd970f
---

# 甘夫人（ganfuren）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：甘夫人（ganfuren）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：10（长文本技能：智诫）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`4fb4c7c77b08`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 智诫**：「智诫」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 智诫**：「智诫」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **补牌分配 · 淑慎**：「淑慎」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 甘夫人（ganfuren） | 3 / female / shu | `brawl` | 辅助 / 条件补牌 | 智诫、淑慎 | auto-draft |

## 技能组与差异

### 智诫（ganfuren_zhijie）

- 甘夫人（ganfuren） · `ganfuren_zhijie`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：每轮限一次，一名角色的出牌阶段开始时，你可以展示其一张手牌。每当其于此阶段内使用与此牌类别相同的牌后，其摸一张牌并弃置X张牌（X为本回合其使用此类别牌的次数-1）；此阶段结束时，若其此阶段内以此法获得的牌数大于弃置的牌数，你与其各摸一张牌。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-passive-new-skills.ts`×1、`src/engine/game-actions/ganfuren-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-phase.ts`×2、`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

### 淑慎（ganfuren_shushen）

- 甘夫人（ganfuren） · `ganfuren_shushen`（被动技（passive）；on_hp_changed）
  - 权威描述：每名角色的回合各限一次，当你回复体力后，你可以令一名其他角色摸两张牌；当你一次获得至少两张牌后，你可以令一名其他角色回复1点体力。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/ganfuren-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-brawl-hand.ts`×3、`checks/engine/_checks-brawl-damage.ts`×2、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（甘夫人）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 智诫**（甘夫人）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **次数 · 智诫**（甘夫人）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 智诫**（甘夫人）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 淑慎**（甘夫人）：触发时机 on_hp_changed：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 淑慎**（甘夫人）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **回复 · 淑慎**（甘夫人）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 甘夫人（ganfuren）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / female / shu
- 将池：`brawl`
- 变体关系：无
- 技能：智诫（`ganfuren_zhijie`）、淑慎（`ganfuren_shushen`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=ganfuren
```
