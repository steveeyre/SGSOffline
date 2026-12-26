---
schema: 3
id: hanhaoshihuan
name: 界韩浩史涣
status: auto-draft
sourceHash: 557eef02b0022702a7768adb90f79f7a93c037e0abae2bc8cb809078ec6ba76a
---

# 界韩浩史涣（hanhaoshihuan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界韩浩史涣（hanhaoshihuan）
- 定位：控制 / 限制摸牌
- 合并形态数：1
- 审校优先级：9（变体（界））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`557eef02b002`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 慎断**：「慎断」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **转化优先级 · 勇略**：「勇略」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **代价取舍 · 勇略**：「勇略」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界韩浩史涣（hanhaoshihuan） | 4 / male / wei | `brawl` | 控制 / 限制摸牌 | 慎断、勇略 | auto-draft |

## 技能组与差异

### 慎断（hanhaoshihuan_shenduan）

- 界韩浩史涣（hanhaoshihuan） · `hanhaoshihuan_shenduan`（被动技（passive）；弃牌阶段（on_discard））
  - 权威描述：当你的黑色非锦囊牌因弃置而置入弃牌堆时，你可以将此牌当无距离限制的【兵粮寸断】使用。
  - 引用：实现 8 处（`src/engine/game-actions/skill-hooks.ts`×3、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm-cases.ts`×1 等 6 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-zero-assert.ts`×4）；登记：否
- 文本一致性：一致

### 勇略（hanhaoshihuan_yonglue）

- 界韩浩史涣（hanhaoshihuan） · `hanhaoshihuan_yonglue`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：其他角色的判定阶段开始时，你可以弃置其判定区内的一张牌。若该角色在你的攻击范围内，则你摸一张牌，否则你视为对其使用一张【杀】。
  - 引用：实现 7 处（`src/engine/game-actions/respond-confirm.ts`×2、`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1 等 5 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-zero-assert.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界韩浩史涣）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 慎断**（界韩浩史涣）：触发时机 on_discard：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 慎断**（界韩浩史涣）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · 慎断**（界韩浩史涣）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 慎断**（界韩浩史涣）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 勇略**（界韩浩史涣）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **代价 · 勇略**（界韩浩史涣）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **结算 · 勇略**（界韩浩史涣）：涉及判定：按最坏结果留后路，不把关键牌押在一次判定上。
- **结算 · 勇略**（界韩浩史涣）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 勇略**（界韩浩史涣）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [延时锦囊与判定](../common/delayed-judge.md)：延时锦囊与判定：先看判定牌/改判与下家行动收益，再决定贴谁、改不改。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界韩浩史涣（hanhaoshihuan）

- 定位：控制 / 限制摸牌
- 体力/性别/势力：4 / male / wei
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：慎断（`hanhaoshihuan_shenduan`）、勇略（`hanhaoshihuan_yonglue`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=hanhaoshihuan
```
