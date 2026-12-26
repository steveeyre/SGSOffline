---
schema: 3
id: dongyuan
name: 董予安
status: auto-draft
sourceHash: c82548aa67edd90425c7434eb87650cf75d4ecbc7120257656beb0453dfecd13
---

# 董予安（dongyuan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：董予安（dongyuan）
- 定位：控制 / 影响手牌
- 合并形态数：1
- 审校优先级：12
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`c82548aa67ed`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 泽光**：「泽光」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 董予安（dongyuan） | 3 / female / qun | `brawl` | 控制 / 影响手牌 | 和煦、泽光、承恩 | auto-draft |

## 技能组与差异

### 和煦（dongyuan_hexu）

- 董予安（dongyuan） · `dongyuan_hexu`（锁定技（locked）；回合开始时（on_turn_start））
  - 权威描述：锁定技，你每有一个类别的非伤害牌，你的手牌上限便+1。
  - 引用：实现 2 处（`src/engine/game-actions/dongyuan-skills.ts`×1、`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-new-four-20261225.ts`×1）；登记：否
- 文本一致性：一致

### 泽光（dongyuan_zeguang）

- 董予安（dongyuan） · `dongyuan_zeguang`（被动技（passive）；on_used_as_target）
  - 权威描述：每回合限一次，当你成为伤害牌的目标后，可重铸三张牌（不足则全部重铸）。然后若此牌造成伤害，你可令一名角色获得重铸牌。
  - 引用：实现 1 处（`src/engine/game-actions/dongyuan-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-new-four-20261225.ts`×1）；登记：否
- 文本一致性：一致

### 承恩（dongyuan_chengen）

- 董予安（dongyuan） · `dongyuan_chengen`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：每回合结束时，若当前回合角色的手牌数小于等于你，你可与一名角色进行拼点。若你赢，你可使用拼点牌（无距离限制）；若你没赢，拼点角色可对你使用一张【杀】。
  - 引用：实现 5 处（`src/engine/game-actions/pindian.ts`×4、`src/engine/game-actions/dongyuan-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-new-four-20261225.ts`×3）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（董予安）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **机制 · 和煦**（董予安）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **留牌 · 和煦**（董予安）：手牌上限变化会影响弃牌阶段：先算本回合结束要留几张，再决定是否发动。
- **时机 · 泽光**（董予安）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 泽光**（董予安）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 承恩**（董予安）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 承恩**（董予安）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **目标 · 承恩**（董予安）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 董予安（dongyuan）

- 定位：控制 / 影响手牌
- 体力/性别/势力：3 / female / qun
- 将池：`brawl`
- 变体关系：无
- 技能：和煦（`dongyuan_hexu`）、泽光（`dongyuan_zeguang`）、承恩（`dongyuan_chengen`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=dongyuan
```
