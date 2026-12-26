---
schema: 3
id: pangde
name: 庞德 / 界庞德
status: auto-draft
sourceHash: ef81f5a056d7831e0753fb88957b45d1ab3b24c34ef14e7e20fb2953c2060259
---

# 庞德 / 界庞德（pangde）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：庞德（pangde）、界庞德（pangde_jie）
- 定位：菜刀 / 强中
- 合并形态数：2
- 审校优先级：10（无检查引用：马术；变体（界））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`ef81f5a056d7`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「鞬出」上的文本/数值不同（涉及 庞德、界庞德）：哪些操作可共用、哪些必须按形态分开？
- [ ] **代价取舍 · 鞬出**：「鞬出」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 庞德（pangde） | 4 / male / qun | `classic2013`、`balance`、`balance_ext` | 菜刀 / 强中 | 马术、鞬出 | auto-draft |
| 界庞德（pangde_jie） | 4 / male / qun | `brawl` | 菜刀 / 强中 | 马术、鞬出 | auto-draft |

## 技能组与差异

### 马术（pangde_mashu）

- 庞德（pangde）、界庞德（pangde_jie） · `pangde_mashu`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你计算与其他角色的距离-1。
  - 引用：实现 1 处（`src/engine/game-state.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 鞬出（pangde_jianchu）

- 庞德（pangde） · `pangde_jianchu`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【杀】指定其他角色为目标后，你可以弃置该角色的一张牌，若此牌不为基本牌，则其不能使用【闪】响应此【杀】，否则其获得此【杀】。
  - 引用：实现 7 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm-cases.ts`×1 等 6 个文件）；AI 2 处（`src/engine/local-ai.ts`×2）；检查 10 处（`checks/engine/_checks-skills-3b.ts`×3、`checks/engine/_checks-spec-optional-7.ts`×2、`checks/engine/_checks-ai.ts`×1 等 7 个文件）；登记：否
- 界庞德（pangde_jie） · `pangde_jie_jianchu`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【杀】指定其他角色为目标后，你可以弃置该角色的一张牌，若此牌不为基本牌，则其不能使用【闪】响应此【杀】、你本回合使用【杀】的次数上限+1，否则其获得此【杀】。
  - 引用：实现 8 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-confirm-cases.ts`×1 等 7 个文件）；AI 2 处（`src/engine/local-ai.ts`×2）；检查 11 处（`checks/engine/_checks-skills-3b.ts`×3、`checks/engine/_checks-spec-optional-7.ts`×2、`checks/engine/_variant-text-data.ts`×2 等 7 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（庞德、界庞德）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 马术**（庞德、界庞德）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 马术**（庞德、界庞德）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **复用 · 马术**（庞德）：与 界庞德 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **时机 · 鞬出**（庞德、界庞德）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 鞬出**（庞德、界庞德）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **复用 · 马术**（界庞德）：与 庞德 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。

## 通用逻辑

- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 庞德（pangde）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / qun
- 将池：`classic2013`、`balance`、`balance_ext`
- 变体关系：无
- 技能：马术（`pangde_mashu`）、鞬出（`pangde_jianchu`）

### 界庞德（pangde_jie）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / qun
- 将池：`brawl`
- 变体关系：界（基武将：庞德（pangde））
- 技能：马术（`pangde_mashu`）、鞬出（`pangde_jie_jianchu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=pangde
```
