---
schema: 3
id: machao_shan
name: 闪马超
status: auto-draft
sourceHash: 896f2ddd2caee0dc9662a851f9aa25d67c779fd1b9c2564a3159fdbdc0684130
---

# 闪马超（machao_shan）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：闪马超（machao_shan）
- 定位：菜刀 / 强中
- 合并形态数：1
- 审校优先级：10（变体（闪）；无检查引用：飏驹）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`896f2ddd2cae`
- 同族其他技能组（技能组不同，不合并）：[马超 / 界马超 / 谋马超（machao）](../generals/machao&machao_jie&machao_mou.md)、[SP马超（machao_sp）](../generals/machao_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 追命**：「追命」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 飏驹**：「飏驹」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 闪马超（machao_shan） | 4 / male / shu | `brawl` | 菜刀 / 强中 | 追命、飏驹 | auto-draft |

## 技能组与差异

### 追命（machao_shan_zhuiming）

- 闪马超（machao_shan） · `machao_shan_zhuiming`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：当你使用【杀】指定唯一目标后，你可以声明一种颜色并令目标弃置任意张牌，然后你展示目标一张牌，若此牌颜色与你声明的相同，则此【杀】不计入次数限制、不可被响应且伤害+1。
  - 引用：实现 4 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/game-actions/options.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 3 处（`checks/engine/_checks-spec-optional-48.ts`×2、`checks/engine/_checks-skills-2b.ts`×1）；登记：否
- 文本一致性：一致

### 飏驹（machao_shan_yangju）

- 闪马超（machao_shan） · `machao_shan_yangju`（锁定技（locked）；摸牌阶段（on_draw_cards））
  - 权威描述：锁定技，摸牌阶段，你多摸X张牌（X为你与全场角色的最远距离）。本回合你每对其他角色使用一张牌，你计算与其他角色的距离-1。
  - 引用：实现 2 处（`src/engine/game-actions/machao-shan-skills.ts`×1、`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（闪马超）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 追命**（闪马超）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **代价 · 追命**（闪马超）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **机制 · 飏驹**（闪马超）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 飏驹**（闪马超）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 闪马超（machao_shan）

- 定位：菜刀 / 强中
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：闪（基武将：马超（machao））
- 技能：追命（`machao_shan_zhuiming`）、飏驹（`machao_shan_yangju`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=machao_shan
```
