---
schema: 3
id: sunqian
name: 孙乾 / 界孙乾
status: auto-draft
sourceHash: ac4b591e228fd7a1ed2f960093da8cede59904476b8ea9afee84ffa282e88310
---

# 孙乾 / 界孙乾（sunqian）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：孙乾（sunqian）、界孙乾（sunqian_jie）
- 定位：辅助 / 主动补牌
- 合并形态数：2
- 审校优先级：11（变体（界））
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`ac4b591e228f`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **形态差异**：同组形态在「谦雅」上的文本/数值不同（涉及 界孙乾、孙乾）：哪些操作可共用、哪些必须按形态分开？
- [ ] **给牌目标 · 谦雅**：「谦雅」的给牌/分配目标：给谁、给什么、自己至少留几张？
- [ ] **使用时机 · 谦雅**：「谦雅」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **转化优先级 · 说盟**：「说盟」的转化优先级：优先转化哪些牌/牌名，哪些素材必须保留？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 孙乾（sunqian） | 3 / male / shu | `balance`、`balance_ext` | 辅助 / 主动补牌 | 谦雅、说盟 | auto-draft |
| 界孙乾（sunqian_jie） | 3 / male / shu | `brawl` | 辅助 / 主动补牌 | 谦雅、说盟 | auto-draft |

## 技能组与差异

### 谦雅（sunqian_qianya）

- 界孙乾（sunqian_jie） · `sunqian_jie_qianya`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为锦囊牌的目标后，你可以将若干张手牌交给一名其他角色。每阶段限一次，若你以此法交给了一名角色所有手牌或交给其他角色的手牌数大于等于你的体力值，则你可以摸一张牌。
  - 引用：实现 12 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/game-actions/respond.ts`×2、`src/engine/activation-preselect.ts`×1 等 10 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 17 处（`checks/engine/_checks-skills-3b.ts`×5、`checks/engine/_checks-sunqian.ts`×4、`checks/engine/_skill-confirm-policy.ts`×3 等 7 个文件）；登记：否
- 孙乾（sunqian） · `sunqian_qianya`（被动技（passive）；on_used_as_target）
  - 权威描述：当你成为【杀】或锦囊牌的目标后，你可以将若干张牌交给一名其他角色。每阶段限一次，若你以此法交给了一名角色所有手牌或交给其他角色的手牌数大于等于你的体力值，则你可以摸一张牌。
  - 引用：实现 12 处（`src/engine/game-actions/card-play.ts`×2、`src/engine/game-actions/respond.ts`×2、`src/engine/activation-preselect.ts`×1 等 10 个文件）；AI 2 处（`src/engine/ai-respond-targets.ts`×1、`src/engine/local-ai.ts`×1）；检查 15 处（`checks/engine/_checks-skills-3b.ts`×5、`checks/engine/_checks-sunqian.ts`×4、`checks/engine/_skill-confirm-policy.ts`×3 等 6 个文件）；登记：否
- 文本一致性：存在 2 种不同描述

### 说盟（sunqian_shuomeng）

- 界孙乾（sunqian_jie） · `sunqian_jie_shuomeng`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：每个阶段结束时，如果你本阶段失去至少2张牌，你可以与一名其他角色拼点。若你赢，视为你使用【无中生有】；若你没赢，视为其对你使用【过河拆桥】。
  - 引用：实现 5 处（`src/engine/shuomeng.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-simple.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 10 处（`checks/engine/_checks-sunqian.ts`×6、`checks/engine/_checks-dingfeng-jie.ts`×2、`checks/engine/_checks-skills-1.ts`×1 等 4 个文件）；登记：否
- 孙乾（sunqian） · `sunqian_shuomeng`（被动技（passive）；回合结束时（on_turn_end））
  - 权威描述：每个阶段结束时，如果你本阶段失去至少2张牌，你可以与一名其他角色拼点。若你赢，视为你使用【无中生有】；若你没赢，视为其对你使用【过河拆桥】。
  - 引用：实现 5 处（`src/engine/shuomeng.ts`×2、`src/engine/ai-respond/skill-activate-confirm.ts`×1、`src/engine/game-actions/respond-simple.ts`×1 等 4 个文件）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 9 处（`checks/engine/_checks-sunqian.ts`×6、`checks/engine/_checks-dingfeng-jie.ts`×2、`checks/engine/_skill-confirm-policy.ts`×1）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（孙乾、界孙乾）：以保住核心队友与供给链为先；给牌/补牌前先留足自身防御，避免把自己打空后被集火。
- **时机 · 谦雅**（孙乾、界孙乾）：触发时机 on_used_as_target：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 谦雅**（孙乾、界孙乾）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 说盟**（孙乾、界孙乾）：回合结束前检查剩余手牌与未发动效果：能留回合外防御就不要为了小收益打空。
- **结算 · 说盟**（孙乾、界孙乾）：转化牌前核对牌名、花色、点数与目标合法性；火/雷/冰/刺杀均按【杀】族口径。

## 通用逻辑

- [给牌](../common/card-giving.md)：把牌交给队友或其他角色时的通用判断：先保自己、再补核心、算手牌上限与队友技能需求。
- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [锦囊使用](../common/trick-usage.md)：锦囊使用判断：先看目标、距离、无懈与误伤，再决定单目标/群体锦囊。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [转化与虚拟牌](../common/card-conversion.md)：转化与虚拟牌：先核对牌名、花色、点数、牌名字数与目标合法性，再决定转化什么。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 孙乾（sunqian）

- 定位：辅助 / 主动补牌
- 体力/性别/势力：3 / male / shu
- 将池：`balance`、`balance_ext`
- 变体关系：无
- 技能：谦雅（`sunqian_qianya`）、说盟（`sunqian_shuomeng`）

### 界孙乾（sunqian_jie）

- 定位：辅助 / 主动补牌
- 体力/性别/势力：3 / male / shu
- 将池：`brawl`
- 变体关系：界（基武将：孙乾（sunqian））
- 副标签：额外摸牌
- 技能：谦雅（`sunqian_jie_qianya`）、说盟（`sunqian_jie_shuomeng`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=sunqian
```
