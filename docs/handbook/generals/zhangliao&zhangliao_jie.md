---
schema: 3
id: zhangliao
name: 张辽 / 界张辽
status: auto-draft
sourceHash: a306a12b36a274f3997dc0dfd08ce151e3e477b38afcfab8e2325b1c61d6ed4e
---

# 张辽 / 界张辽（zhangliao）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：张辽（zhangliao）、界张辽（zhangliao_jie）
- 定位：牌差 / 偷牌；控制 / 减少手牌
- 合并形态数：2
- 审校优先级：5（变体（界））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`a306a12b36a2`
- 同族其他技能组（技能组不同，不合并）：[谋张辽（zhangliao_mou）](../generals/zhangliao_mou.md)、[闪张辽（zhangliao_shan）](../generals/zhangliao_shan.md)、[神张辽（zhangliao_shen）](../generals/zhangliao_shen.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「突袭」上的文本/数值不同（涉及 界张辽、张辽）：哪些操作可共用、哪些必须按形态分开？
- [ ] **代价取舍 · 突袭**：「突袭」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 张辽（zhangliao） | 4 / male / wei | `classic2013` | 牌差 / 偷牌 | 突袭 | auto-draft |
| 界张辽（zhangliao_jie） | 4 / male / wei | `balance`、`balance_ext`、`brawl` | 控制 / 减少手牌 | 突袭 | auto-draft |

## 技能组与差异

### 突袭（zhangliao_tuxi）

- 界张辽（zhangliao_jie） · `zhangliao_jie_tuxi`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段结束时，你可以弃置至多两张手牌，选择等量名其他角色，获得其各一张手牌。
  - 引用：实现 15 处（`src/engine/turn-phase-flow.ts`×5、`src/engine/ai-respond/skill-activate-confirm.ts`×2、`src/engine/game-actions/respond-skill-activate.ts`×2 等 9 个文件）；AI 3 处（`src/engine/local-ai.ts`×2、`src/engine/ai-skill-option.ts`×1）；检查 20 处（`checks/engine/_checks-ai.ts`×6、`checks/engine/_checks-engine-rules.ts`×6、`checks/engine/_checks-skills-1.ts`×4 等 5 个文件）；登记：否
- 张辽（zhangliao） · `zhangliao_tuxi`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段，你可以放弃摸牌，改为获得至多两名角色的各一张手牌。
  - 引用：实现 8 处（`src/engine/turn-phase-flow.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-batch.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 18 处（`checks/engine/_checks-ai.ts`×6、`checks/engine/_checks-engine-rules.ts`×6、`checks/engine/_checks-skills-1.ts`×3 等 5 个文件）；登记：否
- 文本一致性：存在 2 种不同描述（差异见上方“需作者确认”）

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张辽）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 突袭**（张辽、界张辽）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **定位**（界张辽）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **代价 · 突袭**（界张辽）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 张辽（zhangliao）

- 定位：牌差 / 偷牌
- 体力/性别/势力：4 / male / wei
- 将池：`classic2013`
- 变体关系：无
- 技能：突袭（`zhangliao_tuxi`）

### 界张辽（zhangliao_jie）

- 定位：控制 / 减少手牌
- 体力/性别/势力：4 / male / wei
- 将池：`balance`、`balance_ext`、`brawl`
- 变体关系：界（基武将：张辽（zhangliao））
- 技能：突袭（`zhangliao_jie_tuxi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangliao
```
