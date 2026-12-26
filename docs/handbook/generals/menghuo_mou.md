---
schema: 3
id: menghuo_mou
name: 谋孟获
status: auto-draft
sourceHash: 42bbd0f8e4c4f126f6a6895a342129b2f31adc56e259c137e78c9e5fffb30f23
---

# 谋孟获（menghuo_mou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：谋孟获（menghuo_mou）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：11（变体（谋））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`42bbd0f8e4c4`
- 同族其他技能组（技能组不同，不合并）：[孟获（menghuo）](../generals/menghuo.md)、[SP孟获（menghuo_sp）](../generals/menghuo_sp.md)、[界孟获（menghuo_jie）](../generals/menghuo_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 击虚**：「击虚」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **发动时机 · 击虚**：「击虚」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **给牌目标 · 再砺**：「再砺」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **使用时机 · 再砺**：「再砺」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋孟获（menghuo_mou） | 4 / male / qun | `brawl` | 菜刀 / 多刀 | 击虚、再砺 | auto-draft |

## 技能组与差异

### 击虚（menghuo_mou_jixu）

- 谋孟获（menghuo_mou） · `menghuo_mou_jixu`（主动技（active）；使用牌时（on_use_card））
  - 权威描述：每回合限一次，你使用伤害牌时，你可观看一个目标的手牌并可用一张手牌交换其中一张。若交换牌中有能响应该伤害牌的牌，你摸两张牌。你使用伤害牌后，若造成了伤害，你可将任意张牌当【决斗】对等量角色使用。
  - 引用：实现 1 处（`src/engine/game-actions/generals-shared.ts`×1）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-ai-legality.ts`×4、`checks/engine/_rule-reconcile-check.ts`×2、`checks/engine/_checks-ai.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 再砺（menghuo_mou_zaili）

- 谋孟获（menghuo_mou） · `menghuo_mou_zaili`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：每回合限一次，当本回合弃牌堆中【杀】的数量等于你的已损体力值时，你可将这些【杀】交给一名角色，然后“击虚”视为未发动过。
  - 引用：实现 1 处（`src/engine/game-actions/generals-shared.ts`×1）；AI 4 处（`src/engine/local-ai-play-candidates.ts`×3、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-generals-shared.ts`×1、`checks/repo/_skill-buttons-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋孟获）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 击虚**（谋孟获）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 击虚**（谋孟获）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 再砺**（谋孟获）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 再砺**（谋孟获）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 再砺**（谋孟获）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 谋孟获（menghuo_mou）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：谋（基武将：孟获（menghuo））
- 技能：击虚（`menghuo_mou_jixu`）、再砺（`menghuo_mou_zaili`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=menghuo_mou
```
