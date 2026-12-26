---
schema: 3
id: sunliang_jie
name: 界孙亮
status: auto-draft
sourceHash: c6598b6efd78607c3f43d94eee8b3f40d76bd41356ec3cd0b12aa09e32d2adec
---

# 界孙亮（sunliang_jie）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：界孙亮（sunliang_jie）
- 定位：控制 / 减少手牌
- 合并形态数：1
- 审校优先级：7（变体（界））
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`c6598b6efd78`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 掣政**：「掣政」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 界孙亮（sunliang_jie） | 3 / male / wu | `brawl` | 控制 / 减少手牌 | 溃诛、掣政 | auto-draft |

## 技能组与差异

### 溃诛（sunliang_kuizhu）

- 界孙亮（sunliang_jie） · `sunliang_jie_kuizhu`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：每阶段结束时，若你本阶段有牌不因使用进入弃牌堆，你可以令一名角色摸等量的牌，或对至多等量名角色各造成 1 点伤害。
  - 引用：实现 1 处（`src/engine/game-actions/sunliang-jie-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

### 掣政（sunliang_chezheng）

- 界孙亮（sunliang_jie） · `sunliang_jie_chezheng`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你对攻击范围内不包含你的角色使用牌时弃置一张牌；一名角色受到非实体牌造成的伤害后，你弃置其一张牌。
  - 引用：实现 1 处（`src/engine/game-actions/sunliang-jie-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_variant-check.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（界孙亮）：限制敌方下回合最痛的行动；拆牌/贴延时/限制出牌前先判断谁是敌方核心。
- **时机 · 溃诛**（界孙亮）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 溃诛**（界孙亮）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **机制 · 掣政**（界孙亮）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 掣政**（界孙亮）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · 掣政**（界孙亮）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 界孙亮（sunliang_jie）

- 定位：控制 / 减少手牌
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：界（未找到同名基武将，按独立卡处理）
- 技能：溃诛（`sunliang_jie_kuizhu`）、掣政（`sunliang_jie_chezheng`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunliang_jie
```
