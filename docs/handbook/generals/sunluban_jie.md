---
schema: 3
id: sunluban_jie
name: 界孙鲁班
status: auto-draft
sourceHash: 79a1db96246c82b8cd8783cc7ba55d8a6ac0a6b71936135e4df07445d34e0851
---

# 界孙鲁班（sunluban_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界孙鲁班（sunluban_jie）
- 定位：控制 / 限制出牌
- 合并形态数：1
- 审校优先级：7（变体（界））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`79a1db96246c`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **给牌目标 · 谮毁**：「谮毁」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **代价取舍 · 骄矜**：「骄矜」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界孙鲁班（sunluban_jie） | 3 / female / wu | `brawl` | 控制 / 限制出牌 | 谮毁、骄矜 | auto-draft |

## 技能组与差异

### 谮毁（sunluban_zengling）

- 界孙鲁班（sunluban_jie） · `sunluban_jie_zengling`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：出牌阶段，当你使用【杀】或黑色普通锦囊牌指定唯一目标时，你可令另一名角色选择一项：1.交给你一张牌，然后代替你成为此牌的使用者；2.也成为此牌的目标（然后此技能本回合失效）。
  - 引用：实现 1 处（`src/engine/game-actions/sunluban-jie-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/repo/_media-check.ts`×2、`checks/engine/_checks-sunluban-jie.ts`×1、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 骄矜（sunluban_jiaojin）

- 界孙鲁班（sunluban_jie） · `sunluban_jie_jiaojin`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为男性角色使用【杀】或普通锦囊牌的目标后，你可以弃置一张装备牌，然后此牌对你无效并获得此牌。
  - 引用：实现 2 处（`src/engine/game-actions/sunluban-jie-skills.ts`×2）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-sunluban-jie.ts`×3、`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界孙鲁班）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 谮毁**（界孙鲁班）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **留牌 · 谮毁**（界孙鲁班）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 骄矜**（界孙鲁班）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 骄矜**（界孙鲁班）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **边界 · 骄矜**（界孙鲁班）：确认无效/免疫的适用范围与例外（技能克制、防具、锁定技）。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界孙鲁班（sunluban_jie）

- 定位：控制 / 限制出牌
- 体力/性别/势力：3 / female / wu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：谮毁（`sunluban_jie_zengling`）、骄矜（`sunluban_jie_jiaojin`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunluban_jie
```
