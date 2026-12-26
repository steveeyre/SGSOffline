---
schema: 3
id: sunshao
name: 孙邵
status: auto-draft
sourceHash: 44eeff3e4b3e9c64cf99666c216ee6228304ce35224a75411066d5bef4c2ea3d
---

# 孙邵（sunshao）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：孙邵（sunshao）
- 定位：辅助 / 主动补牌
- 合并形态数：1
- 审校优先级：4
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`44eeff3e4b3e`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 弼政**：「弼政」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 弼政**：「弼政」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 孙邵（sunshao） | 3 / male / wu | `brawl` | 辅助 / 主动补牌 | 弼政、佚典 | auto-draft |

## 技能组与差异

### 弼政（sunshao_bizheng）

- 孙邵（sunshao） · `sunshao_bizheng`（被动技（passive）；摸牌阶段（on_draw_cards））
  - 权威描述：摸牌阶段结束时，你可以令一名其他角色摸两张牌，然后你与其之中手牌数大于体力上限的角色弃置两张牌。
  - 引用：实现 7 处（`src/engine/game-actions/skill-asks.ts`×2、`src/engine/turn-phase-flow.ts`×2、`src/engine/activation-preselect.ts`×1 等 5 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-3.ts`×5）；登记：否
- 文本一致性：一致

### 佚典（sunshao_yidian）

- 孙邵（sunshao） · `sunshao_yidian`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用基本牌或普通锦囊牌指定目标后，若弃牌堆中没有与之牌名相同的牌，你可以额外选择一个目标。
  - 引用：实现 3 处（`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/game-actions/skill-response.ts`×1）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-3.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（孙邵）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 弼政**（孙邵）：摸牌阶段与技能冲突：比较稳定摸牌与技能收益后再选。
- **代价 · 弼政**（孙邵）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 佚典**（孙邵）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 孙邵（sunshao）

- 定位：辅助 / 主动补牌
- 体力/性别/势力：3 / male / wu
- 将池：`brawl`
- 变体关系：无
- 副标签：辅助/进攻辅助、辅助/条件补牌
- 技能：弼政（`sunshao_bizheng`）、佚典（`sunshao_yidian`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunshao
```
