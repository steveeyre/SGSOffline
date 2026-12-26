---
schema: 3
id: chendeng_sp
name: SP陈登
status: auto-draft
sourceHash: 97ebf7c196e9e96d6023331b0fabf21093474c1cf15bf0b8d783965aecbcc5d8
---

# SP陈登（chendeng_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP陈登（chendeng_sp）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：13（变体（SP））
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`97ebf7c196e9`
- 同族其他技能组（技能组不同，不合并）：[陈登（chendeng）](../generals/chendeng.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 望族**：「望族」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **代价取舍 · 望族**：「望族」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **给牌目标 · 营说**：「营说」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **发动时机 · 营说**：「营说」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 扶援**：「扶援」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP陈登（chendeng_sp） | 4 / male / qun | `brawl` | 辅助 / 条件补牌 | 望族、营说、扶援 | auto-draft |

## 技能组与差异

### 望族（chendeng_sp_wangzu）

- SP陈登（chendeng_sp） · `chendeng_sp_wangzu`（被动技（passive）；on_hp_changed）
  - 权威描述：每回合限一次，当你受到其他角色造成的伤害时，你可以弃置一张手牌，令此伤害-1。
  - 引用：实现 11 处（`src/engine/game-actions/brawl-damage-skills.ts`×3、`src/engine/game-actions/brawl-active-skills.ts`×2、`src/engine/game-actions/brawl-card-skills.ts`×2 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_rule-reconcile-check.ts`×5、`checks/engine/_checks-brawl-damage.ts`×2、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

### 营说（chendeng_sp_yingshuo）

- SP陈登（chendeng_sp） · `chendeng_sp_yingshuo`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以交给你攻击范围内的一名其他角色一张牌，令其选择一项：1.受到你对其造成的1点伤害；2.交给你至少两张牌。
  - 引用：实现 5 处（`src/engine/game-actions/brawl-active-skills.ts`×1、`src/engine/game-actions/brawl-card-skills.ts`×1、`src/engine/game-actions/brawl-damage-skills.ts`×1 等 5 个文件）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-brawl-active.ts`×1、`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_rule-reconcile-check.ts`×1）；登记：否
- 文本一致性：一致

### 扶援（chendeng_sp_fuyuan）

- SP陈登（chendeng_sp） · `chendeng_sp_fuyuan`（被动技（passive）；on_used_as_target）
  - 权威描述：当一名角色成为【杀】的目标后，若其本回合此前没有成为过红色牌的目标，你可以令其摸一张牌。
  - 引用：实现 10 处（`src/engine/game-actions/brawl-active-skills.ts`×2、`src/engine/game-actions/brawl-card-skills.ts`×2、`src/engine/game-actions/brawl-damage-skills.ts`×2 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-card.ts`×1、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP陈登）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 望族**（SP陈登）：触发时机 on_hp_changed：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 望族**（SP陈登）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 望族**（SP陈登）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 营说**（SP陈登）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 营说**（SP陈登）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 营说**（SP陈登）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 扶援**（SP陈登）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 扶援**（SP陈登）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### SP陈登（chendeng_sp）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：SP（基武将：陈登（chendeng））
- 技能：望族（`chendeng_sp_wangzu`）、营说（`chendeng_sp_yingshuo`）、扶援（`chendeng_sp_fuyuan`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chendeng_sp
```
