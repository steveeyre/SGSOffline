---
schema: 3
id: sunquan_shen
name: 神孙权
status: auto-draft
sourceHash: 145caa46ee8953ce3f536f680a148fdd8d15ce140fbc8c90dc3efca885764833
---

# 神孙权（sunquan_shen）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：神孙权（sunquan_shen）
- 定位：牌差 / 多摸牌
- 合并形态数：1
- 审校优先级：9（变体（神））
- 需作者确认：1 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`145caa46ee89`
- 同族其他技能组（技能组不同，不合并）：[孙权 / 孙权-竞（sunquan）](../generals/sunquan&sunquan_jing.md)、[SP孙权（sunquan_sp）](../generals/sunquan_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 驭衡**：「驭衡」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 神孙权（sunquan_shen） | 4 / male / wu | `brawl` | 牌差 / 多摸牌 | 驭衡、帝力 | auto-draft |

## 技能组与差异

### 驭衡（sunquan_shen_yuheng）

- 神孙权（sunquan_shen） · `sunquan_shen_yuheng`（锁定技（locked）；回合开始时（on_turn_start））
  - 权威描述：锁定技，回合开始时，你弃置任意张花色不同的牌，从技能池中随机抽取并获得等量个技能，然后本回合结束时，你失去这些技能，摸失去的技能数张牌。
  - 引用：实现 3 处（`src/engine/turn-start-phase.ts`×2、`src/engine/game-actions/skill-asks.ts`×1）；AI 2 处（`src/engine/ai-respond-skill-pick.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-3b.ts`×2）；登记：否
- 文本一致性：一致

### 帝力（sunquan_shen_dianli）

- 神孙权（sunquan_shen） · `sunquan_shen_dianli`（awakened；回合开始时（on_turn_start））
  - 权威描述：觉醒技，当你的技能数大于体力上限时，你减1点体力上限，失去任意个其他技能并获得技能“圣质”“权道”“持纲”中的前等量个。
  - 引用：实现 5 处（`src/engine/game-actions/skill-asks.ts`×5）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-3b.ts`×5）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（神孙权）：以稳定牌差与手牌转化为核心；优先低代价、可重复的补牌/换牌，避免为一次收益打空手牌。
- **机制 · 驭衡**（神孙权）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 驭衡**（神孙权）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **留牌 · 驭衡**（神孙权）：注意颜色/花色条件：留牌时保留满足条件的牌，别全用于弃置/转化。
- **时机 · 帝力**（神孙权）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 神孙权（sunquan_shen）

- 定位：牌差 / 多摸牌
- 体力/性别/势力：4 / male / wu
- 将池：`brawl`
- 变体关系：神（基武将：孙权（sunquan））
- 副标签：牌差/爆发式牌差
- 技能：驭衡（`sunquan_shen_yuheng`）、帝力（`sunquan_shen_dianli`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunquan_shen
```
