---
schema: 3
id: jiangwei_mou
name: 谋姜维
status: auto-draft
sourceHash: e29d938137349efea5b1c025cda757a7c0536072f8114a945bfa5804ea7a821e
---

# 谋姜维（jiangwei_mou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：谋姜维（jiangwei_mou）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：9（变体（谋））
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 本文件源哈希：`e29d93813734`
- 同族其他技能组（技能组不同，不合并）：[姜维 / 界姜维（jiangwei）](../generals/jiangwei&jiangwei_jie.md)、[SP姜维（jiangwei_sp）](../generals/jiangwei_sp.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **卖血安全线 · 逐日**：「逐日」的卖血/付代价安全线：哪些局面可以吃伤害或付牌换收益，哪些局面绝对不打？
- [ ] **使用时机 · 燃己**：「燃己」的限次/限定使用时机：什么局面值得交、什么局面应保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋姜维（jiangwei_mou） | 4 / male / shu | `brawl` | 菜刀 / 多刀 | 逐日、燃己 | auto-draft |

## 技能组与差异

### 逐日（jiangwei_mou_zhuri）

- 谋姜维（jiangwei_mou） · `jiangwei_mou_zhuri`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：你的一个阶段结束时，若你的手牌数于此阶段内变化过，你可以与一名其他角色拼点。若你赢，则你可以使用其中一张拼点牌，否则你选择一项：1.失去1点体力；2.失去此技能直到回合结束。
  - 引用：实现 8 处（`src/engine/game-actions/skill-core.ts`×4、`src/engine/game-actions/respond-target-pick.ts`×2、`src/engine/game-actions/pindian.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-otherwise.ts`×3、`checks/engine/_checks-skills-2.ts`×3）；登记：否
- 文本一致性：一致

### 燃己（jiangwei_mou_ranji）

- 谋姜维（jiangwei_mou） · `jiangwei_mou_ranji`（限定技（limited）；回合结束时（on_turn_end））
  - 权威描述：限定技，结束阶段，若你本回合使用过牌的阶段数：大于等于体力值，你可以获得“困奋”；小于等于体力值，你可以获得“诈降”。若如此做，你将手牌数或体力值调整至上限，然后你不能回复体力直到你杀死角色。
  - 引用：实现 6 处（`src/engine/turn-end-phase.ts`×3、`src/engine/game-actions/responses/slash.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-spec-optional-49.ts`×3、`checks/engine/_checks-skills-2.ts`×2）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋姜维）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 逐日**（谋姜维）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **代价 · 逐日**（谋姜维）：失去体力不按“受到伤害”处理：不会触发受伤类收益，且可能直接进入对手斩杀线。
- **时机 · 燃己**（谋姜维）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **次数 · 燃己**（谋姜维）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **次数 · 燃己**（谋姜维）：限定技用后永久失效：留给能直接改变胜负或斩杀的回合。
- **回复 · 燃己**（谋姜维）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [卖血与受伤收益](../common/hurt-gain.md)：卖血与受伤收益：卖血前先算会不会直接进斩杀线、收益是否值得、敌方是否有后续补刀。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 谋姜维（jiangwei_mou）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：谋（基武将：姜维（jiangwei））
- 技能：逐日（`jiangwei_mou_zhuri`）、燃己（`jiangwei_mou_ranji`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=jiangwei_mou
```
