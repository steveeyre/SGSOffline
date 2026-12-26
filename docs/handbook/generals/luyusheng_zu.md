---
schema: 3
id: luyusheng_zu
name: 族陆郁生
status: auto-draft
sourceHash: 06a2cafc3a5efa7cefb25abeb54d8e000c1f65a6167b594f112003ecbdff5fad
---

# 族陆郁生（luyusheng_zu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：族陆郁生（luyusheng_zu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：15（变体（族）；长文本技能：坚白）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`06a2cafc3a5e`
- 同族其他技能组（技能组不同，不合并）：[陆郁生（luyusheng）](../generals/luyusheng.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 拾昔**：「拾昔」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **给牌目标 · 坚白**：「坚白」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **补牌分配 · 泽烈**：「泽烈」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族陆郁生（luyusheng_zu） | 3 / female / wu | `brawl` | 牌差 / 多摸牌 | 拾昔、坚白、泽烈 | auto-draft |

## 技能组与差异

### 拾昔（luyusheng_zu_shixi）

- 族陆郁生（luyusheng_zu） · `luyusheng_zu_shixi`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每局游戏每个花色限一次，当你使用一个花色的单目标普通锦囊牌时，你记录此牌的牌名与花色。当你需要使用记录的牌时，你可以将你手中所有对应花色的牌置入弃牌堆，然后视为使用此牌。
  - 引用：实现 6 处（`src/engine/game-actions/skill-resolve.ts`×3、`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/expansion-cards.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-engine-rules.ts`×2、`checks/engine/_legal-check.ts`×2、`checks/engine/_checks-spec-optional-50.ts`×1）；登记：是
- 文本一致性：一致

### 坚白（luyusheng_zu_jianbai）

- 族陆郁生（luyusheng_zu） · `luyusheng_zu_jianbai`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，每回合每种类别限一次，当你使用一种类别的牌后，你保留手中一个已有花色的所有牌并重铸其余牌。每回合结束时，若你本回合发动过此技能，你交给一名其他角色一张牌并摸X张牌（X为此牌本回合被保留的次数）。
  - 引用：实现 6 处（`src/engine/game-actions/expansion-cards.ts`×3、`src/engine/game-actions/options.ts`×1、`src/engine/game-actions/respond-common.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-1b.ts`×1）；登记：否
- 文本一致性：一致

### 泽烈（lu_zu_zelie）

- 族陆郁生（luyusheng_zu） · `lu_zu_zelie`（被动技（passive）；on_lose_equip）
  - 权威描述：当同族角色失去其场上最后一张牌后，你可以令一名角色本回合下一次摸牌/弃牌后，其再摸一张牌/弃一张牌。
  - 引用：实现 2 处（`src/engine/game-actions/responses/card-advantage.ts`×1、`src/engine/game-actions/skill-core.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-28.ts`×2、`checks/engine/_checks-zero-assert.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族陆郁生）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 拾昔**（族陆郁生）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 拾昔**（族陆郁生）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 拾昔**（族陆郁生）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 拾昔**（族陆郁生）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **机制 · 坚白**（族陆郁生）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 坚白**（族陆郁生）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 坚白**（族陆郁生）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 泽烈**（族陆郁生）：触发时机 on_lose_equip：确认触发条件与是否值得发动，别错过响应窗口。
- **复用 · 泽烈**（族陆郁生）：与 族陆康、族陆景 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 族陆郁生（luyusheng_zu）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：族（基武将：陆郁生（luyusheng））
- 副标签：给牌
- 技能：拾昔（`luyusheng_zu_shixi`）、坚白（`luyusheng_zu_jianbai`）、泽烈（`lu_zu_zelie`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=luyusheng_zu
```
