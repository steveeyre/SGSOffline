---
schema: 3
id: jiangwei
name: 姜维 / 界姜维
status: auto-draft
sourceHash: 032feab6e09b4c9ac894eae6e5a367d2f6aaeb10bdd2f434662d0ad08e670ea1
---

# 姜维 / 界姜维（jiangwei）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：姜维（jiangwei）、界姜维（jiangwei_jie）
- 定位：牌差 / 破坏手牌；控制 / 减少手牌
- 合并形态数：2
- 审校优先级：9（变体（界））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`032feab6e09b`
- 同族其他技能组（技能组不同，不合并）：[谋姜维（jiangwei_mou）](../generals/jiangwei_mou.md)、[SP姜维（jiangwei_sp）](../generals/jiangwei_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「挑衅、志继」上的文本/数值不同（涉及 界姜维、姜维）：哪些操作可共用、哪些必须按形态分开？
- [ ] **发动时机 · 挑衅**：「挑衅」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 挑衅**：「挑衅」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 志继**：「志继」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 姜维（jiangwei） | 4 / male / shu | `classic2013`、`balance`、`balance_ext` | 牌差 / 破坏手牌 | 挑衅、志继 | auto-draft |
| 界姜维（jiangwei_jie） | 4 / male / shu | `brawl` | 控制 / 减少手牌 | 挑衅、志继 | auto-draft |

## 技能组与差异

### 挑衅（jiangwei_tiaoxin）

- 界姜维（jiangwei_jie） · `jiangwei_jie_tiaoxin`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令一名其他角色选择一项：1.若你在其攻击范围内，对你使用一张【杀】；2.令你弃置其一张牌。
  - 引用：实现 6 处（`src/engine/game-actions/skill-use.ts`×2、`src/engine/skill-state.ts`×2、`src/engine/general-meta.ts`×1 等 4 个文件）；AI 7 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×2、`src/engine/ai-skill-option.ts`×1）；检查 13 处（`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_checks-ai.ts`×2、`checks/engine/_checks-phase-limit-95.ts`×2 等 8 个文件）；登记：否
- 姜维（jiangwei） · `jiangwei_tiaoxin`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，指定一名你在其攻击范围内的角色，该角色须对你使用一张【杀】，否则你弃其一张牌。
  - 引用：实现 6 处（`src/engine/game-actions/skill-use.ts`×2、`src/engine/skill-state.ts`×2、`src/engine/general-meta.ts`×1 等 4 个文件）；AI 7 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×2、`src/engine/ai-skill-option.ts`×1）；检查 10 处（`checks/engine/_checks-engine-rules.ts`×3、`checks/engine/_checks-ai.ts`×2、`checks/engine/_checks-phase-limit-95.ts`×2 等 6 个文件）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

### 志继（jiangwei_zhiji）

- 界姜维（jiangwei_jie） · `jiangwei_jie_zhiji`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，准备阶段，若你没有手牌，你选择一项：1.回复1点体力；2.摸两张牌。若如此做，你减1点体力上限，获得技能“观星”。
  - 引用：实现 3 处（`src/engine/general-meta.ts`×1、`src/engine/hand-tendency.ts`×1、`src/engine/turn-start-phase.ts`×1）；AI 2 处（`src/engine/ai-taunt.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-skills-1.ts`×1、`checks/modes/_checks-oddity.ts`×1）；登记：否
- 姜维（jiangwei） · `jiangwei_zhiji`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，准备阶段，若你没有手牌，你须回复1点体力或摸两张牌，然后减1点体力上限，获得技能"观星"。
  - 引用：实现 3 处（`src/engine/general-meta.ts`×1、`src/engine/hand-tendency.ts`×1、`src/engine/turn-start-phase.ts`×1）；AI 2 处（`src/engine/ai-taunt.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_variant-text-data.ts`×1、`checks/modes/_checks-oddity.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（姜维）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 挑衅**（姜维、界姜维）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 挑衅**（姜维、界姜维）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 挑衅**（姜维、界姜维）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 志继**（姜维、界姜维）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **回复 · 志继**（姜维、界姜维）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **定位**（界姜维）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **操作**（界姜维）：牌堆顶标签：先看当前判定/下家摸牌需求，再决定是否改牌堆顶。
- **代价 · 挑衅**（界姜维）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 姜维（jiangwei）

- 定位：牌差 / 破坏手牌
- 体力/性别/势力：4 / male / shu
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：挑衅（`jiangwei_tiaoxin`）、志继（`jiangwei_zhiji`）

### 界姜维（jiangwei_jie）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：界（基武将：姜维（jiangwei））
- 副标签：牌堆顶
- 技能：挑衅（`jiangwei_jie_tiaoxin`）、志继（`jiangwei_jie_zhiji`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=jiangwei
```
