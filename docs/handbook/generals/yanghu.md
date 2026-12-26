---
schema: 3
id: yanghu
name: 羊祜
status: auto-draft
sourceHash: a10e282372c1bef98b5f5af5af703e122dfc16aa24405bc19ff416e866fd969d
---

# 羊祜（yanghu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：羊祜（yanghu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：16（无检查引用：怀远；无检查引用：德彰）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`a10e282372c1`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 怀远**：「怀远」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **发动时机 · 崇信**：「崇信」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 羊祜（yanghu） | 4 / male / wei | `brawl` | 牌差 / 多摸牌 | 怀远、崇信、德彰 | auto-draft |

## 技能组与差异

### 怀远（yanghu_huaiyuan）

- 羊祜（yanghu） · `yanghu_huaiyuan`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：①当你失去一张“绥”时（“绥”为你的初始手牌），你令一名角色执行一项：1.手牌上限+1；2.攻击范围+1；3.摸一张牌。②当你死亡时，你可以令一名其他角色获得你以此法增加的手牌上限和攻击范围的加值。
  - 引用：实现 3 处（`src/engine/game-actions/damage-triggers.ts`×1、`src/engine/game-actions/game-start.ts`×1、`src/engine/game-actions/skill-core.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 崇信（yanghu_chongxin）

- 羊祜（yanghu） · `yanghu_chongxin`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可以令一名有手牌的其他角色与你各重铸一张牌。
  - 引用：实现 4 处（`src/engine/game-actions/skill-resolve.ts`×2、`src/engine/game-actions/brawl-passive-new-skills.ts`×1、`src/engine/skill-state.ts`×1）；AI 7 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai-play-tail.ts`×2、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-skills-4.ts`×2、`checks/engine/_checks-ai.ts`×1 等 4 个文件）；登记：是
- 文本一致性：一致

### 德彰（yanghu_dezhang）

- 羊祜（yanghu） · `yanghu_dezhang`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，准备阶段，若你没有“绥”，你减1点体力上限，并获得技能“卫戍”。
  - 引用：实现 1 处（`src/engine/turn-start-phase.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（羊祜）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 怀远**（羊祜）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 怀远**（羊祜）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **目标 · 怀远**（羊祜）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 崇信**（羊祜）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 崇信**（羊祜）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 德彰**（羊祜）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 羊祜（yanghu）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 副标签：额外摸牌、死亡威慑、牌差/拆牌
- 技能：怀远（`yanghu_huaiyuan`）、崇信（`yanghu_chongxin`）、德彰（`yanghu_dezhang`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yanghu
```
