---
schema: 3
id: guyong
name: 顾雍 / 界顾雍
status: auto-draft
sourceHash: c19764fc88195a2b35861d2799ef088eb6e3ddb9d027bf6ebe49aece66bbf871
---

# 顾雍 / 界顾雍（guyong）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：顾雍（guyong）、界顾雍（guyong_jie）
- 定位：牌差 / 利用废牌；辅助 / 主动补牌
- 合并形态数：2
- 审校优先级：9（变体（界））
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`c19764fc8819`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「慎行、秉壹」上的文本/数值不同（涉及 界顾雍、顾雍）：哪些操作可共用、哪些必须按形态分开？
- [ ] **发动时机 · 慎行**：「慎行」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 慎行**：「慎行」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **使用时机 · 秉壹**：「秉壹」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **代价取舍 · 秉壹**：「秉壹」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 顾雍（guyong） | 3 / male / wu | `balance`、`balance_ext` | 牌差 / 利用废牌 | 慎行、秉壹 | auto-draft |
| 界顾雍（guyong_jie） | 3 / male / wu | `brawl` | 辅助 / 主动补牌 | 慎行、秉壹 | auto-draft |

## 技能组与差异

### 慎行（guyong_shenxing）

- 界顾雍（guyong_jie） · `guyong_jie_shenxing`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以弃置两张牌，摸一张牌。
  - 引用：实现 8 处（`src/engine/game-actions/skill-use.ts`×6、`src/engine/general-meta.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 7 处（`src/engine/local-ai-play.ts`×5、`src/engine/local-ai.ts`×2）；检查 6 处（`checks/engine/_checks-skills-3.ts`×2、`checks/engine/_checks-skills-3b.ts`×2、`checks/engine/_variant-text-data.ts`×2）；登记：否
- 顾雍（guyong） · `guyong_shenxing`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段，你可以弃置两张牌，然后摸一张牌。
  - 引用：实现 5 处（`src/engine/game-actions/skill-use.ts`×3、`src/engine/general-meta.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 3 处（`src/engine/local-ai-play.ts`×2、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-text-data.ts`×1）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

### 秉壹（guyong_bingyi）

- 顾雍（guyong） · `guyong_bingyi`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，你可以展示所有手牌。若你的手牌颜色均相同，你令至多等同于你手牌数名角色各摸一张牌。
  - 引用：实现 6 处（`src/engine/game-actions/respond-target-pick.ts`×2、`src/engine/turn-end-phase.ts`×2、`src/engine/game-actions/respond-confirm.ts`×1 等 4 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-3.ts`×2、`checks/engine/_variant-text-data.ts`×1）；登记：否
- 界顾雍（guyong_jie） · `guyong_jie_bingyi`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：每阶段限一次，当你的牌因弃置而置入弃牌堆后，你可以展示所有手牌，若这些牌颜色均相同，你与至多手牌数名角色各摸一张牌。
  - 引用：实现 14 处（`src/engine/game-actions/respond-target-pick.ts`×5、`src/engine/game-actions/damage-triggers.ts`×3、`src/engine/turn-end-phase.ts`×3 等 5 个文件）；AI 4 处（`src/engine/ai-respond-targets.ts`×2、`src/engine/local-ai.ts`×2）；检查 14 处（`checks/engine/_checks-skills-3.ts`×12、`checks/engine/_variant-text-data.ts`×2）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（顾雍）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 慎行**（顾雍、界顾雍）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **代价 · 慎行**（顾雍、界顾雍）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 秉壹**（顾雍）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **定位**（界顾雍）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 秉壹**（界顾雍）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 秉壹**（界顾雍）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 秉壹**（界顾雍）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 顾雍（guyong）

- 定位：牌差 / 利用废牌
- 体力/性别/势力：3 / male / wu
- 将池：`balance`、`balance_ext`
- 变体关系：无
- 技能：慎行（`guyong_shenxing`）、秉壹（`guyong_bingyi`）

### 界顾雍（guyong_jie）

- 定位：辅助 / 主动补牌
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：界（基武将：顾雍（guyong））
- 技能：慎行（`guyong_jie_shenxing`）、秉壹（`guyong_jie_bingyi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=guyong
```
