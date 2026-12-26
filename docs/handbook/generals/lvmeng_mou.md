---
schema: 3
id: lvmeng_mou
name: 谋吕蒙
status: auto-draft
sourceHash: 43756499f931aff479353e8acb8fe3c2d4989dba1ae5f50c68c114bbf5841cd0
---

# 谋吕蒙（lvmeng_mou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：谋吕蒙（lvmeng_mou）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：9（变体（谋））
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`43756499f931`
- 同族其他技能组（技能组不同，不合并）：[SP吕蒙（lvmeng_sp）](../generals/lvmeng_sp.md)、[界吕蒙（lvmeng_jie）](../generals/lvmeng_jie.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 英博**：「英博」的给牌/分配目标：给谁、给什么、自己至少留几张？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋吕蒙（lvmeng_mou） | 4 / male / wu | `brawl` | 牌差 / 多摸牌 | 横野、英博 | auto-draft |

## 技能组与差异

### 横野（lvmeng_mou_hengye）

- 谋吕蒙（lvmeng_mou） · `lvmeng_mou_hengye`（锁定技（locked）；on_damage_dealt）
  - 权威描述：锁定技，你造成伤害后，你令你本局游戏以下每个数值各+1（最多+3）：1.摸牌阶段额定摸牌数；2.出牌阶段使用【杀】次数；3.攻击范围；4.手牌上限。有数值+3后，你每回合开始时回复1点体力。
  - 引用：实现 6 处（`src/engine/game-state.ts`×2、`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/five-new-generals-skills.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-five-new-generals.ts`×1）；登记：否
- 文本一致性：一致

### 英博（lvmeng_mou_yingbo）

- 谋吕蒙（lvmeng_mou） · `lvmeng_mou_yingbo`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：你使用的伤害牌若已有角色本轮使用过，则此牌造成的伤害改为火属性伤害且伤害+1；若本轮没有角色使用过，则此牌不能被响应且结算后你可将其交给一名其他角色。
  - 引用：实现 2 处（`src/engine/game-actions/five-new-generals-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-five-new-generals.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋吕蒙）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **机制 · 横野**（谋吕蒙）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **次数 · 横野**（谋吕蒙）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **留牌 · 横野**（谋吕蒙）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **目标 · 横野**（谋吕蒙）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **回复 · 横野**（谋吕蒙）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **时机 · 英博**（谋吕蒙）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 谋吕蒙（lvmeng_mou）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：谋（未找到同名基武将，按独立卡处理）
- 技能：横野（`lvmeng_mou_hengye`）、英博（`lvmeng_mou_yingbo`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=lvmeng_mou
```
