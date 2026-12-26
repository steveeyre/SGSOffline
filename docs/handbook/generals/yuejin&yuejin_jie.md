---
schema: 3
id: yuejin
name: 乐进 / 界乐进
status: auto-draft
sourceHash: 8e92b90327dc83e8e2eb48d8fc12408bd3a1af93ab26df6ec7c2bf7be47f94dd
---

# 乐进 / 界乐进（yuejin）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：乐进（yuejin）、界乐进（yuejin_jie）
- 定位：直伤 / 技能直伤
- 合并形态数：2
- 审校优先级：5（变体（界））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`8e92b90327dc`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「骁果」上的文本/数值不同（涉及 界乐进、乐进）：哪些操作可共用、哪些必须按形态分开？
- [ ] **卖血安全线 · 骁果**：「骁果」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **代价取舍 · 骁果**：「骁果」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 乐进（yuejin） | 4 / male / wei | `balance_ext` | 直伤 / 技能直伤 | 骁果 | auto-draft |
| 界乐进（yuejin_jie） | 4 / male / wei | `brawl` | 直伤 / 技能直伤 | 骁果 | auto-draft |

## 技能组与差异

### 骁果（yuejin_xiaoguo）

- 界乐进（yuejin_jie） · `yuejin_jie_xiaoguo`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：①其他角色的开始阶段，你可以弃置一张牌，令该角色选择一项：1.弃置一张装备牌；2.受到你对其造成的1点伤害。②一名角色的结束阶段，若本回合有装备牌进入弃牌堆，你摸一张牌。
  - 引用：实现 13 处（`src/engine/turn-end-phase.ts`×5、`src/engine/turn-start-phase.ts`×2、`src/engine/activation-preselect.ts`×1 等 8 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 8 处（`checks/engine/_checks-spec-optional-9.ts`×2、`checks/engine/_variant-text-data.ts`×2、`checks/engine/_checks-core.ts`×1 等 6 个文件）；登记：否
- 乐进（yuejin） · `yuejin_xiaoguo`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：其他角色的结束阶段，你可以弃置一张手牌，令该角色选择一项：1.弃置一张装备牌且你摸一张牌；2.受到1点伤害。
  - 引用：实现 10 处（`src/engine/turn-end-phase.ts`×3、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 8 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 7 处（`checks/engine/_checks-spec-optional-9.ts`×2、`checks/engine/_checks-core.ts`×1、`checks/engine/_checks-engine-rules.ts`×1 等 6 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（乐进、界乐进）：技能伤害优先打残血/无防/关键目标；但不要为输出耗尽救命牌。
- **时机 · 骁果**（乐进）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **代价 · 骁果**（乐进、界乐进）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 骁果**（界乐进）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 乐进（yuejin）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：4 / male / wei
- 将池：`balance_ext`
- 变体关系：无
- 技能：骁果（`yuejin_xiaoguo`）

### 界乐进（yuejin_jie）

- 定位：直伤 / 技能直伤
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：界（基武将：乐进（yuejin））
- 技能：骁果（`yuejin_jie_xiaoguo`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=yuejin
```
