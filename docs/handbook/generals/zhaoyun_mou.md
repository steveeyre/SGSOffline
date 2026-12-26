---
schema: 3
id: zhaoyun_mou
name: 谋赵云
status: auto-draft
sourceHash: 72c5140e204bfa6991a6008ca23f5b2b05b3ac236d78b88c1359eb840c24e584
---

# 谋赵云（zhaoyun_mou）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：谋赵云（zhaoyun_mou）
- 定位：菜刀 / 多刀
- 合并形态数：1
- 审校优先级：11（变体（谋）；长文本技能：积著）
- 需作者确认：2 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`72c5140e204b`
- 同族其他技能组（技能组不同，不合并）：[赵云-竞 / SP赵云（zhaoyun_jing）](../generals/zhaoyun_jing&zhaoyun_sp.md)、[赵云（zhaoyun）](../generals/zhaoyun.md)、[势赵云（zhaoyun_shi）](../generals/zhaoyun_shi.md)、[界赵云（zhaoyun_jie）](../generals/zhaoyun_jie.md)、[神赵云（zhaoyun_shen）](../generals/zhaoyun_shen.md)、[闪赵云（zhaoyun_shan）](../generals/zhaoyun_shan.md)

## 需作者确认：进阶操作 / 定位疑点

- [ ] **使用时机 · 龙胆**：「龙胆」的限次/限定使用时机：什么局面值得交、什么局面应保留？
- [ ] **补牌分配 · 龙胆**：「龙胆」补牌后的资源分配：优先给谁、自己留多少防御？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 谋赵云（zhaoyun_mou） | 4 / male / shu | `brawl` | 菜刀 / 多刀 | 龙胆、积著 | auto-draft |

## 技能组与差异

### 龙胆（zhaoyun_mou_longdan）

- 谋赵云（zhaoyun_mou） · `zhaoyun_mou_longdan`（被动技（passive）；使用牌时（on_use_card））
  - 权威描述：每回合限一次，你可以将【杀】【闪】当【杀】【闪】使用或打出并摸一张牌；你参与“协力”每亮出过四张牌，可在上方一处描述中增添一种基本牌牌名。
  - 引用：实现 8 处（`src/engine/game-actions/coop-new-skills.ts`×6、`src/engine/game-actions/dodge-response.ts`×1、`src/engine/game-actions/zhaoyun-mou-skills.ts`×1）；AI 2 处（`src/engine/local-ai-play-candidates.ts`×1、`src/engine/local-ai.ts`×1）；检查 1 处（`checks/engine/_checks-coop-new-generals.ts`×1）；登记：否
- 文本一致性：一致

### 积著（zhaoyun_mou_jizhu）

- 谋赵云（zhaoyun_mou） · `zhaoyun_mou_jizhu`（被动技（passive）；回合开始时（on_turn_start））
  - 权威描述：准备阶段，你可与一名其他角色“协力”：若“协力”牌数量大于3，你对一名角色造成1点伤害；否则你将“协力”牌中一种牌名的所有牌置为“积著”牌。你的出【杀】次数+X（X为“积著”牌名数），且“积著”牌可用于“协力”。
  - 引用：实现 2 处（`src/engine/game-actions/base.ts`×1、`src/engine/game-actions/coop-new-skills.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 5 处（`checks/engine/_checks-coop-new-generals.ts`×5）；登记：否
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（谋赵云）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **时机 · 龙胆**（谋赵云）：触发时机 on_use_card：确认触发条件与是否值得发动，别错过响应窗口。
- **次数 · 龙胆**（谋赵云）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **时机 · 积著**（谋赵云）：阶段开始触发：先处理会改变本回合手牌/距离/次数的效果，再进入出牌决策。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [直伤](../common/direct-damage.md)：技能伤害、属性伤害与增伤资源的通用判断：先算命中与斩杀线，再算目标卖血/觉醒收益。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [留牌与防御](../common/retain-defense.md)：回合结束留牌、低血保命与防御资源分配的通用判断：优先保证下回合还能行动、回合外有响应。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [多刀与连杀](../common/multi-slash.md)：多刀、连杀与额外出杀：先排行动顺序与目标，避免第一刀打空导致后续全废。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [目标选择与队友协作](../common/team-targeting.md)：目标选择与队友协作：先分清敌我、行动顺序与技能联动，再选主目标/是否误伤。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 谋赵云（zhaoyun_mou）

- 定位：菜刀 / 多刀
- 体力/性别/势力：4 / male / shu
- 将池：`brawl`
- 变体关系：谋（基武将：赵云（zhaoyun））
- 技能：龙胆（`zhaoyun_mou_longdan`）、积著（`zhaoyun_mou_jizhu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhaoyun_mou
```
