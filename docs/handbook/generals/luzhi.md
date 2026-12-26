---
schema: 3
id: luzhi
name: 鲁芝
status: auto-draft
sourceHash: 43a54c07d817b752781f5d18b82da0a4c8c5e3836e9935c5250b5706d04e5fe0
---

# 鲁芝（luzhi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：鲁芝（luzhi）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`43a54c07d817`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 清忠**：「清忠」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 清忠**：「清忠」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **转化优先级 · 卫境**：「卫境」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 鲁芝（luzhi） | 3 / male / wei | `brawl` | 辅助 / 条件补牌 | 清忠、卫境 | auto-draft |

## 技能组与差异

### 清忠（luzhi_qingzhong）

- 鲁芝（luzhi） · `luzhi_qingzhong`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段开始时，你可以摸两张牌，然后本阶段结束时，你与一名全场手牌数最少的角色交换手牌。
  - 引用：实现 7 处（`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/turn-action-phase.ts`×2、`src/engine/game-actions/respond-target-pick.ts`×1 等 5 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-ai-b.ts`×5、`checks/engine/_checks-spec-optional-26.ts`×2、`checks/engine/_checks-skills-4.ts`×1）；登记：否
- 文本一致性：一致

### 卫境（luzhi_weijing）

- 鲁芝（luzhi） · `luzhi_weijing`（被动技（passive）；on_used_as_target）
  - 权威描述：每轮限一次，当你需要使用【杀】或【闪】时，你可以视为使用一张【杀】或【闪】。
  - 引用：实现 5 处（`src/engine/game-actions/dodge-response.ts`×1、`src/engine/game-actions/duel-response.ts`×1、`src/engine/game-actions/respond-batch.ts`×1 等 5 个文件）；AI 3 处（`src/engine/ai-forecast.ts`×1、`src/engine/ai-respond-helpers.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_rule-reconcile-check.ts`×1、`checks/repo/_skill-spec-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（鲁芝）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 清忠**（鲁芝）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **时机 · 卫境**（鲁芝）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 卫境**（鲁芝）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 卫境**（鲁芝）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 鲁芝（luzhi）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 副标签：额外摸牌、防御/肉盾
- 技能：清忠（`luzhi_qingzhong`）、卫境（`luzhi_weijing`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=luzhi
```
