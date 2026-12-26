---
schema: 3
id: xuwen
name: 徐妏
status: auto-draft
sourceHash: e6999a517986b2b26e5fce5c93f04bcb16daaf489f485704016a2ed2dcadb278
---

# 徐妏（xuwen）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：徐妏（xuwen）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：8
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`e6999a517986`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 赋绘**：「赋绘」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **转化优先级 · 赋绘**：「赋绘」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **转化优先级 · 摹画**：「摹画」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 徐妏（xuwen） | 3 / female / wei | `brawl` | 牌差 / 多摸牌 | 赋绘、摹画 | auto-draft |

## 技能组与差异

### 赋绘（xuwen_fuhui）

- 徐妏（xuwen） · `xuwen_fuhui`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：每种牌名每回合限一次，你可将两张手牌当作任意一张基本牌或普通锦囊牌使用，若两张手牌的花色组合为本回合首次，你可摸一张牌。
  - 引用：实现 5 处（`src/engine/game-actions/brawl-active-skills.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1 等 5 个文件）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-active.ts`×1、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 摹画（xuwen_mohua）

- 徐妏（xuwen） · `xuwen_mohua`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：每轮限一次，其他角色回合结束时，你可依序使用其出牌阶段使用的相同牌名的基本牌或普通锦囊牌（视为该角色使用），若此牌目标与其使用该牌时存在相同目标，你摸此牌相同目标数的牌。
  - 引用：实现 5 处（`src/engine/game-actions/brawl-active-skills.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_checks-brawl-phase.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（徐妏）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 赋绘**（徐妏）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 赋绘**（徐妏）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 赋绘**（徐妏）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **留牌 · 赋绘**（徐妏）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 摹画**（徐妏）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **次数 · 摹画**（徐妏）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 摹画**（徐妏）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 通用逻辑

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

### 徐妏（xuwen）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：无
- 技能：赋绘（`xuwen_fuhui`）、摹画（`xuwen_mohua`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xuwen
```
