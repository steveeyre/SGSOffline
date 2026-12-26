---
schema: 3
id: chenlin
name: 陈琳
status: auto-draft
sourceHash: 257cd8e33449c7c7d58d349016850fddb542263ab4b545fe32e4af80ec09ba40
---

# 陈琳（chenlin）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：陈琳（chenlin）
- 定位：牌差 / 爆发式牌差
- 合并形态数：1
- 审校优先级：6
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`257cd8e33449`
- 同族其他技能组（技能组不同，不合并）：[谋陈琳（chenlin_mou）](../generals/chenlin_mou.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 笔伐**：「笔伐」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **卖血安全线 · 笔伐**：「笔伐」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **发动时机 · 颂词**：「颂词」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 颂词**：「颂词」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 陈琳（chenlin） | 3 / male / qun | `brawl` | 牌差 / 爆发式牌差 | 笔伐、颂词 | auto-draft |

## 技能组与差异

### 笔伐（chenlin_bifa）

- 陈琳（chenlin） · `chenlin_bifa`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以将一张牌扣置于一名没有“笔伐”牌的其他角色武将牌上。有“笔伐”牌的角色的回合开始时，其观看此牌并选择一项：1.交给你一张与此牌类别相同的手牌，获得此牌；2.移去此牌，失去1点体力。
  - 引用：实现 10 处（`src/engine/game-actions/chenlin-skills.ts`×3、`src/engine/game-actions/responses/card-advantage.ts`×3、`src/engine/game-actions/skill-hooks.ts`×2 等 5 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-2b.ts`×3、`checks/engine/_checks-spec-optional-9.ts`×2）；登记：否
- 文本一致性：一致

### 颂词（chenlin_songci）

- 陈琳（chenlin） · `chenlin_songci`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：每阶段每名角色限一次，出牌阶段，你可以选择一名手牌数不等于体力值的角色，若该角色的手牌数小于体力值，其摸两张牌；大于体力值，其弃置两张牌。
  - 引用：实现 4 处（`src/engine/game-actions/skill-resolve.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/skill-max-uses.ts`×1）；AI 8 处（`src/engine/local-ai-play.ts`×7、`src/engine/local-ai.ts`×1）；检查 11 处（`checks/engine/_checks-skills-2b.ts`×5、`checks/engine/_checks-preselect-three.ts`×3、`checks/engine/_checks-ai-b.ts`×2 等 4 个文件）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（陈琳）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 笔伐**（陈琳）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **代价 · 笔伐**（陈琳）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **时机 · 颂词**（陈琳）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 颂词**（陈琳）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 颂词**（陈琳）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 陈琳（chenlin）

- 定位：牌差 / 爆发式牌差
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 副标签：失去体力、牌差/拆牌
- 技能：笔伐（`chenlin_bifa`）、颂词（`chenlin_songci`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=chenlin
```
