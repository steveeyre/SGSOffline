---
schema: 3
id: liuqi
name: 刘琦
status: auto-draft
sourceHash: 14d48fda612a48bf467f31d10082330bef03740bfa9517515be7eb05c5934e7d
---

# 刘琦（liuqi）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：刘琦（liuqi）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`14d48fda612a`
- 同族其他技能组（技能组不同，不合并）：[SP刘琦（liuqi_sp）](../generals/liuqi_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 问计**：「问计」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **补牌分配 · 屯江**：「屯江」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 刘琦（liuqi） | 3 / male / qun | `brawl` | 控制 / 减少手牌 | 问计、屯江 | auto-draft |

## 技能组与差异

### 问计（liuqi_wenji）

- 刘琦（liuqi） · `liuqi_wenji`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以令一名其他角色交给你一张牌，然后你本回合使用与此牌类别相同的牌不能被其他角色响应。
  - 引用：实现 2 处（`src/engine/game-actions/liuqi-skills.ts`×2）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-liuqi.ts`×3）；登记：否
- 文本一致性：一致

### 屯江（liuqi_tunjiang）

- 刘琦（liuqi） · `liuqi_tunjiang`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：结束阶段，若你本回合未造成过伤害，你可以摸X张牌（X为全场势力数）。
  - 引用：实现 2 处（`src/engine/game-actions/liuqi-skills.ts`×2）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-liuqi.ts`×3）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（刘琦）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 问计**（刘琦）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 屯江**（刘琦）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 刘琦（liuqi）

- 定位：控制 / 减少手牌
- 体力/性别/势力：3 / male / qun
- 将池：`brawl`
- 变体关系：无
- 技能：问计（`liuqi_wenji`）、屯江（`liuqi_tunjiang`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=liuqi
```
