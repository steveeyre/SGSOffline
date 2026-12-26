---
schema: 3
id: luotong_mou
name: 谋骆统
status: auto-draft
sourceHash: 7a288a5ced60ed1c7b9143791b9b4c4990f0a3573a50398fc2655c0027ffe050
---

# 谋骆统（luotong_mou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：谋骆统（luotong_mou）
- 定位：控制 / 伤害节奏
- 合并形态数：1
- 审校优先级：9（变体（谋））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`7a288a5ced60`
- 同族其他技能组（技能组不同，不合并）：[骆统（luotong）](../generals/luotong.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **转化优先级 · 抗明**：「抗明」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **补牌分配 · 抗明**：「抗明」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋骆统（luotong_mou） | 3 / male / wu | `brawl` | 控制 / 伤害节奏 | 举策、抗明 | auto-draft |

## 技能组与差异

### 举策（luotong_mou_juce）

- 谋骆统（luotong_mou） · `luotong_mou_juce`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你于回合内使用第一张基本牌或普通锦囊牌指定目标时，你可以多选择一名角色为目标。若如此做，该角色于其下个回合内使用第一张基本牌或普通锦囊牌时，额外选择你为目标。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/five-new-generals-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-five-new-generals.ts`×2）；登记：否
- 文本一致性：一致

### 抗明（luotong_mou_kangming）

- 谋骆统（luotong_mou） · `luotong_mou_kangming`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当一张目标包含你的牌结算结束后，你摸一张牌并选择一项：1.展示一张本回合未以此法展示过的且可对使用者使用的【杀】或普通锦囊牌，视为对使用者使用之；2.摸两张牌，此技能失效直到你的回合开始或结束。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/five-new-generals-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-five-new-generals.ts`×3）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋骆统）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 举策**（谋骆统）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **时机 · 抗明**（谋骆统）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **结算 · 抗明**（谋骆统）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。

## 形态详情

### 谋骆统（luotong_mou）

- 定位：控制 / 伤害节奏
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：谋（基武将：骆统（luotong））
- 技能：举策（`luotong_mou_juce`）、抗明（`luotong_mou_kangming`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=luotong_mou
```
