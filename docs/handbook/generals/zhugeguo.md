---
schema: 3
id: zhugeguo
name: 诸葛果
status: auto-draft
sourceHash: d2385340ed63e3cfc00b1c525a140e9d1dd5c62c08d577820fcbb86cae4173a1
---

# 诸葛果（zhugeguo）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：诸葛果（zhugeguo）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：6
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`d2385340ed63`
- 同族其他技能组（技能组不同，不合并）：[族诸葛果（zhugeguo_zu）](../generals/zhugeguo_zu.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **判定与控顶 · 羽化**：「羽化」的判定/控顶策略：什么时候改判或控顶，哪些判定值得交牌？
- [ ] **补牌分配 · 羽化**：「羽化」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 诸葛果（zhugeguo） | 3 / female / shu | `brawl` | 牌差 / 多摸牌 | 祈禳、羽化 | auto-draft |

## 技能组与差异

### 祈禳（zhugeguo_qirang）

- 诸葛果（zhugeguo） · `zhugeguo_qirang`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当装备牌进入你的装备区后，你可以获得牌堆中的一张锦囊牌。若此牌为普通锦囊牌，你本回合使用此牌时可以多选择一个目标。
  - 引用：实现 1 处（`src/engine/game-actions/zhugeguo-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

### 羽化（zhugeguo_yuhua）

- 诸葛果（zhugeguo） · `zhugeguo_yuhua`（锁定技（locked）；回合结束时（on_turn_end））
  - 权威描述：锁定技，①非基本牌不计入你的手牌上限；②结束阶段，若你的手牌数大于体力上限，你观看牌堆顶的 X 张牌（X 为你的手牌类别数），将其中任意数量的牌置于牌堆顶，然后将其余的牌置于牌堆底
  - 引用：实现 2 处（`src/engine/game-actions/zhugeguo-skills.ts`×1、`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-brawl-state.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（诸葛果）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **时机 · 祈禳**（诸葛果）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **机制 · 羽化**（诸葛果）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 羽化**（诸葛果）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 诸葛果（zhugeguo）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：3 / female / shu
- 将池：`brawl`
- 变体关系：无
- 技能：祈禳（`zhugeguo_qirang`）、羽化（`zhugeguo_yuhua`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhugeguo
```
