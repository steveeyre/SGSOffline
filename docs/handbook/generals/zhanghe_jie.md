---
schema: 3
id: zhanghe_jie
name: 界张郃
status: auto-draft
sourceHash: d5082d734ab20ced878e7a0454ab90ed19ef6566b5848132234a5e8918bf90f2
---

# 界张郃（zhanghe_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界张郃（zhanghe_jie）
- 定位：控制 / 控制距离
- 合并形态数：1
- 审校优先级：7（变体（界）；长文本技能：巧变）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`d5082d734ab2`
- 同族其他技能组（技能组不同，不合并）：[SP张郃（zhanghe_sp）](../generals/zhanghe_sp.md)、[闪张郃（zhanghe_shan）](../generals/zhanghe_shan.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 巧变**：「巧变」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 巧变**：「巧变」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界张郃（zhanghe_jie） | 4 / male / wei | `brawl` | 控制 / 控制距离 | 巧变 | auto-draft |

## 技能组与差异

### 巧变（zhanghe_qiaobian）

- 界张郃（zhanghe_jie） · `zhanghe_jing_qiaobian`（被动技（passive）；on_game_start）
  - 权威描述：游戏开始时，你额外摸两张牌。回合结束时，若本回合你有阶段被跳过，你摸一张牌。你可以弃置一张手牌，跳过一个阶段（准备阶段和结束阶段除外）。若你以此法跳过了：摸牌阶段，你可以获得至多两名角色的各一张手牌；出牌阶段，你可以移动场上的一张牌。
  - 引用：实现 13 处（`src/engine/turn-discard-phase.ts`×2、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 12 个文件）；AI 2 处（`src/engine/local-ai.ts`×2）；检查 4 处（`checks/engine/_checks-skills-1.ts`×2、`checks/engine/_checks-skills-2b.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界张郃）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 巧变**（界张郃）：触发时机 on_game_start：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 巧变**（界张郃）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界张郃（zhanghe_jie）

- 定位：控制 / 控制距离
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：巧变（`zhanghe_jing_qiaobian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhanghe_jie
```
