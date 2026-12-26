---
schema: 3
id: sunluyu_sp
name: SP孙鲁育
status: auto-draft
sourceHash: accd11d4af2dc4aa92dda819dcc20c7ed77d0aaac93492800756132024e7f127
---

# SP孙鲁育（sunluyu_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP孙鲁育（sunluyu_sp）
- 定位：控制 / 限制出牌
- 合并形态数：1
- 审校优先级：11（变体（SP））
- 需作者确认：3 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`accd11d4af2d`
- 同族其他技能组（技能组不同，不合并）：[孙鲁育（sunluyu）](../generals/sunluyu.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 魅步**：「魅步」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **代价取舍 · 穆穆**：「穆穆」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **代价取舍 · ☆止息**：「☆止息」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP孙鲁育（sunluyu_sp） | 3 / female / wu | `brawl` | 控制 / 限制出牌 | 魅步、穆穆、☆止息 | auto-draft |

## 技能组与差异

### 魅步（sunluyu_sp_meibu）

- SP孙鲁育（sunluyu_sp） · `sunluyu_sp_meibu`（被动技（passive）；on_action_start）
  - 权威描述：其他角色的出牌阶段开始时，若你在其攻击范围内，你可以弃置一张牌，令该角色于本阶段获得技能“止息”。当其因“止息”弃置牌时，若此牌与你发动此技能弃置的牌花色相同，你获得之。
  - 引用：实现 1 处（`src/engine/game-actions/sunluyu-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-new-four-20261225.ts`×2）；登记：否
- 文本一致性：一致

### 穆穆（sunluyu_sp_mumu）

- SP孙鲁育（sunluyu_sp） · `sunluyu_sp_mumu`（被动技（passive）；on_action_start）
  - 权威描述：出牌阶段开始时，你可以弃置/获得一名其他角色装备区里的一张牌，然后你本阶段使用【杀】的次数上限+1/-1。
  - 引用：实现 1 处（`src/engine/game-actions/sunluyu-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-new-four-20261225.ts`×2）；登记：否
- 文本一致性：一致

### ☆止息（sunluyu_sp_zhixi）

- SP孙鲁育（sunluyu_sp） · `sunluyu_sp_zhixi`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，当你于出牌阶段使用【杀】或普通锦囊牌时，弃置一张手牌。
  - 引用：实现 1 处（`src/engine/game-actions/sunluyu-sp-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-new-four-20261225.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP孙鲁育）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 魅步**（SP孙鲁育）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 魅步**（SP孙鲁育）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · 魅步**（SP孙鲁育）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 魅步**（SP孙鲁育）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 穆穆**（SP孙鲁育）：触发时机 on_action_start：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 穆穆**（SP孙鲁育）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **机制 · ☆止息**（SP孙鲁育）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · ☆止息**（SP孙鲁育）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。

## 通用逻辑

- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### SP孙鲁育（sunluyu_sp）

- 定位：控制 / 限制出牌
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：SP（基武将：孙鲁育（sunluyu））
- 技能：魅步（`sunluyu_sp_meibu`）、穆穆（`sunluyu_sp_mumu`）、☆止息（`sunluyu_sp_zhixi`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunluyu_sp
```
