---
schema: 3
id: dingfuren
name: 丁夫人
status: auto-draft
sourceHash: 85aabfcb4237c49693224d97c5040b09e7d33e64d65b62f257b15cd935f84a6c
---

# 丁夫人（dingfuren）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：丁夫人（dingfuren）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：10（长文本技能：抚悼）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`85aabfcb4237`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 讽言**：「讽言」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **转化优先级 · 讽言**：「讽言」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **补牌分配 · 抚悼**：「抚悼」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 丁夫人（dingfuren） | 3 / female / wei | `brawl` | 辅助 / 条件补牌 | 讽言、抚悼 | auto-draft |

## 技能组与差异

### 讽言（dingfuren_fengyan）

- 丁夫人（dingfuren） · `dingfuren_fengyan`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段各限一次，你可以选择一名体力值/手牌数不大于你的其他角色，令其交给你一张手牌/视为对其使用一张无次数限制的【杀】。
  - 引用：实现 5 处（`src/engine/game-actions/brawl-active-skills.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1 等 5 个文件）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-active.ts`×2、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 抚悼（dingfuren_fudao）

- 丁夫人（dingfuren） · `dingfuren_fudao`（被动技（passive）；on_game_start）
  - 权威描述：游戏开始时，你选择一名其他角色：1.当你或其每回合第一次使用牌指定另一方为目标后，各摸两张牌；2.当你或该角色死亡后，杀死你或其的角色获得“决裂”标记（“决裂”角色：1.受到你或“抚悼”角色造成的伤害+1；2.使用黑色牌指定你为目标后本回合不能再使用牌）。
  - 引用：实现 5 处（`src/engine/game-actions/brawl-active-skills.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（丁夫人）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 讽言**（丁夫人）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 讽言**（丁夫人）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 讽言**（丁夫人）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **时机 · 抚悼**（丁夫人）：触发时机 on_game_start：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 抚悼**（丁夫人）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 抚悼**（丁夫人）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 丁夫人（dingfuren）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / female / wei
- 将池：`brawl`
- 变体关系：无
- 技能：讽言（`dingfuren_fengyan`）、抚悼（`dingfuren_fudao`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=dingfuren
```
