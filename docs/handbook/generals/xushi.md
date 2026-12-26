---
schema: 3
id: xushi
name: 徐氏
status: auto-draft
sourceHash: 7d5c9fc9d58bc58c807c154060e6e49c7592bfda324d7aed59be6c102a80adb0
---

# 徐氏（xushi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：徐氏（xushi）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`7d5c9fc9d58b`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 问卦**：「问卦」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **判定与控顶 · 问卦**：「问卦」的判定/控顶策略：什么时候改判或控顶，哪些判定值得交牌？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 徐氏（xushi） | 3 / female / wu | `brawl` | 辅助 / 条件补牌 | 问卦、伏诛 | auto-draft |

## 技能组与差异

### 问卦（xushi_wengua）

- 徐氏（xushi） · `xushi_wengua`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：每名角色的出牌阶段限一次，其可以交给你一张牌，然后你可以将此牌置于牌堆顶或牌堆底，你（若其不为你，改为你与其）从另一端摸一张牌。
  - 引用：实现 6 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-active-skills.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1 等 6 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-hand.ts`×2、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 伏诛（xushi_fuzhu）

- 徐氏（xushi） · `xushi_fuzhu`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：一名男性角色的结束阶段，若牌堆剩余牌数不大于你体力值的十倍，你可以对其依次使用牌堆中所有的【杀】（至多为游戏人数），然后洗牌。
  - 引用：实现 6 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-active-skills.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1 等 6 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-phase.ts`×3、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（徐氏）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 问卦**（徐氏）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **次数 · 问卦**（徐氏）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 伏诛**（徐氏）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 徐氏（xushi）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：无
- 技能：问卦（`xushi_wengua`）、伏诛（`xushi_fuzhu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xushi
```
