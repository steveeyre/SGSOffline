---
schema: 3
id: yangxiu_zu
name: 族杨修
status: auto-draft
sourceHash: c25a9f3c216ca4d0583ea4238dbb8f525fe511acf089bf9470fbf97b8c451b4a
---

# 族杨修（yangxiu_zu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：族杨修（yangxiu_zu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：15（变体（族）；长文本技能：捷悟）
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`c25a9f3c216c`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **判定与控顶 · 捷悟**：「捷悟」的判定/控顶策略：什么时候改判或控顶，哪些判定值得交牌？
- [ ] **补牌分配 · 捷悟**：「捷悟」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **补牌分配 · 高视**：「高视」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **代价取舍 · 去惑**：「去惑」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族杨修（yangxiu_zu） | 3 / male / wei | `brawl` | 牌差 / 多摸牌 | 捷悟、高视、去惑 | auto-draft |

## 技能组与差异

### 捷悟（yangxiu_zu_jiewu）

- 族杨修（yangxiu_zu） · `yangxiu_zu_jiewu`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以令一名角色的手牌于本阶段始终对你可见，然后你可以于本阶段使用牌指定其他角色为目标后展示该角色的一张手牌。若两张牌花色相同/此牌于本回合以此法被展示过，你摸一张牌/将你与其之中手牌较多的角色的一张手牌置于牌堆顶。
  - 引用：实现 4 处（`src/engine/game-actions/skill-resolve.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/expansion-cards.ts`×1）；AI 6 处（`src/engine/local-ai-play.ts`×5、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-3.ts`×1、`checks/engine/_legal-check.ts`×1）；登记：是
- 文本一致性：一致

### 高视（yangxiu_zu_gaoshi）

- 族杨修（yangxiu_zu） · `yangxiu_zu_gaoshi`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以亮出牌堆顶的一张牌并重复此流程直到亮出了你于本回合使用过的牌或X张牌（X为你本回合发动“捷悟”的次数），然后你可以使用其中的任意张牌。若你使用了所有亮出的牌，你摸两张牌。
  - 引用：实现 5 处（`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/responses/card-advantage.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-3.ts`×1）；登记：否
- 文本一致性：一致

### 去惑（yang_zu_quhuo）

- 族杨修（yangxiu_zu） · `yang_zu_quhuo`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：当你每回合第一次不因使用、打出或弃置而失去手牌中的【酒】或装备牌后，你可以令一名同族角色回复1点体力。
  - 引用：实现 2 处（`src/engine/game-actions/responses/support.ts`×1、`src/engine/game-actions/skill-core.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-19.ts`×2、`checks/engine/_checks-zero-assert.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族杨修）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 捷悟**（族杨修）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 捷悟**（族杨修）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 高视**（族杨修）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **时机 · 去惑**（族杨修）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 去惑**（族杨修）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 去惑**（族杨修）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **回复 · 去惑**（族杨修）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **复用 · 去惑**（族杨修）：与 族杨众 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 族杨修（yangxiu_zu）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 技能：捷悟（`yangxiu_zu_jiewu`）、高视（`yangxiu_zu_gaoshi`）、去惑（`yang_zu_quhuo`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yangxiu_zu
```
