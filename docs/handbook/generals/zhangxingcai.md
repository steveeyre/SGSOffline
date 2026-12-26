---
schema: 3
id: zhangxingcai
name: 张星彩
status: auto-draft
sourceHash: 80fc592d299220a7b17ad6eb3d73d128fd7d07c9b28e44ce6331d3f279ebeab9
---

# 张星彩（zhangxingcai）

> 自动草稿：同一技能组的武将/变体合并在一张卡内；技能文本以 `generals.ts` 为准。基础口径已内化进通用逻辑，不再逐条要求确认；只列出需要作者确认的进阶操作与定位疑点。

## 快速卡片

- 技能组：张星彩（zhangxingcai）
- 定位：菜刀 / 强中
- 合并形态数：1
- 审校优先级：11（无检查引用：甚贤；长文本技能：枪舞）
- 需作者确认：4 项进阶操作 / 定位疑点（见下）
- 攻略内化：暂无（待批次检索）
- 本文件源哈希：`80fc592d2992`

## 需作者确认：进阶操作 / 定位疑点

- [ ] **代价取舍 · 甚贤**：「甚贤」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？
- [ ] **补牌分配 · 甚贤**：「甚贤」补牌后的资源分配：优先给谁、自己留多少防御？
- [ ] **发动时机 · 枪舞**：「枪舞」主动发动时机与目标优先级：什么场面先用，和杀/锦囊如何排序？
- [ ] **代价取舍 · 枪舞**：「枪舞」弃牌代价的取舍：宁可弃哪些牌、哪些牌不能动？

## 成员一览

| 武将 | 体力/性别/势力 | 将池 | 定位 | 技能 | 审校状态 |
| --- | --- | --- | --- | --- | --- |
| 张星彩（zhangxingcai） | 3 / female / shu | `brawl` | 菜刀 / 强中 | 甚贤、枪舞 | auto-draft |

## 技能组与差异

### 甚贤（zhangxingcai_shenxian）

- 张星彩（zhangxingcai） · `zhangxingcai_shenxian`（锁定技（locked）；弃牌阶段（on_discard））
  - 权威描述：锁定技，有角色的基本牌因弃置进入弃牌堆后，你摸一张牌。
  - 引用：实现 2 处（`src/engine/game-actions/zhanghe-xing-skills.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 1 处（`src/engine/local-ai.ts`×1）；检查 0 处（无）；登记：否
- 文本一致性：一致

### 枪舞（zhangxingcai_qiangwu）

- 张星彩（zhangxingcai） · `zhangxingcai_qiangwu`（主动技（active）；出牌阶段（主动）（active））
  - 权威描述：出牌阶段限一次，你可弃置手牌或牌堆顶的一张牌，然后直到此阶段结束：1.你使用点数小于等于弃置牌的【杀】无距离限制且不可被响应；2.你使用点数大于等于弃置牌的【杀】不计入次数限制。乘势：此【杀】伤害+1。
  - 引用：实现 5 处（`src/engine/game-actions/zhanghe-xing-skills.ts`×3、`src/engine/game-actions/base.ts`×1、`src/engine/hand-tendency.ts`×1）；AI 6 处（`src/engine/local-ai-play-tail.ts`×5、`src/engine/local-ai.ts`×1）；检查 4 处（`checks/engine/_checks-phase-limit-95.ts`×2、`checks/engine/_checks-ai.ts`×1、`checks/engine/_checks-skills-4b.ts`×1）；登记：是
- 文本一致性：一致

## 已内化通用口径（无需逐条确认）

> 以下为通用模板/通用逻辑直接内化的基础操作口径；如发现例外，在作者注解里补充，不必逐条确认。

- **定位**（张星彩）：围绕【杀】与攻击范围打输出；先确认目标有【闪】/防具/卖血收益，再决定是否连杀或换目标。
- **机制 · 甚贤**（张星彩）：锁定技没有“是否发动”的选择：按恒定效果计入收益与克制。
- **代价 · 甚贤**（张星彩）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **时机 · 枪舞**（张星彩）：出牌阶段主动技：先确认发动条件/次数/代价；能改变斩杀线或关键目标时优先。
- **次数 · 枪舞**（张星彩）：有限次/首次条件：记录已使用次数，关键回合再交，不要空放。
- **代价 · 枪舞**（张星彩）：有弃置代价：发动前确认可弃的牌与机会成本，别弃掉本回合还要用的关键牌。
- **目标 · 枪舞**（张星彩）：先确认攻击范围/坐骑距离，再决定是否走位或换目标。
- **留牌 · 枪舞**（张星彩）：注意点数条件：留牌时保留可用点数组合，避免拆散。

## 通用逻辑

- [补牌](../common/card-draw.md)：摸牌、观看牌堆顶、获得牌等补牌效果的通用判断：先算手牌上限与回合阶段，再决定是否发动。
- [集火](../common/focus-fire.md)：多目标与连续输出的通用判断：先选能让对方减员/破核心的目标，再集中资源先破防后补刀。
- [控制与拆牌](../common/control-disrupt.md)：拆牌、偷牌、贴延时与限制行动的通用判断：按对手下回合最痛的行动选目标。
- [过牌与牌差](../common/card-economy.md)：过牌、换牌、重铸、制衡与牌差循环：先算净牌差与手牌质量，不要只追摸牌数量。
- [杀与命中](../common/slash-hit.md)：杀与命中的通用判断：先确认攻击范围、对方闪/防具/免疫，再决定是否投入酒/属性/增伤资源。
- [装备与距离](../common/equipment-range.md)：装备与距离：优先保留/拆除能改变攻击范围与防御的关键装备。
- [手牌管理与弃牌](../common/hand-management.md)：手牌管理与弃牌阶段：在出牌阶段就为回合结束的手牌上限做规划，避免溢出白弃关键牌。
- [响应与无懈](../common/response-negate.md)：响应与无懈：在响应窗口先算救谁/挡哪张，不要本能出闪/无懈或见牌就救。
- [牌序与动作顺序](../common/action-ordering.md)：牌序与动作顺序：先拆后杀、先补后爆、先装备后出杀，按阶段与响应窗口排动作。
- [残局与斩杀](../common/endgame-lethal.md)：残局与斩杀：先算斩杀线与桃/救援/防具，再决定梭哈还是稳一手。
- [蓄爆与节奏](../common/burst-tempo.md)：蓄爆与节奏：想清楚这回合是消耗、铺垫还是收官，不要每回合均匀用力。
- [技能发动与代价](../common/skill-activation.md)：技能发动与代价：先看时机、次数、代价与收益，不是亮了就点；限定技留给关键回合。

## 形态详情

### 张星彩（zhangxingcai）

- 定位：菜刀 / 强中
- 体力/性别/势力：3 / female / shu
- 将池：`brawl`
- 变体关系：无
- 技能：甚贤（`zhangxingcai_shenxian`）、枪舞（`zhangxingcai_qiangwu`）

## 重新生成

```bash
cd client
npm run handbook:gen -- --ids=zhangxingcai
```
