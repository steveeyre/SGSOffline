---
schema: 3
id: wolong_jie
name: 界卧龙诸葛
status: auto-draft
sourceHash: 4b20021d7e47dc86e691eb9cc31f2f81706b1fefe9d85ef329f0823f7183d50c
---

# 界卧龙诸葛（wolong_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界卧龙诸葛（wolong_jie）
- 定位：防御 / 团队保护
- 合并形态数：1
- 审校优先级：13（变体（界））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`4b20021d7e47`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 八阵**：「八阵」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **补牌分配 · 藏拙**：「藏拙」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界卧龙诸葛（wolong_jie） | 3 / male / shu | `brawl` | 防御 / 团队保护 | 八阵、火计、看破、藏拙 | auto-draft |

## 技能组与差异

### 八阵（wolong_bazhen）

- 界卧龙诸葛（wolong_jie） · `wolong_jie_bazhen`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，若你的装备区里没有防具牌，视为你装备着【八卦阵】。
  - 引用：实现 5 处（`src/engine/game-actions/jiangwei-sp-skills.ts`×2、`src/engine/ai-respond/dodge-or-aoe.ts`×1、`src/engine/card-utils.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-state.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 火计（wolong_huoji）

- 界卧龙诸葛（wolong_jie） · `wolong_jie_huoji`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：出牌阶段，你可以将一张红色手牌当【火攻】使用。
  - 引用：实现 4 处（`src/engine/game-actions/card-play-tail.ts`×1、`src/engine/game-actions/skill-use.ts`×1、`src/engine/general-meta.ts`×1 等 4 个文件）；AI 6 处（`src/engine/local-ai-play-tail.ts`×3、`src/engine/local-ai.ts`×2、`src/engine/ai-keep.ts`×1）；检查 2 处（`checks/engine/_mistakes.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 看破（wolong_kanpo）

- 界卧龙诸葛（wolong_jie） · `wolong_jie_kanpo`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你可以将一张黑色手牌当【无懈可击】使用。
  - 引用：实现 5 处（`src/engine/game-actions/huanjie-skills.ts`×2、`src/engine/card-utils.ts`×1、`src/engine/game-actions/respond-batch.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-keep.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/modes/FightTheLandlord/_checks-ddz.ts`×3、`checks/engine/_checks-zero-assert.ts`×2、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 藏拙（wolong_cangzhuo）

- 界卧龙诸葛（wolong_jie） · `wolong_jie_cangzhuo`（被动技（passive）；on_game_start）
  - 权威描述：游戏开始时，你可以选择并记录至多X个牌名（可以同时记录多个同一种牌名；X为己方阵营人数）。每当有其他角色于本轮使用“藏拙”记录的牌名时，你可以移去一个对应牌名的记录，然后你摸一张牌并令此牌无效。
  - 引用：实现 5 处（`src/engine/game-actions/wangyun-zu-skills.ts`×5）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-spec-optional-49.ts`×2、`checks/engine/_checks-skills-4b.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界卧龙诸葛）：活着才有收益；低血先保命，不轻易为小收益卖血或吃伤害。
- **机制 · 八阵**（界卧龙诸葛）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **结算 · 八阵**（界卧龙诸葛）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 火计**（界卧龙诸葛）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 火计**（界卧龙诸葛）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 看破**（界卧龙诸葛）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 看破**（界卧龙诸葛）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 藏拙**（界卧龙诸葛）：触发时机 on_game_start：确认触发条件与是否值得发动，别错过响应窗口。
- **边界 · 藏拙**（界卧龙诸葛）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 界卧龙诸葛（wolong_jie）

- 定位：防御 / 团队保护
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：八阵（`wolong_jie_bazhen`）、火计（`wolong_jie_huoji`）、看破（`wolong_jie_kanpo`）、藏拙（`wolong_jie_cangzhuo`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wolong_jie
```
