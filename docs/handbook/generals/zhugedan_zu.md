---
schema: 3
id: zhugedan_zu
name: 族诸葛诞
status: auto-draft
sourceHash: 62d8b6080caa6d4196c22512edc9a1e538a291e9ad2cc8d6231eb8fef28503b0
---

# 族诸葛诞（zhugedan_zu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：族诸葛诞（zhugedan_zu）
- 定位：牌差 / 偷牌
- 合并形态数：1
- 审校优先级：13（变体（族））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`62d8b6080caa`
- 同族其他技能组（技能组不同，不合并）：[闪诸葛诞（zhugedan_shan）](../generals/zhugedan_shan.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 矫节**：「矫节」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **给牌目标 · 抚驭**：「抚驭」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **卖血安全线 · 抚驭**：「抚驭」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **使用时机 · 纷势**：「纷势」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族诸葛诞（zhugedan_zu） | 4 / male / wei | `brawl` | 牌差 / 偷牌 | 矫节、抚驭、纷势 | auto-draft |

## 技能组与差异

### 矫节（zhugedan_zu_jiaojie）

- 族诸葛诞（zhugedan_zu） · `zhugedan_zu_jiaojie`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：魏势力技，当你使用牌后，你可以获得其他角色各一张牌。每有一张获得牌与本回合被使用的首张牌类型不同，你便失去1点体力或变更势力至吴。
  - 引用：实现 1 处（`src/engine/game-actions/zu-zhuge-misc-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-brawl-phase.ts`×4、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 抚驭（zhugedan_zu_fuyu）

- 族诸葛诞（zhugedan_zu） · `zhugedan_zu_fuyu`（被动技（passive）；受到伤害后（on_damage_received））
  - 权威描述：吴势力技，每回合限一次，当你造成或受到伤害后，你可以交给一名角色一张牌，获得其X张牌（X为你已损失体力值）。若你与其获得牌类型均相同，你回复1点体力或令其摸一张牌。
  - 引用：实现 3 处（`src/engine/game-actions/zu-zhuge-misc-skills.ts`×3）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-state.ts`×2、`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_checks-brawl-hand.ts`×1）；登记：否
- 文本一致性：一致

### 纷势（zhuge_zu_fenshi）

- 族诸葛诞（zhugedan_zu） · `zhuge_zu_fenshi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每回合限一次，若有同族角色手牌数等于势力数，你的锦囊牌可额外结算一次。
  - 引用：实现 1 处（`src/engine/game-actions/fenshi-predicates.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-defs.ts`×3）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族诸葛诞）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 矫节**（族诸葛诞）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 矫节**（族诸葛诞）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **时机 · 抚驭**（族诸葛诞）：受伤触发：卖血前确认不会直接进斩杀线；能救则先救，不能救再吃收益。
- **次数 · 抚驭**（族诸葛诞）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **回复 · 抚驭**（族诸葛诞）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 纷势**（族诸葛诞）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 纷势**（族诸葛诞）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **复用 · 纷势**（族诸葛诞）：与 族诸葛瞻、族诸葛果 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 族诸葛诞（zhugedan_zu）

- 定位：牌差 / 偷牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 技能：矫节（`zhugedan_zu_jiaojie`）、抚驭（`zhugedan_zu_fuyu`）、纷势（`zhuge_zu_fenshi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhugedan_zu
```
