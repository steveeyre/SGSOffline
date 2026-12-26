---
schema: 3
id: zhongyao_zu
name: 族钟繇
status: auto-draft
sourceHash: 50771e377aa30ed1a0416d7a4c08ada03b512a8b05973ea7c162714896e724c2
---

# 族钟繇（zhongyao_zu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：族钟繇（zhongyao_zu）
- 定位：牌差 / 利用废牌
- 合并形态数：1
- 审校优先级：16（变体（族）；长文本技能：承启；无检查引用：保族）
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`50771e377aa3`
- 同族其他技能组（技能组不同，不合并）：[钟繇（zhongyao）](../generals/zhongyao.md)、[SP钟繇（zhongyao_sp）](../generals/zhongyao_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 承启**：「承启」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 承启**：「承启」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **发动时机 · 诫厉**：「诫厉」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **使用时机 · 保族**：「保族」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族钟繇（zhongyao_zu） | 3 / male / wei | `brawl` | 牌差 / 利用废牌 | 承启、诫厉、保族 | auto-draft |

## 技能组与差异

### 承启（zhongyao_zu_chengqi）

- 族钟繇（zhongyao_zu） · `zhongyao_zu_chengqi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：你可以将至少两张手牌当任意一张牌名字数不大于 X 的基本牌或普通锦囊牌使用（你本回合使用过的基本牌或普通锦囊牌除外；X 为这些牌转化前的牌名字数之和），然后当你使用此牌时，若此牌的牌名字数等于 X，你令一名角色摸一张牌。
  - 引用：实现 9 处（`src/engine/game-actions/skill-resolve.ts`×3、`src/engine/game-actions/respond-batch.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 6 个文件）；AI 5 处（`src/engine/local-ai.ts`×3、`src/engine/ai-play-skill-offers.ts`×2）；检查 8 处（`checks/engine/_checks-skills-3.ts`×3、`checks/engine/_checks-skill-text.ts`×2、`checks/engine/_legal-check.ts`×2 等 4 个文件）；登记：是
- 文本一致性：一致

### 诫厉（zhongyao_zu_jieli）

- 族钟繇（zhongyao_zu） · `zhongyao_zu_jieli`（主动技（active）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以观看一名角色的牌名字数最大的手牌，然后你可以用其中任意张牌交换牌堆顶的 Y 张牌中的等量张（Y 为你本回合使用过的牌中牌名字数的最大值）。
  - 引用：实现 4 处（`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/card-advantage.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-15.ts`×2、`checks/engine/_checks-skills-3.ts`×1）；登记：否
- 文本一致性：一致

### 保族（zhongyao_zu_baozu）

- 族钟繇（zhongyao_zu） · `zhongyao_zu_baozu`（限定技（limited）；濒死时（on_dying））
  - 权威描述：限定技，当一名同族角色进入濒死状态时，你可以令其横置并回复 1 点体力。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/responses/card-advantage.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族钟繇）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 承启**（族钟繇）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **时机 · 诫厉**（族钟繇）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **时机 · 保族**（族钟繇）：触发时机 on_dying：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 保族**（族钟繇）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 保族**（族钟繇）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **联动 · 保族**（族钟繇）：横置/铁索与属性伤害联动：先确认敌我链条和传导收益，再决定是否连环。
- **回复 · 保族**（族钟繇）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 族钟繇（zhongyao_zu）

- 定位：牌差 / 利用废牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：族（基武将：钟繇（zhongyao））
- 副标签：任意基本牌、任意锦囊牌
- 技能：承启（`zhongyao_zu_chengqi`）、诫厉（`zhongyao_zu_jieli`）、保族（`zhongyao_zu_baozu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhongyao_zu
```
