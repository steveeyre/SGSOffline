---
schema: 3
id: zhuhuan
name: 界朱桓
status: auto-draft
sourceHash: 00adcdfb7e1df73887acd040ca9840ccefd8c28c3383b777588bb011e1586f52
---

# 界朱桓（zhuhuan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界朱桓（zhuhuan）
- 定位：牌差 / 利用废牌
- 合并形态数：1
- 审校优先级：12（变体（界）；无检查引用：奋励）
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`00adcdfb7e1d`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 平寇**：「平寇」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界朱桓（zhuhuan） | 4 / male / wu | `brawl` | 牌差 / 利用废牌 | 奋励、平寇 | auto-draft |

## 技能组与差异

### 奋励（zhuhuan_fenli）

- 界朱桓（zhuhuan） · `zhuhuan_fenli`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：若你的手牌数为全场最多，你可以跳过摸牌阶段；若你的体力值为全场最多，你可以跳过出牌阶段；若你的装备区里有牌且数量为全场最多，你可以跳过弃牌阶段。
  - 引用：实现 3 处（`src/engine/turn-action-phase.ts`×1、`src/engine/turn-discard-phase.ts`×1、`src/engine/turn-phase-flow.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 平寇（zhuhuan_pingkou）

- 界朱桓（zhuhuan） · `zhuhuan_pingkou`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：回合结束时，你可以对至多X名其他角色各造成1点伤害（X为你本回合跳过的阶段数）。你每以此法造成1次伤害，摸一张牌（每名角色限一次）。
  - 引用：实现 3 处（`src/engine/turn-end-phase.ts`×2、`src/engine/game-actions/respond-target-pick.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-zero-assert.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界朱桓）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 奋励**（界朱桓）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **时机 · 平寇**（界朱桓）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 平寇**（界朱桓）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界朱桓（zhuhuan）

- 定位：牌差 / 利用废牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：奋励（`zhuhuan_fenli`）、平寇（`zhuhuan_pingkou`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhuhuan
```
