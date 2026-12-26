---
schema: 3
id: ganfuren
name: 甘夫人
status: auto-draft
sourceHash: c450e5a8361e431f2dd50f404d55f50481c7b0ea28a73133578be92e6c03efd7
---

# 甘夫人（ganfuren）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：甘夫人（ganfuren）
- 定位：辅助 / 条件补牌
- 合并形态数：1
- 审校优先级：10（长文本技能：智诫）
- 需作者确认：无必须确认项（基础口径已内化）
- 攻略内化：7 条操作逻辑
- 本文件源哈希：`c450e5a8361e`

## 需作者确认：进阶操作 / 定位疑点

- 暂无必须确认项：基础口径已内化到「已内化通用口径」与 `common/` 通用逻辑。若复盘发现未覆盖的进阶操作，写入 `annotations/groups/ganfuren.json`。

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 甘夫人（ganfuren） | 3 / female / shu | `brawl` | 辅助 / 条件补牌 | 智诫、淑慎 | auto-draft |

## 技能组与差异

### 智诫（ganfuren_zhijie）

- 甘夫人（ganfuren） · `ganfuren_zhijie`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：每轮限一次，一名角色的出牌阶段开始时，你可以展示其一张手牌。每当其于此阶段内使用与此牌类别相同的牌后，其摸一张牌并弃置X张牌（X为本回合其使用此类别牌的次数-1）；此阶段结束时，若其此阶段内以此法获得的牌数大于弃置的牌数，你与其各摸一张牌。
  - 引用：实现 3 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/brawl-passive-new-skills.ts`×1、`src/engine/game-actions/ganfuren-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-brawl-phase.ts`×2、`checks/engine/_checks-brawl-defs.ts`×1、`checks/engine/_checks-brawl-state.ts`×1）；登记：否
- 文本一致性：一致

### 淑慎（ganfuren_shushen）

- 甘夫人（ganfuren） · `ganfuren_shushen`（被动技（passive）；on_hp_changed）
  - 权威描述：每名角色的回合各限一次，当你回复体力后，你可以令一名其他角色摸两张牌；当你一次获得至少两张牌后，你可以令一名其他角色回复1点体力。
  - 引用：实现 2 处（`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/ganfuren-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 6 处（`checks/engine/_checks-brawl-hand.ts`×3、`checks/engine/_checks-brawl-damage.ts`×2、`checks/engine/_checks-brawl-defs.ts`×1）；登记：否
- 文本一致性：一致

## 专属操作逻辑（攻略内化）

> 由公开武将攻略提炼为可执行操作逻辑；与技能文本冲突时以 `generals.ts` 为准。

- 智诫每轮限一次：展示目标一张手牌，其每用一张同类牌就摸牌并递增弃牌；同类牌用得越多次弃牌越多，连弩多杀场面要留意别让队友被弃光。
- 智诫代价取舍：同类牌使用一到两次最赚，次数越多弃牌越重；优先挂给用牌次数少、缺牌的队友，不要给持续多刀的将硬挂。
- 智诫补牌：阶段内摸牌多于弃牌时，你与目标各摸一张；优先补刚行动完、手牌少的队友，自己留桃闪防御。
- 淑慎：回复体力后令一名其他角色摸两张，优先补菜刀、爆发将；一次获得至少两张牌后令一名其他角色回 1 血，优先救卖血、高嘲讽队友。
- 摸牌阶段摸到两张牌也算一次获得至少两张牌，不被兵粮的回合即可稳定让队友回一滴血；回合外可适当卖血，回合内吃桃后触发淑慎补牌。
- 淑慎的两个方向分工：回血补牌对应卖血流、高嘲讽武将；摸两张对应菜刀流、高爆发武将，按场上队友类型选择。
- 甘夫人无防御技且惧拆迁与菜刀爆发，手牌不要轻易打空；被集火时先保命，再靠淑慎循环给队友补牌回血。

来源：[甘夫人新晋强力辅助：智诫与淑慎解析（站点：网易订阅）](https://www.163.com/dy/article/KETNG8VA0546I6UX.html)、[昭烈皇后甘夫人技能分析（站点：三国杀官方社区）](https://club.sanguosha.com/forum.php?action=printable&mobile=no&mod=viewthread&tid=88971)

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（甘夫人）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 智诫**（甘夫人）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。
- **次数 · 智诫**（甘夫人）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 智诫**（甘夫人）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 淑慎**（甘夫人）：触发时机 on_hp_changed：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 淑慎**（甘夫人）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **回复 · 淑慎**（甘夫人）：回复前确认是否被压到体力上限以下；别让桃/回复溢出。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [回复与生存](../common/healing-survival.md)：回复与生存：桃/回复优先保住自己和核心队友的命，再考虑牌差与输出。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 甘夫人（ganfuren）

- 定位：辅助 / 条件补牌
- 体力/性别/势力：3 / female / shu
- 将池：`brawl`
- 变体关系：无
- 技能：智诫（`ganfuren_zhijie`）、淑慎（`ganfuren_shushen`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=ganfuren
```
