---
schema: 3
id: sunziliufang
name: 孙资刘放
status: auto-draft
sourceHash: 1a59fb8c83c0e4718274b8440cb892e5cd53a6a4b42d67edafd2b03ded177adb
---

# 孙资刘放（sunziliufang）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：孙资刘放（sunziliufang）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：8
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`1a59fb8c83c0`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **发动时机 · 勤慎**：「勤慎」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **补牌分配 · 勤慎**：「勤慎」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **发动时机 · 伪谠**：「伪谠」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 孙资刘放（sunziliufang） | 3 / male / wei | `brawl` | 辅助 / 条件补牌 | 勤慎、伪谠 | auto-draft |

## 技能组与差异

### 勤慎（sunziliufang_qinshen）

- 孙资刘放（sunziliufang） · `sunziliufang_qinshen`（主动技（active）；弃牌阶段（on_discard））
  - 权威描述：弃牌阶段结束时，你可以摸X张牌（X为本回合没有进入过弃牌堆的花色数量）。
  - 引用：实现 3 处（`src/engine/activation-preselect.ts`×1、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/generals-shared.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-ai-legality.ts`×1、`checks/engine/_checks-generals-shared.ts`×1）；登记：否
- 文本一致性：一致

### 伪谠（sunziliufang_weidang）

- 孙资刘放（sunziliufang） · `sunziliufang_weidang`（主动技（active）；回合结束时（on_turn_end））
  - 权威描述：其他角色的结束阶段，你可以将一张字数为X的牌置于牌堆底，然后获得牌堆中相同字数的牌（X为本回合没有进入过弃牌堆的花色数量），若你能使用此牌，使用之。
  - 引用：实现 1 处（`src/engine/game-actions/generals-shared.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-generals-shared.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（孙资刘放）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 勤慎**（孙资刘放）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 勤慎**（孙资刘放）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 伪谠**（孙资刘放）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **留牌 · 伪谠**（孙资刘放）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 孙资刘放（sunziliufang）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：无
- 副标签：额外摸牌
- 技能：勤慎（`sunziliufang_qinshen`）、伪谠（`sunziliufang_weidang`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunziliufang
```
