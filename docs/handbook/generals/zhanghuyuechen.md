---
schema: 3
id: zhanghuyuechen
name: 张虎乐綝
status: auto-draft
sourceHash: 66f9f27bd78ba79f09944fad9fd5dde6462f0e58c0f90576844659a4281ea6fa
---

# 张虎乐綝（zhanghuyuechen）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：张虎乐綝（zhanghuyuechen）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：12（无检查引用：突袭；无检查引用：骁果）
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`66f9f27bd78b`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 突袭**：「突袭」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **代价取舍 · 骁果**：「骁果」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 骁果**：「骁果」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 张虎乐綝（zhanghuyuechen） | 4 / male / wei | `brawl` | 控制 / 减少手牌 | 袭爵、突袭、骁果 | auto-draft |

## 技能组与差异

### 袭爵（zhanghuyuechen_xijue）

- 张虎乐綝（zhanghuyuechen） · `zhanghuyuechen_xijue`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：①游戏开始时，或回合结束时，你获得X个“爵”标记（若为回合结束时，X为你本回合造成的伤害值；否则X为4）；②你可以移去1个“爵”标记，于对应时机发动一次“突袭”或“骁果”。
  - 引用：实现 5 处（`src/engine/game-actions/game-start.ts`×1、`src/engine/hand-tendency.ts`×1、`src/engine/turn-end-phase.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/modes/_checks-oddity.ts`×1）；登记：否
- 文本一致性：一致

### 突袭（zhanghuyuechen_tuxi）

- 张虎乐綝（zhanghuyuechen） · `zhanghuyuechen_tuxi`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段，你可以少摸任意张牌，然后获得等量名其他角色的各一张手牌。
  - 引用：实现 1 处（`src/engine/turn-phase-flow.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 骁果（zhanghuyuechen_xiaoguo）

- 张虎乐綝（zhanghuyuechen） · `zhanghuyuechen_xiaoguo`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：其他角色的结束阶段，你可以弃置一张基本牌，令其选择一项：1.弃置一张装备牌，并令你摸一张牌；2.受到你对其造成的1点伤害。
  - 引用：实现 2 处（`src/engine/hand-tendency.ts`×1、`src/engine/turn-end-phase.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张虎乐綝）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 袭爵**（张虎乐綝）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **时机 · 突袭**（张虎乐綝）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **时机 · 骁果**（张虎乐綝）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **代价 · 骁果**（张虎乐綝）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 张虎乐綝（zhanghuyuechen）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：无
- 副标签：牌差/偷牌
- 技能：袭爵（`zhanghuyuechen_xijue`）、突袭（`zhanghuyuechen_tuxi`）、骁果（`zhanghuyuechen_xiaoguo`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhanghuyuechen
```
