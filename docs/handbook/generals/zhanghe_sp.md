---
schema: 3
id: zhanghe_sp
name: SP张郃
status: auto-draft
sourceHash: 3d48b5566e1be8ed2945006533a6066009a6648d71f284b65312901f76ba795a
---

# SP张郃（zhanghe_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP张郃（zhanghe_sp）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：5（变体（SP））
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`3d48b5566e1b`
- 同族其他技能组（技能组不同，不合并）：[界张郃（zhanghe_jie）](../generals/zhanghe_jie.md)、[闪张郃（zhanghe_shan）](../generals/zhanghe_shan.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 周旋**：「周旋」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP张郃（zhanghe_sp） | 4 / male / wei | `brawl` | 牌差 / 多摸牌 | 周旋 | auto-draft |

## 技能组与差异

### 周旋（zhanghe_sp_zhouxuan）

- SP张郃（zhanghe_sp） · `zhanghe_sp_zhouxuan`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：①弃牌阶段开始时，你可以将至多五张手牌置于你的武将牌上直到你的下个出牌阶段结束，称为“旋”；②当你使用牌时，你摸X张牌（若你的手牌数为全场唯一最多，则X为1，否则X为“旋”的数量），移去一张“旋”。
  - 引用：实现 8 处（`src/engine/turn-discard-phase.ts`×3、`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-skills-2b.ts`×2、`checks/engine/_checks-spec-optional-24.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP张郃）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 周旋**（SP张郃）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### SP张郃（zhanghe_sp）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：SP（未找到同名基武将，按独立卡处理）
- 副标签：牌差/少弃牌
- 技能：周旋（`zhanghe_sp_zhouxuan`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhanghe_sp
```
