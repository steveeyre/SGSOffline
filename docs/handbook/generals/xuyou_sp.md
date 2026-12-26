---
schema: 3
id: xuyou_sp
name: SP许攸
status: auto-draft
sourceHash: 6117a12ae61cad7463f801c3fab6af7300e699c5f5486098408cf77a419a7315
---

# SP许攸（xuyou_sp）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：SP许攸（xuyou_sp）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：13（变体（SP））
- 需作者确认：5 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`6117a12ae61c`
- 同族其他技能组（技能组不同，不合并）：[许攸（xuyou）](../generals/xuyou.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **补牌分配 · 离叛**：「离叛」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **转化优先级 · 轻袭**：「轻袭」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 轻袭**：「轻袭」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **转化优先级 · 烬灭**：「烬灭」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？
- [ ] **发动时机 · 烬灭**：「烬灭」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| SP许攸（xuyou_sp） | 3 / male / wei | `brawl` | 菜刀 / 多刀 | 离叛、轻袭、烬灭 | auto-draft |

## 技能组与差异

### 离叛（xuyou_sp_lipan）

- SP许攸（xuyou_sp） · `xuyou_sp_lipan`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：回合结束时，你可以变更势力，然后摸X张牌并执行一个额外的出牌阶段，此阶段结束时，所有势力与你相同的角色依次可以将一张牌当【决斗】对你使用（X为势力与你相同的其他角色数）。
  - 引用：实现 3 处（`src/engine/game-actions/skill-hooks.ts`×2、`src/engine/game-actions/skill-response.ts`×1）；AI 2 处（`src/engine/ai-skill-option.ts`×1、`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-skills-1.ts`×2、`checks/engine/_checks-spec-optional-26.ts`×2、`checks/engine/_checks-ai-legality.ts`×1 等 4 个文件）；登记：否
- 文本一致性：一致

### 轻袭（xuyou_sp_qingxi）

- SP许攸（xuyou_sp） · `xuyou_sp_qingxi`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：群势力技，出牌阶段对每名角色限一次，你可以选择一名手牌数小于你的角色，你将手牌数弃至与其相同，然后视为对其使用一张无次数距离限制的刺【杀】。
  - 引用：实现 6 处（`src/engine/game-actions/skill-resolve.ts`×3、`src/engine/activation-preselect.ts`×1、`src/engine/game-actions/skill-asks.ts`×1 等 4 个文件）；AI 8 处（`src/engine/local-ai-play-candidates.ts`×3、`src/engine/local-ai-play.ts`×3、`src/engine/ai-skill-option.ts`×1 等 4 个文件）；检查 5 处（`checks/engine/_legal-check.ts`×3、`checks/engine/_checks-ai-legality.ts`×1、`checks/engine/_checks-ai.ts`×1）；登记：是
- 文本一致性：一致

### 烬灭（xuyou_sp_jinmie）

- SP许攸（xuyou_sp） · `xuyou_sp_jinmie`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：魏势力技，出牌阶段限一次，你可以选择一名手牌数大于你的角色，视为你对其使用一张无次数距离限制的火【杀】，此牌造成伤害后，你将其手牌弃至与你相同。
  - 引用：实现 7 处（`src/engine/game-actions/skill-resolve.ts`×3、`src/engine/game-actions/skill-asks-branches.ts`×2、`src/engine/activation-preselect.ts`×1 等 4 个文件）；AI 5 处（`src/engine/local-ai-play.ts`×4、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_legal-check.ts`×2）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（SP许攸）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 离叛**（SP许攸）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **时机 · 轻袭**（SP许攸）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 轻袭**（SP许攸）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 轻袭**（SP许攸）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 轻袭**（SP许攸）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **时机 · 烬灭**（SP许攸）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 烬灭**（SP许攸）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **结算 · 烬灭**（SP许攸）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。
- **目标 · 烬灭**（SP许攸）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### SP许攸（xuyou_sp）

- 定位：菜刀 / 多刀
- 体力/性别/势力：3 / male / wei
- 将池：`brawl`
- 变体关系：SP（基武将：许攸（xuyou））
- 技能：离叛（`xuyou_sp_lipan`）、轻袭（`xuyou_sp_qingxi`）、烬灭（`xuyou_sp_jinmie`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=xuyou_sp
```
