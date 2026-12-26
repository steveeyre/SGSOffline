---
schema: 3
id: madai_xing
name: 星马岱
status: auto-draft
sourceHash: 2aea004acd9da6666ba8b71047ecd2d5b0b03b15b4f04ed798d9114c1f862d09
---

# 星马岱（madai_xing）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：星马岱（madai_xing）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：10
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`2aea004acd9d`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 隐锋**：「隐锋」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **补牌分配 · 陇骁**：「陇骁」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **使用时机 · 决仇**：「决仇」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **发动时机 · 决仇**：「决仇」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 星马岱（madai_xing） | 4 / male / shu | `brawl` | 菜刀 / 多刀 | 马术、隐锋、陇骁、决仇 | auto-draft |

## 技能组与差异

### 马术（madai_mashu）

- 星马岱（madai_xing） · `madai_mashu`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，你计算与其他角色的距离-1。
  - 引用：实现 1 处（`src/engine/game-state.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-5.ts`×1）；登记：否
- 文本一致性：一致

### 隐锋（madai_xing_yinfeng）

- 星马岱（madai_xing） · `madai_xing_yinfeng`（锁定技（locked）；受到伤害后（on_damage_received））
  - 权威描述：锁定技，当你造成伤害时或者受到伤害时，你选择一项：【1】令伤害来源与受伤角色本回合无法回复体力；【2】受伤角色获得此伤害牌，并于此伤害结算完毕后减少1点体力上限。
  - 引用：实现 6 处（`src/engine/game-actions/madai-xing-skills.ts`×5、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 2 处（`checks/engine/_checks-skills-5.ts`×2）；登记：否
- 文本一致性：一致

### 陇骁（madai_xing_longxiao）

- 星马岱（madai_xing） · `madai_xing_longxiao`（锁定技（locked）；使用牌时（on_use_card））
  - 权威描述：锁定技，一名角色的体力上限变化时，你摸一张牌；你对已损失体力值小于你的角色使用牌不计入次数限制。
  - 引用：实现 3 处（`src/engine/game-actions/base.ts`×2、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-skills-5.ts`×1）；登记：否
- 文本一致性：一致

### 决仇（madai_xing_juechou）

- 星马岱（madai_xing） · `madai_xing_juechou`（限定技（limited）；出牌阶段（主动）（active））
  - 权威描述：限定技，出牌阶段，你可以令距离1以内的所有角色各将其体力上限调整至与其当前体力值相同。
  - 引用：实现 4 处（`src/engine/game-actions/madai-xing-skills.ts`×4）；AI 5 处（`src/engine/local-ai-play-candidates.ts`×4、`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-skills-5.ts`×4、`checks/engine/_limited-offer-check.ts`×1）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（星马岱）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 马术**（星马岱）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **目标 · 马术**（星马岱）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **复用 · 马术**（星马岱）：与 界马岱 共用同一技能 id：优先维护一张技能操作卡，武将卡只写组合差异。
- **机制 · 隐锋**（星马岱）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **回复 · 隐锋**（星马岱）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。
- **机制 · 陇骁**（星马岱）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **时机 · 决仇**（星马岱）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 决仇**（星马岱）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 决仇**（星马岱）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **目标 · 决仇**（星马岱）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 星马岱（madai_xing）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：无
- 技能：马术（`madai_mashu`）、隐锋（`madai_xing_yinfeng`）、陇骁（`madai_xing_longxiao`）、决仇（`madai_xing_juechou`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=madai_xing
```
