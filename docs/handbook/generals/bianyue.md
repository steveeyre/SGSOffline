---
schema: 3
id: bianyue
name: 卞玥
status: auto-draft
sourceHash: 1dd88a60731635d3e2d526b57c66cf6336780683f387c9dadef1e687ab2f24b2
---

# 卞玥（bianyue）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：卞玥（bianyue）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`1dd88a607316`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 庇族**：「庇族」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 庇族**：「庇族」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 卞玥（bianyue） | 3 / female / wei | `brawl` | 辅助 / 条件补牌 | 庇族、无胁 | auto-draft |

## 技能组与差异

### 庇族（bianyue_bizu）

- 卞玥（bianyue） · `bianyue_bizu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以令所有手牌数与你相同的角色各摸一张牌，然后若此次的目标角色与你本回合任意一次发动此技能的目标角色均相同，本回合此技能失效且你回复1点体力。
  - 引用：实现 2 处（`src/engine/game-actions/bianyue-skills.ts`×2）；AI 4 处（`src/engine/local-ai-play-tail.ts`×3、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-bianyue.ts`×4）；登记：是
- 文本一致性：一致

### 无胁（bianyue_wuxie）

- 卞玥（bianyue） · `bianyue_wuxie`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：回合结束时，你可以选择一名其他角色，与其交换手牌，随后你将手牌中的所有伤害牌均置于牌堆底。
  - 引用：实现 5 处（`src/engine/game-actions/bianyue-skills.ts`×4、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-bianyue.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（卞玥）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 庇族**（卞玥）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **回复 · 庇族**（卞玥）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 无胁**（卞玥）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 卞玥（bianyue）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：无
- 技能：庇族（`bianyue_bizu`）、无胁（`bianyue_wuxie`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=bianyue
```
