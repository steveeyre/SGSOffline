---
schema: 3
id: wuxian_zu
name: 族吴苋
status: auto-draft
sourceHash: c0a5f918df5b7689825b44ecbf683a78b37e8dde15af7cfd3c8ec793e925eb9c
---

# 族吴苋（wuxian_zu）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：族吴苋（wuxian_zu）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：21（变体（族）；无检查引用：贵相；无检查引用：穆荫）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`c0a5f918df5b`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 移荣**：「移荣」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 移荣**：「移荣」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 族吴苋（wuxian_zu） | 3 / female / shu | `brawl` | 牌差 / 多摸牌 | 移荣、贵相、穆荫 | auto-draft |

## 技能组与差异

### 移荣（wuxian_zu_yirong）

- 族吴苋（wuxian_zu） · `wuxian_zu_yirong`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限两次，你可以将手牌摸至/弃置至手牌上限，然后你的手牌上限-1/+1。
  - 引用：实现 3 处（`src/engine/game-actions/skill-resolve.ts`×2、`src/engine/skill-state.ts`×1）；AI 4 处（`src/engine/local-ai-play.ts`×3、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-skills-1b.ts`×1、`checks/engine/_checks-skills-2.ts`×1、`checks/engine/_legal-check.ts`×1）；登记：是
- 文本一致性：一致

### 贵相（wuxian_zu_guixiang）

- 族吴苋（wuxian_zu） · `wuxian_zu_guixiang`（锁定技（locked）；回合开始时（on_turn_start））
  - 权威描述：锁定技，你本回合的第X个阶段开始前，将此阶段改为出牌阶段（X为你的手牌上限）。
  - 引用：实现 1 处（`src/engine/turn-judge-phase.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 穆荫（wuxian_zu_muyin）

- 族吴苋（wuxian_zu） · `wuxian_zu_muyin`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：回合开始时，你可以令一名手牌上限不为全场最大的同族角色手牌上限+1。
  - 引用：实现 1 处（`src/engine/game-actions/skill-hooks.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（族吴苋）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 移荣**（族吴苋）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **代价 · 移荣**（族吴苋）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 移荣**（族吴苋）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **机制 · 贵相**（族吴苋）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 贵相**（族吴苋）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **时机 · 穆荫**（族吴苋）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **留牌 · 穆荫**（族吴苋）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 族吴苋（wuxian_zu）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / female / shu
- 将池：`brawl`
- 变体关系：族（未找到同名基武将，按独立卡处理）
- 技能：移荣（`wuxian_zu_yirong`）、贵相（`wuxian_zu_guixiang`）、穆荫（`wuxian_zu_muyin`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=wuxian_zu
```
